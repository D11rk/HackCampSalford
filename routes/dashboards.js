const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { RULES, getEvent, startEvent, stopEvent, resetEvent, resetMatch, logActivity, toId, livePositions, eventProgress } = require('../lib/helpers');
const { createTeams, TEAMS, PLAYERS_PER_TEAM } = require('../lib/team-seed');

const router = express.Router();

// ADMIN home page
router.get('/admin/dashboard', requireRole('admin'), (req, res) => {
  const event = getEvent(); // first: if the challenge just ended, this saves the results and resets progress
  const count = (table) => db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
  const locations = db.prepare('SELECT id, name, latitude, longitude, radius_m, is_active FROM dip_locations ORDER BY id').all();
  const homebases = db.prepare('SELECT id, name, latitude, longitude FROM homebases ORDER BY id').all();
  const recent = db
    .prepare(
      `SELECT d.completed_at, d.points_awarded, t.name AS team, l.name AS location
       FROM dips d JOIN teams t ON t.id = d.team_id JOIN dip_locations l ON l.id = d.dip_location_id
       ORDER BY d.completed_at DESC, d.id DESC LIMIT 5`
    )
    .all();
  res.render('admin/dashboard', {
    title: 'Admin dashboard',
    useMap: true,
    stats: { users: count('users'), teams: count('teams'), locations: count('dip_locations'), dips: count('dips') },
    event,
    everyone: eventProgress(), // how many teams have finished; complete when all have
    rules: RULES,
    mapData: { locations, homebases, live: event.status === 'running' },
    notice: req.query.new_match
      ? 'New match ready: every team can dip every location again. The last match is saved under Rankings, Dip log and Reports.'
      : null,
    recent
  });
});

// Live positions of every player (polled by the dashboard map)
router.get('/admin/api/live', requireRole('admin'), (req, res) => {
  res.json({ status: getEvent().status, players: livePositions() });
});

// Challenge timer controls
router.post('/admin/event/start', requireRole('admin'), (req, res) => {
  const minutes = Math.min(Math.max(toId(req.body.minutes) || 120, 1), 24 * 60);
  startEvent(minutes);
  logActivity(req.session.user, `Started the challenge timer (${minutes} min)`);
  res.redirect('/admin/dashboard');
});
router.post('/admin/event/stop', requireRole('admin'), (req, res) => {
  stopEvent();
  logActivity(req.session.user, 'Stopped the challenge timer');
  res.redirect('/admin/dashboard');
});
router.post('/admin/event/reset', requireRole('admin'), (req, res) => {
  resetEvent();
  logActivity(req.session.user, 'Reset the challenge timer');
  res.redirect('/admin/dashboard');
});

// New match: wipe all dips so every team can dip every location again
router.post('/admin/match/reset', requireRole('admin'), (req, res) => {
  if (getEvent().status === 'running') return res.redirect('/admin/dashboard'); // stop the challenge first
  const cleared = resetMatch();
  logActivity(req.session.user, `Started a new match (${cleared} dips saved as a past match)`);
  res.redirect('/admin/dashboard?new_match=1');
});

// Quick start: 4 teams x 3 players with temporary passwords.
// The passwords are shown ONCE on the next page and never stored in plain text.
router.post('/admin/teams/quick-setup', requireRole('admin'), (req, res) => {
  const reset = req.body.reset === '1';
  const { logins, skipped, homebase } = createTeams({ reset });
  logActivity(req.session.user, `Quick setup: ${logins.length} player logins issued${reset ? ' (passwords reset)' : ''}`);
  res.set('Cache-Control', 'no-store'); // don't let the browser keep a copy of the passwords
  res.render('admin/team-logins', {
    title: 'Team logins',
    logins,
    skipped,
    homebase,
    teamCount: TEAMS.length,
    perTeam: PLAYERS_PER_TEAM
  });
});

module.exports = router;
