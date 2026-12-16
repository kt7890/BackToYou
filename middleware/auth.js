const User = require('../models/User');
// Reloads the user from MongoDB on every request, so role changes and suspensions apply immediately.
exports.loadUser = async (req, res, next) => {
  try {
    req.user = null;
    if (req.session.userId) {
      const u = await User.findById(req.session.userId).select('-passwordHash').lean();
      if (u && u.status === 'active') req.user = u;
      else return req.session.destroy(() => { res.clearCookie('connect.sid'); res.redirect('/login'); });
    }
    res.locals.user = req.user;
    res.locals.unread = req.user ? await require('../models/Notification').countDocuments({ user: req.user._id, read: false }) : 0;
    res.locals.path = req.path;
    next();
  } catch (e) { next(e); }
};
exports.requireLogin = (req, res, next) => {
  if (req.user) return next();
  req.session.flash = { type: 'warning', text: 'Log in to continue.' };
  res.redirect('/login');
};
exports.requireGuest = (req, res, next) => (req.user ? res.redirect('/dashboard') : next());
exports.requireRole = (...roles) => (req, res, next) => {
  if (req.user && roles.includes(req.user.role)) return next();
  const err = new Error('Forbidden'); err.status = 403; next(err);
};
