const express = require('express');
const session = require('express-session');
const path = require('path');
const production = process.env.NODE_ENV === 'production';

// Online, the session secret must be a real secret (set it in the host's environment variables)
if (production && !process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET is not set. Add it in your host's environment variables (any long random text).");
  process.exit(1);
}
require('./db/database'); // creates tables + sample content on first run
require('./lib/setup').ensurePeople(); // first run: admin + 4 teams x 3 players, logins in logins.txt
const { safeJson, isoTime } = require('./lib/helpers');

const app = express();
// Hosts like Render/Railway put an https proxy in front of the app: trust it so secure cookies work
app.set('trust proxy', 1);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SqliteStore = require('./lib/session-store');
app.use(
  session({
    store: new SqliteStore(), // logins survive restarts and redeploys
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    // secure: 'auto' = cookie only sent over https when the site is on https (phones need https for GPS)
    cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 1000 * 60 * 60 * 2 }
  })
);

// Makes `user` available in every template (navbar shows different links per role)
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.path = req.path; // used to highlight the current page in the navbar
  res.locals.safeJson = safeJson;
  res.locals.isoTime = isoTime; // <span data-local-time="<%= isoTime(t) %>"> shows a time in the viewer's own time zone
  next();
});

// Someone using a temporary password can't go anywhere until they've set their own
app.use((req, res, next) => {
  if (!req.session.mustChangePassword || req.path === '/account/password' || req.path === '/logout') return next();
  if (req.accepts(['html', 'json']) === 'json' && req.method !== 'GET') {
    return res.status(403).json({ ok: false, message: 'Set your own password first.' });
  }
  res.redirect('/account/password');
});

app.use('/', require('./routes/auth'));
app.use('/', require('./routes/dashboards'));
app.use('/', require('./routes/admin'));
app.use('/', require('./routes/admin-game'));
app.use('/', require('./routes/admin-results'));
app.use('/', require('./routes/player'));

app.use((req, res) => res.status(404).render('404', { title: 'Not found' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running at http://localhost:${PORT}`));
