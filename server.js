const express = require('express');
const session = require('express-session');
const path = require('path');
require('./db/database'); // creates tables + seeds on first run
const { safeJson } = require('./lib/helpers');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 2 }
  })
);

// Makes `user` available in every template (navbar shows different links per role)
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.path = req.path; // used to highlight the current page in the navbar
  res.locals.safeJson = safeJson;
  next();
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
