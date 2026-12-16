const mongoose = require('mongoose');
const Notification = require('../models/Notification');
exports.index = async (req, res, next) => {
  try { res.render('notifications/index', { title: 'Notifications', list: await Notification.find({ user: req.user._id }).sort('-createdAt').limit(60).lean() }); }
  catch (e) { next(e); }
};
exports.open = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true });
    if (!n) return next();
    res.redirect(n.link && n.link.startsWith('/') ? n.link : '/notifications');
  } catch (e) { next(e); }
};
exports.readAll = async (req, res, next) => {
  try { await Notification.updateMany({ user: req.user._id, read: false }, { read: true }); res.redirect('/notifications'); } catch (e) { next(e); }
};
