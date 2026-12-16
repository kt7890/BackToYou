const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const { notifyMatches, findMatches, findSimilar } = require('../services/matchingService');
const crypto = require('crypto');
const QRCode = require('qrcode');
const ActivityLog = require('../models/ActivityLog');
const Flag = require('../models/Flag');
const User = require('../models/User');
const { ACTIONS } = require('../config/labels');
const { runExpiry, days: expiryDays } = require('../services/expiryService');
const { log, notify } = require('../services/notificationService');
const { saveImage, removeImage } = require('../middleware/upload');
const { CATEGORIES, LOCATIONS, SENSITIVE, STORAGE } = require('../config/campus');

const ctx = type => ({ title: type === 'lost' ? 'Report a lost item' : 'Report a found item', type, CATEGORIES, LOCATIONS, SENSITIVE, STORAGE });
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PUBLIC = ['active', 'claimed', 'recovered'];
const parseQuestions = t => String(t || '').split('\n').map(s => s.trim().slice(0, 150)).filter(Boolean).slice(0, 5);

exports.showForm = (req, res) => res.render('items/form', { ...ctx(req.params.type), errors: {}, old: {} });

exports.create = async (req, res, next) => {
  try {
    const type = req.params.type, b = req.body;
    const errors = validationResult(req).mapped();
    if (type === 'found' && !b.storage) errors.storage = { msg: 'Choose where the item is now.' };
    if (req.uploadError) errors.image = { msg: req.uploadError };
    if (Object.keys(errors).length) return res.status(422).render('items/form', { ...ctx(type), errors, old: b });
    let image;
    if (req.file) {
      image = await saveImage(req.file);
      if (!image) return res.status(422).render('items/form', { ...ctx(type), errors: { image: { msg: 'Upload a JPG, PNG, or WebP image.' } }, old: b });
    }
    const item = await Item.create({
      type, title: b.title, category: b.category, description: b.description, location: b.location,
      dateEvent: b.dateEvent, timeApprox: b.timeApprox || undefined, color: b.color, brand: b.brand,
      identifiers: b.identifiers, image, reporter: req.user._id,
      ...(type === 'lost' ? { reward: b.reward, contactPref: b.contactPref || 'in-app' } : { storage: b.storage, questions: parseQuestions(b.questions) })
    });
    const tip = type === 'found' && SENSITIVE.includes(item.category) && item.storage === 'finder'
      ? ' This item may hold personal details, so please hand it to the security office.' : '';
    req.session.flash = { type: 'success', text: `Report ${item.reportId} created.${tip}` };
    notifyMatches(item.toObject()).catch(console.error);
    log(req.user._id, 'item.created', 'Item', item._id, { type });
    res.redirect('/items/' + item._id);
  } catch (e) { next(e); }
};

exports.browse = async (req, res, next) => {
  try {
    const q = req.query, s = k => (typeof q[k] === 'string' ? q[k].trim() : '');
    const f = { q: s('q').slice(0, 60), type: s('type'), category: s('category'), location: s('location'), from: s('from'), to: s('to'), sort: s('sort') === 'oldest' ? 'oldest' : 'newest' };
    const filter = { status: { $in: PUBLIC } };
    if (['lost', 'found'].includes(f.type)) filter.type = f.type; else f.type = '';
    if (CATEGORIES.includes(f.category)) filter.category = f.category; else f.category = '';
    if (LOCATIONS.includes(f.location)) filter.location = f.location; else f.location = '';
    const from = new Date(f.from), to = new Date(f.to);
    if (!isNaN(from) || !isNaN(to)) {
      filter.dateEvent = {};
      if (!isNaN(from)) filter.dateEvent.$gte = from;
      if (!isNaN(to)) { to.setHours(23, 59, 59, 999); filter.dateEvent.$lte = to; }
    }
    if (f.q) { const r = new RegExp(esc(f.q), 'i'); filter.$or = [{ title: r }, { description: r }, { brand: r }, { color: r }]; }
    const page = Math.max(1, parseInt(s('page')) || 1), limit = 12;
    const [items, total] = await Promise.all([
      Item.find(filter).select('-identifiers -reporter').sort(f.sort === 'oldest' ? 'createdAt' : '-createdAt').skip((page - 1) * limit).limit(limit).lean(),
      Item.countDocuments(filter)]);
    const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v && v !== 'newest'));
    res.render('items/browse', { title: 'Browse items', items, total, page, pages: Math.max(1, Math.ceil(total / limit)), f, base: params.toString(), CATEGORIES, LOCATIONS });
  } catch (e) { next(e); }
};

const isOwner = (req, item) => req.user && String(item.reporter) === String(req.user._id);
exports.show = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const item = await Item.findById(req.params.id).lean();
    if (!item || (!PUBLIC.includes(item.status) && !isOwner(req, item) && !(req.user && req.user.role === 'admin'))) return next();
    const owner = isOwner(req, item), staff = req.user && ['admin', 'security'].includes(req.user.role);
    if (!owner && !staff) delete item.identifiers; // never expose identifying details publicly
    const related = await Item.find({ _id: { $ne: item._id }, category: item.category, type: item.type === 'lost' ? 'found' : 'lost', status: 'active' })
      .select('-identifiers -reporter').sort('-createdAt').limit(4).lean();
    const matches = owner ? await findMatches(item) : [];
    const myClaim = req.user && item.type === 'found' ? await Claim.findOne({ item: item._id, claimant: req.user._id }).select('_id').lean() : null;
    const claimCount = owner && item.type === 'found' ? await Claim.countDocuments({ item: item._id }) : 0;
    if (!item.qrToken) { item.qrToken = crypto.randomBytes(8).toString('hex'); await Item.updateOne({ _id: item._id }, { qrToken: item.qrToken }); }
    const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const qrUrl = await QRCode.toDataURL(`${base}/r/${item.qrToken}`, { margin: 1, width: 240, color: { dark: '#101828', light: '#ffffff' } });
    let timeline = [];
    if (owner || staff) {
      const logs = await ActivityLog.find({ $or: [{ entityType: 'Item', entityId: item._id }, { 'meta.item': item._id }] }).populate('actor', 'name role').sort('createdAt').limit(60).lean();
      timeline = logs.map(l => ({ label: ACTIONS[l.action] || l.action, at: l.createdAt, note: l.meta && l.meta.note,
        who: !l.actor ? 'System' : ((req.user && String(l.actor._id) === String(req.user._id)) || ['admin', 'security'].includes(l.actor.role) ? l.actor.name : 'A campus user') }));
    }
    const canFlag = !!req.user && !owner && PUBLIC.includes(item.status);
    const alreadyFlagged = canFlag ? !!(await Flag.exists({ item: item._id, reporter: req.user._id })) : false;
    res.render('items/show', { title: item.title, item, owner, canManage: owner || (req.user && req.user.role === 'admin'), related, matches, myClaim, claimCount, STORAGE, qrUrl, timeline, canFlag, alreadyFlagged, expiryDays: expiryDays() });
  } catch (e) { next(e); }
};

const loadManaged = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) { next(); return null; }
  const item = await Item.findById(req.params.id);
  if (!item) { next(); return null; }
  if (!(isOwner(req, item) || req.user.role === 'admin')) { const e = new Error('Forbidden'); e.status = 403; next(e); return null; }
  return item;
};
exports.recover = async (req, res, next) => {
  try {
    const item = await loadManaged(req, res, next); if (!item) return;
    item.status = 'recovered'; await item.save(); log(req.user._id, 'item.recovered', 'Item', item._id, { item: item._id });
    req.session.flash = { type: 'success', text: 'Marked as recovered.' }; res.redirect('/items/' + item._id);
  } catch (e) { next(e); }
};
exports.remove = async (req, res, next) => {
  try {
    const item = await loadManaged(req, res, next); if (!item) return;
    removeImage(item.image); await Claim.deleteMany({ item: item._id }); await item.deleteOne();
    req.session.flash = { type: 'success', text: 'Report deleted.' }; res.redirect('/dashboard');
  } catch (e) { next(e); }
};

async function loadEditable(req, next) {
  if (!mongoose.isValidObjectId(req.params.id)) { next(); return null; }
  const item = await Item.findById(req.params.id);
  if (!item) { next(); return null; }
  if (!(isOwner(req, item) || req.user.role === 'admin')) { const e = new Error('Forbidden'); e.status = 403; next(e); return null; }
  if (item.status !== 'active') { req.session.flash = { type: 'warning', text: 'Only active reports can be edited.' }; req.res.redirect('/items/' + item._id); return null; }
  return item;
}
exports.showEdit = async (req, res, next) => {
  try {
    const item = await loadEditable(req, next); if (!item) return;
    const o = item.toObject();
    res.render('items/form', { ...ctx(item.type), title: 'Edit report', editing: true, item, errors: {}, old: { ...o, dateEvent: new Date(o.dateEvent).toISOString().slice(0, 10), questions: (o.questions || []).join('\n') } });
  } catch (e) { next(e); }
};
exports.update = async (req, res, next) => {
  try {
    const item = await loadEditable(req, next); if (!item) return;
    const type = item.type, b = req.body, errors = validationResult(req).mapped();
    if (type === 'found' && !b.storage) errors.storage = { msg: 'Choose where the item is now.' };
    if (req.uploadError) errors.image = { msg: req.uploadError };
    if (!Object.keys(errors).length && req.file) {
      const img = await saveImage(req.file);
      if (img) { removeImage(item.image); item.image = img; } else errors.image = { msg: 'Upload a JPG, PNG, or WebP image.' };
    }
    if (Object.keys(errors).length) return res.status(422).render('items/form', { ...ctx(type), title: 'Edit report', editing: true, item, errors, old: b });
    Object.assign(item, { title: b.title, category: b.category, description: b.description, location: b.location, dateEvent: b.dateEvent,
      timeApprox: b.timeApprox || undefined, color: b.color || undefined, brand: b.brand || undefined, identifiers: b.identifiers || undefined });
    if (type === 'lost') Object.assign(item, { reward: b.reward || undefined, contactPref: b.contactPref || 'in-app' });
    else Object.assign(item, { storage: b.storage, questions: parseQuestions(b.questions) });
    await item.save();
    log(req.user._id, 'item.updated', 'Item', item._id, { item: item._id });
    req.session.flash = { type: 'success', text: 'Report updated.' }; res.redirect('/items/' + item._id);
  } catch (e) { next(e); }
};

// ---- Phase 6: QR page, duplicate hints, renewal, abuse reports ----
exports.qrPage = async (req, res, next) => {
  try {
    const t = String(req.params.token);
    if (!/^[a-f0-9]{16}$/.test(t)) return next();
    const item = await Item.findOne({ qrToken: t, status: { $in: PUBLIC } }).select('title type category location dateEvent status image storage reportId').lean();
    if (!item) return next();
    res.render('items/qr', { title: item.title, item, STORAGE }); // deliberately excludes reporter, private marks, and questions
  } catch (e) { next(e); }
};
exports.similar = async (req, res, next) => {
  try {
    const { type, category, title, exclude } = req.query;
    if (!['lost', 'found'].includes(type) || !CATEGORIES.includes(category) || typeof title !== 'string' || title.trim().length < 3) return res.json([]);
    res.json(await findSimilar({ type, category, title: title.slice(0, 120), exclude: typeof exclude === 'string' ? exclude : undefined }));
  } catch (e) { next(e); }
};
exports.renew = async (req, res, next) => {
  try {
    const item = await loadManaged(req, res, next); if (!item) return;
    if (item.status !== 'expired') { req.session.flash = { type: 'warning', text: 'Only expired reports can be renewed.' }; return res.redirect('/items/' + item._id); }
    item.status = 'active'; item.renewedAt = new Date(); await item.save();
    log(req.user._id, 'item.renewed', 'Item', item._id, { item: item._id });
    req.session.flash = { type: 'success', text: 'Report renewed and visible again.' }; res.redirect('/items/' + item._id);
  } catch (e) { next(e); }
};
const REASONS = ['fraud', 'inappropriate', 'spam', 'other'];
exports.flag = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const item = await Item.findById(req.params.id);
    if (!item || !PUBLIC.includes(item.status)) return next();
    const back = '/items/' + item._id, say = (type, text) => { req.session.flash = { type, text }; res.redirect(back); };
    if (isOwner(req, item)) return say('warning', 'You cannot report your own listing.');
    if (!REASONS.includes(req.body.reason)) return say('danger', 'Choose a reason for your report.');
    try { await Flag.create({ item: item._id, reporter: req.user._id, reason: req.body.reason, details: String(req.body.details || '').trim().slice(0, 300) }); }
    catch (e) { if (e.code === 11000) return say('info', 'You have already reported this listing.'); throw e; }
    if (item.status === 'active' && await Flag.countDocuments({ item: item._id, status: 'open' }) >= 3) {
      item.status = 'flagged'; await item.save();
      await notify(item.reporter, 'flag', `Your report "${item.title}" was hidden while campus staff review it.`, back);
      log(undefined, 'item.hidden', 'Item', item._id, { item: item._id, note: 'Hidden after repeated reports' });
    }
    const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').limit(20).lean();
    for (const a of admins) await notify(a._id, 'flag', `"${item.title}" was reported (${req.body.reason}).`, '/admin/flags');
    log(req.user._id, 'item.flag_reported', 'Item', item._id, { item: item._id });
    say('success', 'Thanks. Campus staff will review this listing.');
  } catch (e) { next(e); }
};
