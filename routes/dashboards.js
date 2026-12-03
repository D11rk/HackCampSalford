const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// ADMIN home page
router.get('/admin/dashboard', requireRole('admin'), (req, res) => {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
  res.render('admin/dashboard', {
    title: 'Admin dashboard',
    stats: { users: count('users'), teams: count('teams'), locations: count('dip_locations'), dips: count('dips') }
  });
});

// PLAYER (standard user) home page
router.get('/user/dashboard', requireRole('user'), (req, res) => {
  // Read team from the DB so changes made by an admin show up without re-logging in
  const me = db.prepare('SELECT team_id FROM users WHERE id = ?').get(req.session.user.id);
  const teamId = me ? me.team_id : null;
  const team = teamId
    ? db
        .prepare('SELECT t.name, h.name AS homebase FROM teams t LEFT JOIN homebases h ON h.id = t.homebase_id WHERE t.id = ?')
        .get(teamId)
    : null;
  const progress = teamId
    ? db
        .prepare('SELECT COUNT(*) AS dips, COALESCE(SUM(points_awarded),0) AS points FROM dips WHERE team_id = ?')
        .get(teamId)
    : { dips: 0, points: 0 };
  res.render('user/dashboard', { title: 'My dashboard', team, progress });
});

module.exports = router;
