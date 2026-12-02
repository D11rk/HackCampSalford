const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');

const router = express.Router();

router.get('/', (req, res) => res.render('home', { title: 'Home' }));

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user.role));
  res.render('login', { title: 'Login', error: null });
});

router.post('/login', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';

  // Parameterised query - safe from SQL injection
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  const ok = user && bcrypt.compareSync(password, user.password_hash);

  if (!ok) {
    // Same message either way so attackers can't tell which usernames exist
    return res.status(401).render('login', { title: 'Login', error: 'Invalid username or password.' });
  }

  // New session id on login prevents session fixation
  req.session.regenerate((err) => {
    if (err) return res.status(500).send('Session error');
    req.session.user = { id: user.id, username: user.username, role: user.role, team_id: user.team_id };
    res.redirect(homeFor(user.role));
  });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

function homeFor(role) {
  return role === 'admin' ? '/admin/dashboard' : '/user/dashboard';
}

module.exports = router;
