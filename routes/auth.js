const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { logActivity } = require('../lib/helpers');

const router = express.Router();

const homeFor = (role) => (role === 'admin' ? '/admin/dashboard' : '/user/dashboard');

router.get('/', (req, res) => res.render('home', { title: 'Home' }));
router.get('/event-rules', (req, res) => res.render('event-rules', { title: 'Event rules' }));
router.get('/forgot-password', (req, res) => res.render('forgot', { title: 'Forgot password' }));

// ---------- Login ----------
router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user.role));
  res.render('login', {
    title: 'Log in',
    error: null,
    email: '',
    notice: req.query.registered ? 'Account created. Please log in.' : null
  });
});

router.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).render('login', { title: 'Log in', error: 'Invalid email or password.', email, notice: null });
  }

  req.session.regenerate((err) => {
    if (err) return res.status(500).send('Session error');
    req.session.user = { id: user.id, username: user.username, role: user.role, team_id: user.team_id };
    logActivity(req.session.user, 'Signed in');
    res.redirect(homeFor(user.role)); // admin -> admin home, user -> player home
  });
});

// ---------- Register (always creates a standard user, never an admin) ----------
router.get('/register', (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user.role));
  res.render('register', { title: 'Create account', error: null, form: {} });
});

router.post('/register', (req, res) => {
  const username = (req.body.username || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const form = { username, email };
  const fail = (msg) => res.status(400).render('register', { title: 'Create account', error: msg, form });

  if (username.length < 3) return fail('Name must be at least 3 characters.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Enter a valid email address.');
  if (password.length < 8) return fail('Password must be at least 8 characters.');
  if (password !== req.body.confirm) return fail('Passwords do not match.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ? OR username = ?').get(email, username)) {
    return fail('That email or name is already in use.');
  }

  // Role is hard-coded to 'user' here - the form can never make an admin
  db.prepare("INSERT INTO users (username, email, password_hash, role) VALUES (?,?,?,'user')").run(
    username,
    email,
    bcrypt.hashSync(password, 10)
  );
  res.redirect('/login?registered=1');
});

router.post('/logout', (req, res) => {
  if (req.session.user) db.prepare('DELETE FROM live_locations WHERE user_id = ?').run(req.session.user.id);
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
