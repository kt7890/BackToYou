const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/authController');
const v = require('../middleware/validation');
const { requireGuest, requireLogin } = require('../middleware/auth');
const limiter = (max, mins) => rateLimit({ windowMs: mins * 60 * 1000, max, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('errors/error', { title: 'Too many attempts', code: 429, message: 'Too many attempts. Wait a few minutes and try again.' }) });
router.get('/register', requireGuest, c.showRegister);
router.post('/register', limiter(10, 60), requireGuest, v.register, c.register);
router.get('/login', requireGuest, c.showLogin);
router.post('/login', limiter(10, 15), requireGuest, v.login, c.login);
router.post('/logout', requireLogin, c.logout);
module.exports = router;
