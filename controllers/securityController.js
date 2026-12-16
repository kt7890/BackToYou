const mongoose = require('mongoose');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const ActivityLog = require('../models/ActivityLog');
const { STORAGE } = require('../config/campus');
const { log } = require('../services/notificationService');

exports.index = async (req, res, next) => {
  try {
    const [stored, pending] = await Promise.all([
      Item.find({ type: 'found', storage: { $in: ['security', 'desk'] }, status: { $in: ['active', 'claimed'] } }).sort('-createdAt').limit(60).lean(),
      Claim.find({ status: 'approved' }).populate('item', 'title reportId storage').populate('claimant', 'name').sort('-updatedAt').limit(30).lean()]);
    res.render('security/index', { title: 'Custody desk', stored, pending, STORAGE });
  } catch (e) { next(e); }
};
exports.setStorage = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !STORAGE[req.body.storage]) return next();
    const item = await Item.findOne({ _id: req.params.id, type: 'found' });
    if (!item) return next();
    const from = item.storage; item.storage = req.body.storage; await item.save();
    log(req.user._id, 'custody.storage', 'Item', item._id, { from, to: item.storage, note: String(req.body.note || '').slice(0, 200), item: item._id });
    req.session.flash = { type: 'success', text: 'Storage location updated and logged.' }; res.redirect('/security');
  } catch (e) { next(e); }
};
exports.custody = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const item = await Item.findById(req.params.id).lean(); if (!item) return next();
    const entries = await ActivityLog.find({ $or: [{ entityType: 'Item', entityId: item._id }, { 'meta.item': item._id }] }).populate('actor', 'name role').sort('createdAt').lean();
    res.render('security/custody', { title: 'Chain of custody', item, entries, STORAGE });
  } catch (e) { next(e); }
};
