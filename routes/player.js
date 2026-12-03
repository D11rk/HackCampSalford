// Player (contestant) pages: dashboard with map + team, choosing a team, and the dipping flow.
//
// Dipping flow (client brief):
//   1. Player presses "I'm here" -> GPS position is checked against the location's radius (15 m by default)
//   2. Inside the radius they get either the puzzle (multiple choice) or, if the location has no puzzle, a "Dip" button
//   3. The dip is logged with who, when, where and how many team members were present.
//      Solo dips are allowed (no app restriction) but flagged so the organiser can apply a penalty.
const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { RULES, toId, toNum, validLat, validLng, distanceM, getEvent, teamResults, logActivity, livePositions } = require('../lib/helpers');

const router = express.Router();
router.use('/user', requireRole('user'));

// Read the team from the DB so changes made by an admin show up without logging in again
function myTeam(userId) {
  const me = db.prepare('SELECT team_id FROM users WHERE id = ?').get(userId);
  if (!me || !me.team_id) return null;
  return db
    .prepare(
      `SELECT t.id, t.name, t.finished_at,
              h.name AS homebase, h.latitude AS hb_lat, h.longitude AS hb_lng, h.description AS hb_description,
              f.name AS finish, f.latitude AS fin_lat, f.longitude AS fin_lng
       FROM teams t
       LEFT JOIN homebases h ON h.id = t.homebase_id
       LEFT JOIN homebases f ON f.id = t.finish_id
       WHERE t.id = ?`
    )
    .get(me.team_id);
}

// Places where the team may complete the event: its Home Base and/or its Finish
function endPoints(team) {
  const pts = [];
  if (team.homebase) pts.push({ name: team.homebase, lat: team.hb_lat, lng: team.hb_lng });
  if (team.finish && team.finish !== team.homebase) pts.push({ name: team.finish, lat: team.fin_lat, lng: team.fin_lng });
  return pts;
}

// Players can pick or change their team until the challenge timer starts.
// Once it's running, a player who still has no team can pick one, but nobody can switch.
function canChooseTeam(team) {
  return !team || getEvent().status === 'not_set';
}

// Team members who checked in at this location within the time window
function membersPresent(teamId, locationId) {
  return db
    .prepare(
      `SELECT DISTINCT u.username FROM checkins c JOIN users u ON u.id = c.user_id
       WHERE c.team_id = ? AND c.dip_location_id = ? AND c.created_at >= datetime('now', ?)`
    )
    .all(teamId, locationId, `-${RULES.checkinWindowMinutes} minutes`)
    .map((r) => r.username);
}

const questionFor = (locationId) =>
  db.prepare('SELECT * FROM questions WHERE dip_location_id = ? ORDER BY id LIMIT 1').get(locationId);

// ---------- Dashboard ----------
router.get('/user/dashboard', (req, res) => {
  const team = myTeam(req.session.user.id);
  let members = [];
  let locations = [];
  let progress = { dips: 0, points: 0, total: 0 };
  let next = null;
  let rank = null;

  if (team) {
    members = db.prepare('SELECT id, username FROM users WHERE team_id = ? ORDER BY username').all(team.id);
    locations = db
      .prepare(
        `SELECT l.id, l.name, l.latitude, l.longitude, l.radius_m,
                d.id IS NOT NULL AS done, d.points_awarded AS points, d.answered_correctly AS correct,
                d.answer_given IS NULL AS plain_done, d.members_present,
                EXISTS (SELECT 1 FROM questions q WHERE q.dip_location_id = l.id) AS has_puzzle
         FROM dip_locations l
         LEFT JOIN dips d ON d.dip_location_id = l.id AND d.team_id = ?
         WHERE l.is_active = 1 ORDER BY l.id`
      )
      .all(team.id);
    progress = {
      dips: locations.filter((l) => l.done).length,
      points: locations.reduce((s, l) => s + (l.points || 0), 0),
      total: locations.length
    };
    next = locations.find((l) => !l.done) || null;
    const results = teamResults();
    const r = results.find((t) => t.id === team.id);
    rank = r ? { rank: r.rank, of: results.length } : null;
  }

  res.render('user/dashboard', {
    title: 'My dashboard',
    useMap: !!team,
    team,
    endPoints: team ? endPoints(team) : [],
    members,
    locations,
    progress,
    next,
    rank,
    event: getEvent(),
    rules: RULES,
    sharing: !!team && !team.finished_at && getEvent().status === 'running',
    canChooseTeam: canChooseTeam(team),
    teams: db
      .prepare('SELECT t.id, t.name, (SELECT COUNT(*) FROM users u WHERE u.team_id = t.id) AS members FROM teams t ORDER BY t.name')
      .all(),
    teamError: req.query.team_error ? 'Choose a team from the list.' : req.query.team_locked ? "Teams are locked once the challenge has started. Ask the organiser if you're in the wrong team." : null
  });
});

// ---------- Choose / change team ----------
router.post('/user/team', (req, res) => {
  const current = myTeam(req.session.user.id);
  if (!canChooseTeam(current)) return res.redirect('/user/dashboard?team_locked=1');
  const team = db.prepare('SELECT id, name FROM teams WHERE id = ?').get(toId(req.body.team_id));
  if (!team) return res.redirect('/user/dashboard?team_error=1');
  db.prepare('UPDATE users SET team_id = ? WHERE id = ?').run(team.id, req.session.user.id);
  logActivity(req.session.user, current ? `Switched from "${current.name}" to "${team.name}"` : `Joined "${team.name}"`);
  res.redirect('/user/dashboard');
});

// ---------- Shared checks for the JSON endpoints ----------
function gameGuard(req, res) {
  const team = myTeam(req.session.user.id);
  if (!team) return res.status(400).json({ ok: false, message: 'Choose your team first.' }), null;
  if (team.finished_at) return res.status(400).json({ ok: false, message: 'Your team has already completed the event.' }), null;
  if (getEvent().status === 'ended') return res.status(400).json({ ok: false, message: 'The challenge has ended.' }), null;
  return team;
}

function activeLocation(req, res) {
  const loc = db.prepare('SELECT * FROM dip_locations WHERE id = ? AND is_active = 1').get(toId(req.params.id));
  if (!loc) return res.status(404).json({ ok: false, message: 'That location is not available.' }), null;
  return loc;
}

function readPosition(req, res) {
  const lat = toNum(req.body.lat);
  const lng = toNum(req.body.lng);
  if (!validLat(lat) || !validLng(lng)) {
    res.status(400).json({ ok: false, message: "We couldn't read your location. Allow location access and try again." });
    return null;
  }
  return { lat, lng };
}

// Step 1: "I'm here" - check the player's GPS position against the location
router.post('/user/locations/:id/checkin', (req, res) => {
  const team = gameGuard(req, res);
  if (!team) return;
  const loc = activeLocation(req, res);
  if (!loc) return;

  if (db.prepare('SELECT 1 FROM dips WHERE team_id = ? AND dip_location_id = ?').get(team.id, loc.id)) {
    return res.json({ ok: false, state: 'done', message: 'Your team has already dipped here.' });
  }
  const pos = readPosition(req, res);
  if (!pos) return;

  const distance = distanceM(pos.lat, pos.lng, loc.latitude, loc.longitude);
  if (distance > loc.radius_m) {
    return res.json({
      ok: false,
      state: 'too_far',
      message: `You're ${distance} m away. Get within ${loc.radius_m} m of ${loc.name} to dip.`
    });
  }

  db.prepare('INSERT INTO checkins (user_id, team_id, dip_location_id, latitude, longitude) VALUES (?,?,?,?,?)').run(
    req.session.user.id,
    team.id,
    loc.id,
    pos.lat,
    pos.lng
  );

  const present = membersPresent(team.id, loc.id);
  const base = { ok: true, present, expected: RULES.expectedMembersPresent, solo: present.length < RULES.expectedMembersPresent };

  const q = questionFor(loc.id);
  if (!q) return res.json({ ...base, state: 'dip', points: RULES.plainDipPoints });

  // Never send the correct answer to the browser
  const options = db.prepare('SELECT id, answer_text AS text FROM answers WHERE question_id = ? ORDER BY id').all(q.id);
  res.json({ ...base, state: 'question', question: { type: q.type, text: q.question_text, points: q.points, options } });
});

// Step 2: dip (answer the puzzle, or just dip if there is none). One per team per location.
router.post('/user/locations/:id/answer', (req, res) => {
  const team = gameGuard(req, res);
  if (!team) return;
  const loc = activeLocation(req, res);
  if (!loc) return;

  // This player must have checked in here recently (proves they were within the radius)
  const mine = db
    .prepare(
      `SELECT latitude, longitude FROM checkins WHERE user_id = ? AND dip_location_id = ?
       AND created_at >= datetime('now', ?) ORDER BY id DESC LIMIT 1`
    )
    .get(req.session.user.id, loc.id, `-${RULES.checkinWindowMinutes} minutes`);
  if (!mine) return res.status(400).json({ ok: false, message: "Press \"I'm here\" at the location first." });

  let given = null; // null = plain dip (no puzzle)
  let correct = false;
  let points = RULES.plainDipPoints;

  const q = questionFor(loc.id);
  if (q) {
    const options = db.prepare('SELECT id, answer_text, is_correct FROM answers WHERE question_id = ?').all(q.id);
    if (options.length) {
      const pick = options.find((o) => o.id === toId(req.body.answer_id));
      if (!pick) return res.status(400).json({ ok: false, message: 'Choose an answer.' });
      given = pick.answer_text;
      correct = !!pick.is_correct;
    } else {
      given = String(req.body.answer_text || '').trim();
      if (!given) return res.status(400).json({ ok: false, message: 'Type your answer.' });
      const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
      correct = norm(given) === norm(q.correct_answer);
    }
    points = correct ? q.points : 0;
  }

  const present = membersPresent(team.id, loc.id).length;
  const solo = present < RULES.expectedMembersPresent;

  try {
    db.prepare(
      `INSERT INTO dips (team_id, dip_location_id, user_id, submitted_lat, submitted_lng, answer_given,
                         members_present, answered_correctly, points_awarded)
       VALUES (?,?,?,?,?,?,?,?,?)`
    ).run(team.id, loc.id, req.session.user.id, mine.latitude, mine.longitude, given === null ? null : given.slice(0, 500), present, correct ? 1 : 0, points);
  } catch (e) {
    // UNIQUE(team_id, dip_location_id): a teammate dipped first
    return res.json({ ok: false, state: 'done', message: 'A teammate has already dipped here.' });
  }

  let message = q
    ? correct
      ? `Correct! +${points} points for ${team.name}.`
      : 'Not quite. This dip is logged with 0 points.'
    : `Dipped! +${points} points for ${team.name}.`;
  if (solo) message += ' Logged as a solo dip - the organiser may apply a penalty.';

  res.json({ ok: true, puzzle: !!q, correct, points, solo, message });
});

// ---------- Live location ----------
// The phone sends its position every few seconds while the challenge timer is running.
// Only the latest position is kept (one row per player), and it's wiped when the challenge stops.
router.post('/user/location', (req, res) => {
  const team = myTeam(req.session.user.id);
  if (getEvent().status !== 'running' || !team || team.finished_at) return res.json({ ok: false, sharing: false });
  const pos = readPosition(req, res);
  if (!pos) return;
  const acc = Math.round(toNum(req.body.accuracy) || 0) || null;
  db.prepare(
    `INSERT INTO live_locations (user_id, latitude, longitude, accuracy_m, updated_at) VALUES (?,?,?,?,datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET latitude = excluded.latitude, longitude = excluded.longitude,
       accuracy_m = excluded.accuracy_m, updated_at = excluded.updated_at`
  ).run(req.session.user.id, pos.lat, pos.lng, acc);
  res.json({ ok: true, sharing: true });
});

// Where my teammates are right now (not me - my own dot comes from my phone)
router.get('/user/api/team-live', (req, res) => {
  const team = myTeam(req.session.user.id);
  if (!team) return res.json({ players: [] });
  res.json({ players: livePositions(team.id).filter((p) => p.user_id !== req.session.user.id) });
});

// Complete the event: the player must be at the team's Home Base or Finish location
router.post('/user/finish', (req, res) => {
  const team = gameGuard(req, res);
  if (!team) return;
  const targets = endPoints(team);
  if (!targets.length) return res.status(400).json({ ok: false, message: "Your team doesn't have a Home Base or Finish yet. Ask the organiser." });
  const pos = readPosition(req, res);
  if (!pos) return;

  const nearest = targets
    .map((t) => ({ ...t, distance: distanceM(pos.lat, pos.lng, t.lat, t.lng) }))
    .sort((a, b) => a.distance - b.distance)[0];
  if (nearest.distance > RULES.finishRadiusM) {
    return res.json({ ok: false, message: `You're ${nearest.distance} m from ${nearest.name}. Get within ${RULES.finishRadiusM} m to complete the event.` });
  }
  db.prepare("UPDATE teams SET finished_at = datetime('now') WHERE id = ? AND finished_at IS NULL").run(team.id);
  logActivity(req.session.user, `Completed the event for "${team.name}" at ${nearest.name}`);
  db.prepare('DELETE FROM live_locations WHERE user_id IN (SELECT id FROM users WHERE team_id = ?)').run(team.id);
  res.json({ ok: true, message: `${team.name} has completed the event! Well done.` });
});

module.exports = router;
