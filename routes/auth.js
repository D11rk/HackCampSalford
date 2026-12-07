const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { logActivity } = require('../lib/helpers');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

const homeFor = (role) => (role === 'admin' ? '/admin/dashboard' : '/user/dashboard');

router.get('/', (req, res) => res.render('home', { title: 'Home' }));
router.get('/event-rules', (req, res) => res.render('event-rules', { title: 'Event rules' }));

// ---------- Login ----------
// Accounts are only created by an admin (no public sign-up page).
router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user.role));
  res.render('login', { title: 'Log in', error: null, email: '', notice: null });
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
    // An admin gave them a temporary password: they must choose their own first
    if (user.must_change_password) {
      req.session.mustChangePassword = true;
      return res.redirect('/account/password');
    }
    res.redirect(homeFor(user.role)); // admin -> admin home, user -> player home
  });
});

// ---------- Set / change your own password ----------
function passwordPage(req, res, extra = {}) {
  res.status(extra.error ? 400 : 200).render('account-password', {
    title: 'Set your password',
    forced: !!req.session.mustChangePassword,
    error: null,
    success: null,
    ...extra
  });
}

// Players set their own password ONCE (replacing the admin's temporary one).
// After that only an admin can change it (Admin > Users > reset password). Admins can change their own any time.
function canChangePassword(req, res, next) {
  if (req.session.user.role === 'admin' || req.session.mustChangePassword) return next();
  if (req.method === 'GET') return res.redirect('/user/dashboard');
  res.status(403).render('403', { title: 'Forbidden' });
}

router.get('/account/password', requireLogin, canChangePassword, (req, res) => passwordPage(req, res));

router.post('/account/password', requireLogin, canChangePassword, (req, res) => {
  const current = req.body.current || '';
  const next = req.body.password || '';
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.session.user.id);

  if (!user || !bcrypt.compareSync(current, user.password_hash)) {
    return passwordPage(req, res, { error: 'Your current password is not right.' });
  }
  if (next.length < 8) return passwordPage(req, res, { error: 'Your new password must be at least 8 characters.' });
  if (next !== req.body.confirm) return passwordPage(req, res, { error: "The two new passwords don't match." });
  if (next === current) return passwordPage(req, res, { error: 'Choose a different password from the temporary one.' });

  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(
    bcrypt.hashSync(next, 10),
    req.session.user.id
  );
  logActivity(req.session.user, 'Changed their password');
  const wasForced = req.session.mustChangePassword;
  delete req.session.mustChangePassword;
  if (wasForced) return res.redirect(homeFor(req.session.user.role));
  passwordPage(req, res, { success: 'Your password has been changed.' });
});

router.post('/logout', (req, res) => {
  if (req.session.user) db.prepare('DELETE FROM live_locations WHERE user_id = ?').run(req.session.user.id);
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
