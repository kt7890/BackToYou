const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const User = require('../models/User');
const Item = require('../models/Item');

const settings = require('../services/settingsService');
const domains = async () => String(await settings.get('allowedDomains', process.env.ALLOWED_EMAIL_DOMAINS || '')).split(',').map(d => d.trim().toLowerCase()).filter(Boolean);
const fieldErrors = req => { const r = validationResult(req); return r.isEmpty() ? null : r.mapped(); };
const signIn = (req, res, user, remember) => req.session.regenerate(err => {
  if (err) throw err;
  req.session.userId = user._id.toString();
  if (remember) req.session.cookie.maxAge = 1000 * 60 * 60 * 24 * 30;
  req.session.flash = { type: 'success', text: `Welcome, ${user.name.split(' ')[0]}.` };
  req.session.save(() => res.redirect('/dashboard'));
});

exports.showRegister = (req, res) => res.render('auth/register', { title: 'Create account', errors: {}, old: {} });
exports.register = async (req, res, next) => {
  try {
    const errors = fieldErrors(req) || {};
    const b = req.body, allowed = await domains();
    if (!errors.email && allowed.length && !allowed.includes(String(b.email).split('@')[1])) {
      errors.email = { msg: 'Use your college email (' + allowed.map(d => '@' + d).join(', ') + ').' };
    }
    if (Object.keys(errors).length) return res.status(422).render('auth/register', { title: 'Create account', errors, old: b });
    const user = await User.create({
      name: b.name, email: b.email, institutionalId: b.institutionalId, department: b.department,
      course: b.course, year: Number(b.year), phone: b.phone || undefined,
      passwordHash: await bcrypt.hash(b.password, 12) // role is never read from the request: always "student"
    });
    signIn(req, res, user, false);
  } catch (e) {
    if (e.code === 11000) {
      const field = Object.keys(e.keyPattern || {})[0] === 'email' ? 'email' : 'institutionalId';
      return res.status(422).render('auth/register', { title: 'Create account', old: req.body,
        errors: { [field]: { msg: field === 'email' ? 'An account with this email already exists.' : 'This ID is already registered.' } } });
    }
    next(e);
  }
};

exports.showLogin = (req, res) => res.render('auth/login', { title: 'Log in', error: null, old: {} });
exports.login = async (req, res, next) => {
  try {
    const fail = (msg, code = 401) => res.status(code).render('auth/login', { title: 'Log in', error: msg, old: { email: req.body.email } });
    if (fieldErrors(req)) return fail('Enter your email and password.', 422);
    const user = await User.findOne({ email: req.body.email });
    const ok = user && await bcrypt.compare(req.body.password, user.passwordHash);
    if (!ok) return fail('Email or password is incorrect.');
    if (user.status !== 'active') return fail('This account is suspended. Contact the campus administrator.', 403);
    signIn(req, res, user, req.body.remember === 'on');
  } catch (e) { next(e); }
};
exports.logout = (req, res) => req.session.destroy(() => { res.clearCookie('connect.sid'); res.redirect('/'); });

exports.dashboard = async (req, res, next) => {
  try {
    const [lost, found, recovered] = await Promise.all([
      Item.countDocuments({ reporter: req.user._id, type: 'lost' }),
      Item.countDocuments({ reporter: req.user._id, type: 'found' }),
      Item.countDocuments({ reporter: req.user._id, status: 'recovered' })]);
    res.render('dashboard/index', { title: 'Dashboard', counts: { lost, found, recovered } });
  } catch (e) { next(e); }
};
