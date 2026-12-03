const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
router.use('/admin', requireRole('admin')); // every /admin/... page is admin-only

const toId = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isInteger(n) ? n : null;
};

function usersPage(res, extra = {}) {
  const users = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.role, u.team_id
       FROM users u ORDER BY u.id`
    )
    .all();
  const teams = db.prepare('SELECT id, name FROM teams ORDER BY name').all();
  res
    .status(extra.error ? 400 : 200)
    .render('admin/users', { title: 'Manage users', users, teams, error: null, success: null, ...extra });
}

router.get('/admin/users', (req, res) => usersPage(res));

// Create a player or an admin
router.post('/admin/users', (req, res) => {
  const username = (req.body.username || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const role = req.body.role === 'admin' ? 'admin' : 'user';
  const teamId = role === 'user' ? toId(req.body.team_id) : null;

  if (username.length < 3) return usersPage(res, { error: 'Name must be at least 3 characters.' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return usersPage(res, { error: 'Enter a valid email address.' });
  if (password.length < 8) return usersPage(res, { error: 'Password must be at least 8 characters.' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ? OR username = ?').get(email, username)) {
    return usersPage(res, { error: 'That email or name is already in use.' });
  }

  db.prepare('INSERT INTO users (username, email, password_hash, role, team_id) VALUES (?,?,?,?,?)').run(
    username,
    email,
    bcrypt.hashSync(password, 10),
    role,
    teamId
  );
  usersPage(res, { success: `Created ${role === 'admin' ? 'admin' : 'player'} "${username}".` });
});

// Assign a player to a team
router.post('/admin/users/:id/team', (req, res) => {
  db.prepare("UPDATE users SET team_id = ? WHERE id = ? AND role = 'user'").run(
    toId(req.body.team_id),
    toId(req.params.id)
  );
  res.redirect('/admin/users');
});

// Reset someone's password
router.post('/admin/users/:id/password', (req, res) => {
  const pw = req.body.password || '';
  if (pw.length < 8) return usersPage(res, { error: 'Password must be at least 8 characters.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(pw, 10), toId(req.params.id));
  usersPage(res, { success: 'Password updated.' });
});

module.exports = router;
