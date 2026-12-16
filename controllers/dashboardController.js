const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const { findMatches } = require('../services/matchingService');
const { log } = require('../services/notificationService');
const { ACTIONS } = require('../config/labels');

exports.overview = async (req, res, next) => {
  try {
    const me = req.user._id;
    const [lost, found, recovered, activeClaims, myLost, activity] = await Promise.all([
      Item.countDocuments({ reporter: me, type: 'lost' }), Item.countDocuments({ reporter: me, type: 'found' }),
      Item.countDocuments({ reporter: me, status: 'recovered' }),
      Claim.countDocuments({ claimant: me, status: { $in: ['pending', 'under_review', 'approved'] } }),
      Item.find({ reporter: me, type: 'lost', status: 'active' }).limit(10).lean(),
      ActivityLog.find({ actor: me }).sort('-createdAt').limit(8).lean()]);
    let matches = 0;
    for (const it of myLost) matches += (await findMatches(it, 3)).length;
    res.render('dashboard/index', { title: 'Dashboard', counts: { lost, found, recovered, activeClaims, matches }, activity, ACTIONS });
  } catch (e) { next(e); }
};
exports.reports = async (req, res, next) => {
  try {
    const type = req.query.type === 'found' ? 'found' : 'lost';
    res.render('dashboard/reports', { title: 'My reports', type, items: await Item.find({ reporter: req.user._id, type }).sort('-createdAt').lean() });
  } catch (e) { next(e); }
};
exports.matches = async (req, res, next) => {
  try {
    const mine = await Item.find({ reporter: req.user._id, type: 'lost', status: 'active' }).sort('-createdAt').limit(10).lean();
    const groups = [];
    for (const item of mine) groups.push({ item, matches: await findMatches(item) });
    res.render('dashboard/matches', { title: 'Potential matches', groups });
  } catch (e) { next(e); }
};
const showProfile = (res, extra = {}) => res.render('dashboard/profile', { title: 'Profile & settings', errors: {}, pwErrors: {}, ...extra });
exports.profile = (req, res) => showProfile(res, { old: req.user });
exports.updateProfile = async (req, res, next) => {
  try {
    const r = validationResult(req);
    if (!r.isEmpty()) return res.status(422).render('dashboard/profile', { title: 'Profile & settings', errors: r.mapped(), pwErrors: {}, old: req.body });
    const b = req.body;
    await User.updateOne({ _id: req.user._id }, { name: b.name, department: b.department, course: b.course, year: Number(b.year), phone: b.phone || undefined });
    req.session.flash = { type: 'success', text: 'Profile updated.' }; res.redirect('/dashboard/profile');
  } catch (e) { next(e); }
};
exports.changePassword = async (req, res, next) => {
  try {
    const errors = validationResult(req).mapped();
    const user = await User.findById(req.user._id);
    if (!errors.current && !(await bcrypt.compare(req.body.current, user.passwordHash))) errors.current = { msg: 'Current password is incorrect.' };
    if (Object.keys(errors).length) return res.status(422).render('dashboard/profile', { title: 'Profile & settings', errors: {}, pwErrors: errors, old: req.user });
    user.passwordHash = await bcrypt.hash(req.body.password, 12); await user.save();
    log(req.user._id, 'user.password_changed', 'User', user._id);
    req.session.flash = { type: 'success', text: 'Password changed.' }; res.redirect('/dashboard/profile');
  } catch (e) { next(e); }
};
