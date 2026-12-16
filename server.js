require('dotenv').config();
const path = require('path');
// BackToYou: designed and built by Kamlakar.
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const connectDB = require('./config/db');
const { notFound, handler } = require('./middleware/errorHandler');
const { loadUser } = require('./middleware/auth');
const csrf = require('./middleware/csrf');

const app = express();
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/backtoyou';
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
  styleSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:', 'https:'] } } }));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-only-secret', resave: false, saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: uri }),
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 1000 * 60 * 60 * 8 }
}));
app.use((req, res, next) => { res.locals.flash = req.session.flash || null; delete req.session.flash; next(); });
app.use(loadUser);
app.use(csrf);
app.use('/', require('./routes/pageRoutes'));
app.use('/', require('./routes/dashboardRoutes'));
app.use('/', require('./routes/authRoutes'));
app.use('/', require('./routes/itemRoutes'));
app.use('/', require('./routes/claimRoutes'));
app.use(notFound);
app.use(handler);

const port = process.env.PORT || 3000;
const { runExpiry } = require('./services/expiryService');
const startExpiryJob = () => {
  const go = () => runExpiry().then(n => n && console.log(`Expiry check: ${n} report(s) moved to review`)).catch(console.error);
  go(); setInterval(go, 6 * 60 * 60 * 1000).unref();
};
connectDB().then(() => app.listen(port, () => { console.log(`BackToYou running on http://localhost:${port}`); startExpiryJob(); }))
  .catch(err => { console.error('Could not connect to MongoDB:', err.message); process.exit(1); });
