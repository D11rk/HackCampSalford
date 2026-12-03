// Player (standard user) pages: dashboard with map + team, and the check-in / question flow.
const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { RULES, toId, toNum, validLat, validLng, distanceM, getEvent, teamResults, logActivity } = require('../lib/helpers');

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

// Where the team has to go to finish: its Finish point, or its homebase if none is set
function finishPoint(team) {
  if (team.finish) return { name: team.finish, lat: team.fin_lat, lng: team.fin_lng };
  if (team.homebase) return { name: team.homebase, lat: team.hb_lat, lng: team.hb_lng };
  return null;
}

function membersNeeded(teamId) {
  const size = db.prepare('SELECT COUNT(*) AS c FROM users WHERE team_id = ?').get(teamId).c;
  return Math.max(1, Math.min(RULES.minMembersPresent, size));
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
                EXISTS (SELECT 1 FROM questions q WHERE q.dip_location_id = l.id) AS ready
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
    const r = teamResults().find((t) => t.id === team.id);
    rank = r ? { rank: r.rank, of: teamResults().length } : null;
  }

  res.render('user/dashboard', {
    title: 'My dashboard',
    useMap: true,
    team,
    finish: team ? finishPoint(team) : null,
    members,
    locations,
    progress,
    next,
    rank,
    event: getEvent(),
    rules: RULES
  });
});

// ---------- Shared checks for the JSON endpoints ----------
function gameGuard(req, res) {
  const team = myTeam(req.session.user.id);
  if (!team) return res.status(400).json({ ok: false, message: "You're not in a team yet. Ask an admin to add you." }), null;
  if (team.finished_at) return res.status(400).json({ ok: false, message: 'Your team has already finished.' }), null;
  if (getEvent().status === 'ended') return res.status(400).json({ ok: false, message: 'The challenge has ended.' }), null;
  return team;
}

function activeLocation(req, res) {
  const loc = db.prepare('SELECT * FROM dip_locations WHERE id = ? AND is_active = 1').get(toId(req.params.id));
  if (!loc) return res.status(404).json({ ok: false, message: 'That location is not available.' }), null;
  return loc;
}

// Step 1: "I'm here" - check the player's GPS position against the location
router.post('/user/locations/:id/checkin', (req, res) => {
  const team = gameGuard(req, res);
  if (!team) return;
  const loc = activeLocation(req, res);
  if (!loc) return;

  if (db.prepare('SELECT 1 FROM dips WHERE team_id = ? AND dip_location_id = ?').get(team.id, loc.id)) {
    return res.json({ ok: false, state: 'done', message: 'Your team has already completed this dip.' });
  }

  const lat = toNum(req.body.lat);
  const lng = toNum(req.body.lng);
  if (!validLat(lat) || !validLng(lng)) {
    return res.status(400).json({ ok: false, message: "We couldn't read your location. Allow location access and try again." });
  }
  const distance = distanceM(lat, lng, loc.latitude, loc.longitude);
  if (distance > loc.radius_m) {
    return res.json({
      ok: false,
      state: 'too_far',
      message: `You're ${distance} m away. Get within ${loc.radius_m} m of ${loc.name} to check in.`
    });
  }

  db.prepare('INSERT INTO checkins (user_id, team_id, dip_location_id, latitude, longitude) VALUES (?,?,?,?,?)').run(
    req.session.user.id,
    team.id,
    loc.id,
    lat,
    lng
  );

  const present = membersPresent(team.id, loc.id);
  const needed = membersNeeded(team.id);
  if (present.length < needed) {
    return res.json({
      ok: false,
      state: 'waiting',
      present,
      needed,
      message: `${present.length} of ${needed} team members checked in. At least ${needed} of you need to be here to unlock the challenge.`
    });
  }

  const q = questionFor(loc.id);
  if (!q) return res.json({ ok: false, state: 'not_ready', message: "This challenge isn't ready yet. Try another location." });

  // Never send the correct answer to the browser
  const options = db.prepare('SELECT id, answer_text AS text FROM answers WHERE question_id = ? ORDER BY id').all(q.id);
  res.json({
    ok: true,
    state: 'question',
    present,
    question: { type: q.type, text: q.question_text, points: q.points, options }
  });
});

// Step 2: submit the answer. One attempt per team per location.
router.post('/user/locations/:id/answer', (req, res) => {
  const team = gameGuard(req, res);
  if (!team) return;
  const loc = activeLocation(req, res);
  if (!loc) return;

  // This player must have checked in here recently, with enough teammates
  const mine = db
    .prepare(
      `SELECT latitude, longitude FROM checkins WHERE user_id = ? AND dip_location_id = ?
       AND created_at >= datetime('now', ?) ORDER BY id DESC LIMIT 1`
    )
    .get(req.session.user.id, loc.id, `-${RULES.checkinWindowMinutes} minutes`);
  if (!mine) return res.status(400).json({ ok: false, message: 'Check in at the location first.' });
  if (membersPresent(team.id, loc.id).length < membersNeeded(team.id)) {
    return res.status(400).json({ ok: false, message: 'Not enough team members are checked in here.' });
  }

  const q = questionFor(loc.id);
  if (!q) return res.status(400).json({ ok: false, message: "This challenge isn't ready yet." });

  let given;
  let correct;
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
  const points = correct ? q.points : 0;

  try {
    db.prepare(
      `INSERT INTO dips (team_id, dip_location_id, user_id, submitted_lat, submitted_lng, answer_given, answered_correctly, points_awarded)
       VALUES (?,?,?,?,?,?,?,?)`
    ).run(team.id, loc.id, req.session.user.id, mine.latitude, mine.longitude, given.slice(0, 500), correct ? 1 : 0, points);
  } catch (e) {
    // UNIQUE(team_id, dip_location_id): a teammate answered first
    return res.json({ ok: false, state: 'done', message: 'A teammate has already answered this one.' });
  }

  res.json({
    ok: true,
    correct,
    points,
    message: correct ? `Correct! +${points} points for ${team.name}.` : 'Not quite. This dip is logged with 0 points.'
  });
});

// Finish: the team checks in at its finish point
router.post('/user/finish', (req, res) => {
  const team = gameGuard(req, res);
  if (!team) return;
  const target = finishPoint(team);
  if (!target) return res.status(400).json({ ok: false, message: "Your team doesn't have a finish point yet. Ask an admin." });
  const lat = toNum(req.body.lat);
  const lng = toNum(req.body.lng);
  if (!validLat(lat) || !validLng(lng)) {
    return res.status(400).json({ ok: false, message: "We couldn't read your location. Allow location access and try again." });
  }
  const distance = distanceM(lat, lng, target.lat, target.lng);
  if (distance > RULES.finishRadiusM) {
    return res.json({ ok: false, message: `You're ${distance} m from ${target.name}. Get within ${RULES.finishRadiusM} m to finish.` });
  }
  db.prepare("UPDATE teams SET finished_at = datetime('now') WHERE id = ? AND finished_at IS NULL").run(team.id);
  logActivity(req.session.user, `Finished the challenge for "${team.name}"`);
  res.json({ ok: true, message: `${team.name} has finished! Well done.` });
});

module.exports = router;
