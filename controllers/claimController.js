const mongoose = require('mongoose');
const Claim = require('../models/Claim');
const Item = require('../models/Item');
const { notify, log } = require('../services/notificationService');
const DEFAULT_Q = ['Describe any distinguishing marks on the item.', 'What is inside or on the item?'];
const forbid = next => { const e = new Error('Forbidden'); e.status = 403; return next(e); };
const sameId = (a, b) => String(a) === String(b);
const isStaff = u => ['admin', 'security'].includes(u.role);

exports.showNew = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const item = await Item.findById(req.params.id).lean();
    if (!item || item.type !== 'found') return next();
    const existing = await Claim.findOne({ item: item._id, claimant: req.user._id }).lean();
    if (existing) return res.redirect('/claims/' + existing._id);
    if (sameId(item.reporter, req.user._id) || item.status !== 'active') {
      req.session.flash = { type: 'warning', text: 'You cannot claim this item.' }; return res.redirect('/items/' + item._id);
    }
    res.render('claims/new', { title: 'Claim this item', item, questions: item.questions && item.questions.length ? item.questions : DEFAULT_Q, errors: [], old: {} });
  } catch (e) { next(e); }
};

exports.create = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const item = await Item.findById(req.params.id).lean();
    if (!item || item.type !== 'found' || item.status !== 'active' || sameId(item.reporter, req.user._id)) return next();
    const questions = item.questions && item.questions.length ? item.questions : DEFAULT_Q;
    const answers = questions.map((q, i) => ({ question: q, answer: String(req.body['answer_' + i] || '').trim().slice(0, 300) }));
    const proof = String(req.body.proof || '').trim().slice(0, 500);
    if (answers.some(a => !a.answer)) {
      return res.status(422).render('claims/new', { title: 'Claim this item', item, questions, errors: ['Answer every question.'], old: req.body });
    }
    const claim = await Claim.create({ item: item._id, claimant: req.user._id, answers, proof,
      history: [{ status: 'pending', by: req.user._id, note: 'Claim submitted' }] });
    await notify(item.reporter, 'claim', `${req.user.name} submitted a claim for "${item.title}".`, '/claims/' + claim._id);
    log(req.user._id, 'claim.created', 'Claim', claim._id, { item: item._id });
    req.session.flash = { type: 'success', text: 'Claim submitted. The finder will review your answers.' };
    res.redirect('/claims/' + claim._id);
  } catch (e) {
    if (e.code === 11000) { const c = await Claim.findOne({ item: req.params.id, claimant: req.user._id }); if (c) return res.redirect('/claims/' + c._id); }
    next(e);
  }
};

exports.index = async (req, res, next) => {
  try {
    const mine = await Claim.find({ claimant: req.user._id }).populate('item', 'title reportId').sort('-createdAt').lean();
    const scope = isStaff(req.user) ? {} : { item: { $in: await Item.find({ reporter: req.user._id, type: 'found' }).distinct('_id') } };
    const incoming = await Claim.find({ ...scope, claimant: { $ne: req.user._id } }).populate('item', 'title reportId').populate('claimant', 'name').sort('-createdAt').limit(50).lean();
    res.render('claims/index', { title: 'Claims', mine, incoming });
  } catch (e) { next(e); }
};

async function load(req, next) {
  if (!mongoose.isValidObjectId(req.params.id)) { next(); return null; }
  const claim = await Claim.findById(req.params.id).populate('item').populate('claimant', 'name email phone department').populate('history.by', 'name');
  if (!claim || !claim.item) { next(); return null; }
  const isClaimant = sameId(claim.claimant._id, req.user._id);
  const isManager = sameId(claim.item.reporter, req.user._id) || isStaff(req.user);
  if (!isClaimant && !isManager) { forbid(next); return null; }
  return { claim, isClaimant, isManager };
}

exports.show = async (req, res, next) => {
  try {
    const c = await load(req, next); if (!c) return;
    res.render('claims/show', { title: 'Claim', ...c });
  } catch (e) { next(e); }
};

const push = (claim, status, by, note) => { claim.status = status; claim.history.push({ status, by, note }); };
exports.decide = async (req, res, next) => {
  try {
    const c = await load(req, next); if (!c) return;
    if (!c.isManager) return forbid(next);
    const { claim } = c, map = { approve: 'approved', reject: 'rejected', more: 'under_review' };
    const status = map[req.body.action], note = String(req.body.note || '').trim().slice(0, 500);
    if (!status || !['pending', 'under_review'].includes(claim.status) || (status !== 'approved' && note.length < 3)) {
      req.session.flash = { type: 'danger', text: 'Add a short note explaining your decision.' }; return res.redirect('/claims/' + claim._id);
    }
    push(claim, status, req.user._id, note || 'Approved');
    await claim.save();
    if (status === 'approved') await Item.updateOne({ _id: claim.item._id }, { status: 'claimed' });
    const msg = { approved: 'was approved. Arrange the handover.', rejected: 'was rejected.', under_review: 'needs more verification.' }[status];
    await notify(claim.claimant._id, 'claim', `Your claim for "${claim.item.title}" ${msg}`, '/claims/' + claim._id);
    log(req.user._id, 'claim.' + status, 'Claim', claim._id, { item: claim.item._id });
    req.session.flash = { type: 'success', text: 'Claim updated.' }; res.redirect('/claims/' + claim._id);
  } catch (e) { next(e); }
};

exports.respond = async (req, res, next) => {
  try {
    const c = await load(req, next); if (!c) return;
    const note = String(req.body.note || '').trim().slice(0, 500);
    if (!c.isClaimant || c.claim.status !== 'under_review' || note.length < 3) return forbid(next);
    c.claim.history.push({ status: 'under_review', by: req.user._id, note }); await c.claim.save();
    await notify(c.claim.item.reporter, 'claim', `${req.user.name} sent more details for "${c.claim.item.title}".`, '/claims/' + c.claim._id);
    res.redirect('/claims/' + c.claim._id);
  } catch (e) { next(e); }
};

exports.complete = async (req, res, next) => {
  try {
    const c = await load(req, next); if (!c) return;
    if (!c.isManager || c.claim.status !== 'approved') return forbid(next);
    const { claim } = c;
    push(claim, 'completed', req.user._id, String(req.body.note || '').trim().slice(0, 500) || 'Handover recorded');
    claim.handoverAt = new Date(); await claim.save();
    await Item.updateOne({ _id: claim.item._id }, { status: 'recovered' });
    await notify(claim.claimant._id, 'recovered', `"${claim.item.title}" is marked as recovered. Glad you got it back.`, '/claims/' + claim._id);
    const others = await Claim.find({ item: claim.item._id, _id: { $ne: claim._id }, status: { $in: ['pending', 'under_review'] } });
    for (const o of others) { push(o, 'rejected', req.user._id, 'Item was handed to another verified claimant.'); await o.save(); await notify(o.claimant, 'claim', `Your claim for "${claim.item.title}" was closed because the item was recovered.`, '/claims/' + o._id); }
    log(req.user._id, 'claim.completed', 'Claim', claim._id, { item: claim.item._id });
    req.session.flash = { type: 'success', text: 'Handover recorded.' }; res.redirect('/claims/' + claim._id);
  } catch (e) { next(e); }
};
