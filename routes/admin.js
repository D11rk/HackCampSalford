const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
router.use('/admin', requireRole('admin')); // every /admin/... page is admin-only

const { toId, logActivity } = require('../lib/helpers');

function usersPage(res, extra = {}) {
  const users = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.role, u.team_id
       FROM users u ORDER BY u.role, u.username`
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
  logActivity(req.session.user, `Created ${role} "${username}"`);
  usersPage(res, { success: `Created ${role === 'admin' ? 'admin' : 'player'} "${username}".` });
});

// Assign a player to a team
router.post('/admin/users/:id/team', (req, res) => {
  const id = toId(req.params.id);
  const teamId = toId(req.body.team_id);
  db.prepare("UPDATE users SET team_id = ? WHERE id = ? AND role = 'user'").run(teamId, id);
  const u = db.prepare('SELECT username FROM users WHERE id = ?').get(id);
  const t = teamId ? db.prepare('SELECT name FROM teams WHERE id = ?').get(teamId) : null;
  if (u) logActivity(req.session.user, `Moved "${u.username}" to ${t ? `"${t.name}"` : 'no team'}`);
  res.redirect(req.body.back === 'team' && teamId ? `/admin/teams/${teamId}` : '/admin/users');
});

// Reset someone's password
router.post('/admin/users/:id/password', (req, res) => {
  const pw = req.body.password || '';
  if (pw.length < 8) return usersPage(res, { error: 'Password must be at least 8 characters.' });
  const u = db.prepare('SELECT username FROM users WHERE id = ?').get(toId(req.params.id));
  if (!u) return usersPage(res, { error: 'User not found.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(pw, 10), toId(req.params.id));
  logActivity(req.session.user, `Reset the password for "${u.username}"`);
  usersPage(res, { success: `Password updated for "${u.username}".` });
});

// Delete a user (an admin can't delete their own account)
router.post('/admin/users/:id/delete', (req, res) => {
  const id = toId(req.params.id);
  if (id === req.session.user.id) return usersPage(res, { error: "You can't delete your own account." });
  const u = db.prepare('SELECT username FROM users WHERE id = ?').get(id);
  if (!u) return usersPage(res, { error: 'User not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  logActivity(req.session.user, `Deleted user "${u.username}"`);
  usersPage(res, { success: `Deleted "${u.username}".` });
});

module.exports = router;
