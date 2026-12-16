const mongoose = require('mongoose');
const User = require('../models/User');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const Flag = require('../models/Flag');
const { LOCATIONS } = require('../config/campus');
const { removeImage } = require('../middleware/upload');
const { log, notify } = require('../services/notificationService');
const settings = require('../services/settingsService');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const back = (req, res, to, text) => { req.session.flash = { type: 'success', text }; res.redirect(to); };

exports.index = async (req, res, next) => {
  try {
    const since = new Date(); since.setMonth(since.getMonth() - 5); since.setDate(1); since.setHours(0, 0, 0, 0);
    const [users, lost, found, recovered, pendingClaims, flagged, monthly, byCategory, byLocation, claimStats, recovery, byLocType, openFlags] = await Promise.all([
      User.countDocuments(), Item.countDocuments({ type: 'lost' }), Item.countDocuments({ type: 'found' }), Item.countDocuments({ status: 'recovered' }),
      Claim.countDocuments({ status: { $in: ['pending', 'under_review'] } }), Item.countDocuments({ status: 'flagged' }),
      Item.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { m: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, t: '$type' }, n: { $sum: 1 } } }]),
      Item.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }]),
      Item.aggregate([{ $group: { _id: '$location', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }]),
      Claim.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Claim.aggregate([{ $match: { status: 'completed', handoverAt: { $exists: true } } }, { $lookup: { from: 'items', localField: 'item', foreignField: '_id', as: 'i' } }, { $unwind: '$i' },
        { $group: { _id: null, ms: { $avg: { $subtract: ['$handoverAt', '$i.createdAt'] } } } }]),
      Item.aggregate([{ $group: { _id: { l: '$location', t: '$type' }, n: { $sum: 1 } } }]), Flag.countDocuments({ status: 'open' })]);
    const months = []; for (let i = 0; i < 6; i++) { const d = new Date(since); d.setMonth(d.getMonth() + i); months.push(d.toISOString().slice(0, 7)); }
    const pick = t => months.map(m => (monthly.find(x => x._id.m === m && x._id.t === t) || { n: 0 }).n);
    const cs = Object.fromEntries(claimStats.map(c => [c._id, c.n]));
    const decided = (cs.approved || 0) + (cs.completed || 0) + (cs.rejected || 0);
    const total = lost + found;
    const loc = {}; byLocType.forEach(x => { (loc[x._id.l] = loc[x._id.l] || { lost: 0, found: 0 })[x._id.t] = x.n; });
    const rows = [...new Set([...LOCATIONS, ...Object.keys(loc)])].map(n => { const v = loc[n] || {}; return { name: n, lost: v.lost || 0, found: v.found || 0, total: (v.lost || 0) + (v.found || 0) }; });
    const max = Math.max(1, ...rows.map(r => r.total));
    const heat = rows.map(r => ({ ...r, level: r.total ? Math.max(1, Math.ceil(r.total / max * 5)) : 0 })).sort((x, y) => y.total - x.total);
    const kpi = {
      recoveryRate: total ? Math.round(recovered / total * 100) : 0,
      approvalRate: decided ? Math.round(((cs.approved || 0) + (cs.completed || 0)) / decided * 100) : 0,
      avgDays: recovery[0] ? (recovery[0].ms / 864e5).toFixed(1) : null
    };
    const charts = { months, lost: pick('lost'), found: pick('found'), categories: byCategory.map(c => c._id), categoryCounts: byCategory.map(c => c.n), locations: byLocation.map(c => c._id), locationCounts: byLocation.map(c => c.n) };
    res.render('admin/index', { title: 'Admin analytics', stats: { users, lost, found, recovered, pendingClaims, flagged, openFlags }, kpi, charts, total, heat });
  } catch (e) { next(e); }
};

exports.users = async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const filter = q ? { $or: [{ name: new RegExp(esc(q), 'i') }, { email: new RegExp(esc(q), 'i') }, { institutionalId: new RegExp(esc(q), 'i') }] } : {};
    res.render('admin/users', { title: 'Users', q, users: await User.find(filter).select('-passwordHash').sort('-createdAt').limit(50).lean() });
  } catch (e) { next(e); }
};
const target = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  const u = await User.findById(req.params.id);
  if (!u || String(u._id) === String(req.user._id)) { req.session.flash = { type: 'warning', text: 'You cannot change your own role or status.' }; res.redirect('/admin/users'); return false; }
  return u;
};
exports.setRole = async (req, res, next) => {
  try {
    const u = await target(req, res); if (u === null) return next(); if (u === false) return;
    if (!['student', 'faculty', 'security', 'admin'].includes(req.body.role)) return next();
    const from = u.role; u.role = req.body.role; await u.save();
    log(req.user._id, 'admin.role_changed', 'User', u._id, { from, to: u.role }); back(req, res, '/admin/users', `${u.name} is now ${u.role}.`);
  } catch (e) { next(e); }
};
exports.setStatus = async (req, res, next) => {
  try {
    const u = await target(req, res); if (u === null) return next(); if (u === false) return;
    if (!['active', 'suspended'].includes(req.body.status)) return next();
    u.status = req.body.status; await u.save();
    log(req.user._id, 'admin.user_' + u.status, 'User', u._id); back(req, res, '/admin/users', `${u.name} is now ${u.status}.`);
  } catch (e) { next(e); }
};

exports.items = async (req, res, next) => {
  try {
    const status = ['active', 'claimed', 'recovered', 'flagged', 'expired'].includes(req.query.status) ? req.query.status : '';
    const items = await Item.find(status ? { status } : {}).populate('reporter', 'name').sort('-createdAt').limit(60).lean();
    res.render('admin/items', { title: 'Listings', items, status });
  } catch (e) { next(e); }
};
exports.setItemStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !['active', 'flagged', 'expired', 'recovered'].includes(req.body.status)) return next();
    const item = await Item.findByIdAndUpdate(req.params.id, { status: req.body.status, ...(req.body.status === 'active' ? { renewedAt: new Date() } : {}) });
    if (!item) return next();
    log(req.user._id, 'admin.item_status', 'Item', item._id, { from: item.status, to: req.body.status }); back(req, res, '/admin/items', 'Listing updated.');
  } catch (e) { next(e); }
};
exports.showSettings = async (req, res, next) => {
  try { res.render('admin/settings', { title: 'Settings', domains: await settings.get('allowedDomains', process.env.ALLOWED_EMAIL_DOMAINS || ''), error: null }); } catch (e) { next(e); }
};
exports.saveSettings = async (req, res, next) => {
  try {
    const list = String(req.body.domains || '').split(',').map(d => d.trim().toLowerCase()).filter(Boolean);
    if (list.some(d => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))) return res.status(422).render('admin/settings', { title: 'Settings', domains: req.body.domains, error: 'Enter domains like college.edu, separated by commas.' });
    await settings.set('allowedDomains', list.join(','));
    log(req.user._id, 'admin.settings', 'Setting', undefined, { allowedDomains: list }); back(req, res, '/admin/settings', 'Settings saved.');
  } catch (e) { next(e); }
};

exports.flags = async (req, res, next) => {
  try {
    res.render('admin/flags', { title: 'Abuse reports', flags: await Flag.find({ status: 'open' }).populate('item', 'title reportId status').populate('reporter', 'name').sort('-createdAt').limit(60).lean() });
  } catch (e) { next(e); }
};
exports.resolveFlag = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !['dismiss', 'hide', 'remove'].includes(req.body.action)) return next();
    const flag = await Flag.findById(req.params.id).populate('item');
    if (!flag) return next();
    const item = flag.item, action = req.body.action;
    if (item && action === 'hide') { item.status = 'flagged'; await item.save(); await notify(item.reporter, 'flag', `Your report "${item.title}" was hidden after a review.`, '/items/' + item._id); }
    if (item && action === 'remove') { removeImage(item.image); await Claim.deleteMany({ item: item._id }); await item.deleteOne(); }
    const status = action === 'dismiss' ? 'dismissed' : 'actioned';
    await Flag.updateMany({ item: flag.item ? flag.item._id : flag.item, status: 'open' }, { status, resolvedBy: req.user._id });
    log(req.user._id, 'admin.flag_resolved', 'Flag', flag._id, { action });
    back(req, res, '/admin/flags', 'Abuse report resolved.');
  } catch (e) { next(e); }
};
