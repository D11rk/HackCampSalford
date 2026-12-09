// Admin pages for setting up the game: teams, dip locations, questions/puzzles and homebases.
const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { RULES, toId, toNum, validLat, validLng, logActivity, teamResults, getEvent, locationsForTeam } = require('../lib/helpers');
const { listMatches, pickMatch, matchDips } = require('../lib/matches');
const { KINDS, LIMITS, readPuzzle, savePuzzle, formFromPuzzle } = require('../lib/puzzles');

const router = express.Router();
router.use('/admin', requireRole('admin'));

const homebaseList = () => db.prepare('SELECT * FROM homebases ORDER BY name').all();
const teamList = () => db.prepare('SELECT id, name FROM teams ORDER BY name').all();
// The question bank: every question, with the location using it (null = free to pick)
const bankList = () =>
  db
    .prepare(
      `SELECT q.id, q.kind, q.question_text, q.points, q.dip_location_id, l.name AS location
       FROM questions q LEFT JOIN dip_locations l ON l.id = q.dip_location_id ORDER BY q.id`
    )
    .all();
// puzzle_id = the location's puzzle (each location has at most one)
const locationList = () =>
  db
    .prepare(
      `SELECT l.*, (SELECT q.id FROM questions q WHERE q.dip_location_id = l.id ORDER BY q.id LIMIT 1) AS puzzle_id
       FROM dip_locations l ORDER BY l.id`
    )
    .all();

/* =====================================================================
   TEAMS
   ===================================================================== */
function teamsPage(res, extra = {}) {
  const event = getEvent(); // if the challenge just ended, this saves the match and resets progress
  res.status(extra.error ? 400 : 200).render('admin/teams', {
    title: 'Teams',
    event,
    pastMatches: listMatches().length,
    teams: teamResults().sort((a, b) => a.name.localeCompare(b.name)),
    homebases: homebaseList(),
    error: null,
    success: null,
    form: {},
    ...extra
  });
}

router.get('/admin/teams', (req, res) => teamsPage(res));

router.post('/admin/teams', (req, res) => {
  const name = (req.body.name || '').trim();
  const homebaseId = toId(req.body.homebase_id);
  if (name.length < 2) return teamsPage(res, { error: 'Team name must be at least 2 characters.', form: req.body });
  if (db.prepare('SELECT 1 FROM teams WHERE name = ?').get(name)) {
    return teamsPage(res, { error: 'A team with that name already exists.', form: req.body });
  }
  db.prepare('INSERT INTO teams (name, homebase_id) VALUES (?,?)').run(name, homebaseId);
  logActivity(req.session.user, `Created team "${name}"`);
  teamsPage(res, { success: `Created "${name}".` });
});

function teamEditPage(res, id, extra = {}) {
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(id);
  if (!team) return res.status(404).render('404', { title: 'Not found' });
  const members = db
    .prepare("SELECT id, username, email FROM users WHERE team_id = ? AND role = 'user' ORDER BY username")
    .all(id);
  const others = db
    .prepare(
      `SELECT u.id, u.username, t.name AS team FROM users u LEFT JOIN teams t ON t.id = u.team_id
       WHERE u.role = 'user' AND (u.team_id IS NULL OR u.team_id != ?) ORDER BY u.username`
    )
    .all(id);
  const dips = db
    .prepare(
      `SELECT d.completed_at, d.points_awarded, d.answered_correctly, d.answer_given, d.members_present, l.name AS location, u.username
       FROM dips d JOIN dip_locations l ON l.id = d.dip_location_id LEFT JOIN users u ON u.id = d.user_id
       WHERE d.team_id = ? ORDER BY d.completed_at`
    )
    .all(id);
  res.status(extra.error ? 400 : 200).render('admin/team-edit', {
    title: team.name,
    team,
    members,
    others,
    dips,
    expected: RULES.expectedMembersPresent,
    homebases: homebaseList(),
    error: null,
    success: null,
    ...extra
  });
}

router.get('/admin/teams/:id', (req, res) => teamEditPage(res, toId(req.params.id)));

// ---------- Team progress details (admin only) ----------
// Time taken, dips completed, and every question with the answer given and whether it was right.
// ?match=live or ?match=<past match id>
// SQLite times ("2026-12-07 10:59:04") are UTC without a zone; ISO times already have one
const toTime = (s) => (s ? Date.parse(/[zZ]$|[+-]\d\d:\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z') : NaN);
function duration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

router.get('/admin/teams/:id/progress', (req, res) => {
  const id = toId(req.params.id);
  const match = pickMatch(req.query);
  const live = db.prepare('SELECT * FROM teams WHERE id = ?').get(id);
  const past = match ? db.prepare('SELECT * FROM match_teams WHERE match_id = ? AND team_id = ?').get(match.id, id) : null;
  if (!live && !past) return res.status(404).render('404', { title: 'Not found' });

  const name = past ? past.team_name : live.name;
  const finishedAt = match ? (past ? past.finished_at : null) : live.finished_at;
  const total = match ? (past && past.total_locations != null ? past.total_locations : match.total_locations) : locationsForTeam(id);
  const dips = matchDips(match, { teamId: id });
  const event = getEvent();
  const startedAt = match ? match.started_at : event.start;

  // Time taken: from the challenge start (or their first dip, if no timer was used) to finishing
  const from = toTime(startedAt) || toTime(dips.length ? dips[0].completed_at : null);
  const lastDip = dips.length ? dips[dips.length - 1].completed_at : null;
  const summary = {
    total,
    done: dips.length,
    questions: dips.filter((d) => d.answer_given !== null).length,
    correct: dips.filter((d) => d.answered_correctly).length,
    solo: dips.filter((d) => d.members_present < RULES.expectedMembersPresent).length,
    score: dips.reduce((s, d) => s + d.points_awarded, 0),
    startedAt,
    finishedAt,
    timeTaken: finishedAt ? duration(toTime(finishedAt) - from) : null,
    timeSoFar: !finishedAt && lastDip ? duration(toTime(lastDip) - from) : null,
    fromFirstDip: !startedAt
  };

  res.render('admin/team-progress', {
    title: `${name} progress`,
    teamId: id,
    name,
    exists: !!live,
    summary,
    dips,
    expected: RULES.expectedMembersPresent,
    match,
    matches: listMatches(),
    matchQuery: match ? `match=${match.id}` : 'match=live'
  });
});

router.post('/admin/teams/:id', (req, res) => {
  const id = toId(req.params.id);
  const name = (req.body.name || '').trim();
  if (name.length < 2) return teamEditPage(res, id, { error: 'Team name must be at least 2 characters.' });
  if (db.prepare('SELECT 1 FROM teams WHERE name = ? AND id != ?').get(name, id)) {
    return teamEditPage(res, id, { error: 'A team with that name already exists.' });
  }
  db.prepare('UPDATE teams SET name = ?, homebase_id = ?, finish_id = ? WHERE id = ?').run(
    name,
    toId(req.body.homebase_id),
    toId(req.body.finish_id),
    id
  );
  logActivity(req.session.user, `Updated team "${name}"`);
  teamEditPage(res, id, { success: 'Team saved.' });
});

router.post('/admin/teams/:id/members', (req, res) => {
  const id = toId(req.params.id);
  const userId = toId(req.body.user_id);
  const u = db.prepare("SELECT username FROM users WHERE id = ? AND role = 'user'").get(userId);
  const t = db.prepare('SELECT name FROM teams WHERE id = ?').get(id);
  if (u && t) {
    db.prepare('UPDATE users SET team_id = ? WHERE id = ?').run(id, userId);
    logActivity(req.session.user, `Added "${u.username}" to "${t.name}"`);
  }
  res.redirect(`/admin/teams/${id}`);
});

router.post('/admin/teams/:id/members/:userId/remove', (req, res) => {
  const id = toId(req.params.id);
  const u = db.prepare('SELECT username FROM users WHERE id = ? AND team_id = ?').get(toId(req.params.userId), id);
  if (u) {
    db.prepare('UPDATE users SET team_id = NULL WHERE id = ? AND team_id = ?').run(toId(req.params.userId), id);
    logActivity(req.session.user, `Removed "${u.username}" from team #${id}`);
  }
  res.redirect(`/admin/teams/${id}`);
});

// Clear a team's dips, check-ins and finish time (e.g. after a practice run)
router.post('/admin/teams/:id/reset', (req, res) => {
  const id = toId(req.params.id);
  const t = db.prepare('SELECT name FROM teams WHERE id = ?').get(id);
  if (!t) return res.redirect('/admin/teams');
  db.prepare('DELETE FROM dips WHERE team_id = ?').run(id);
  db.prepare('DELETE FROM checkins WHERE team_id = ?').run(id);
  db.prepare('UPDATE teams SET finished_at = NULL WHERE id = ?').run(id);
  logActivity(req.session.user, `Reset progress for "${t.name}"`);
  teamEditPage(res, id, { success: 'Progress reset.' });
});

router.post('/admin/teams/:id/delete', (req, res) => {
  const id = toId(req.params.id);
  const t = db.prepare('SELECT name FROM teams WHERE id = ?').get(id);
  if (!t) return res.redirect('/admin/teams');
  db.prepare('DELETE FROM teams WHERE id = ?').run(id); // members' team_id becomes NULL, dips are removed
  logActivity(req.session.user, `Deleted team "${t.name}"`);
  teamsPage(res, { success: `Deleted "${t.name}". Its members now have no team.` });
});

/* =====================================================================
   DIP LOCATIONS
   ===================================================================== */
// Ticked team ids that exist (none ticked = every team)
function readTeams(body) {
  const ids = [].concat(body.team_ids || []).map(toId).filter(Boolean);
  if (!ids.length) return [];
  const known = new Set(teamList().map((t) => t.id));
  return [...new Set(ids)].filter((id) => known.has(id));
}

function saveTeams(locationId, teamIds) {
  db.prepare('DELETE FROM location_teams WHERE dip_location_id = ?').run(locationId);
  const add = db.prepare('INSERT INTO location_teams (dip_location_id, team_id) VALUES (?,?)');
  teamIds.forEach((t) => add.run(locationId, t));
}

// The question picked for a location: '' = none (plain dip), 'new' = write one now, or a bank question id.
// Returns { choice, error }; choice is null, 'new' or a question id.
function readQuestionChoice(body, locationId) {
  const v = body.question_id;
  if (v === 'new' || (v === undefined && body.add_puzzle === '1')) return { choice: 'new' };
  if (!v) return { choice: null };
  const q = db.prepare('SELECT id, dip_location_id FROM questions WHERE id = ?').get(toId(v));
  if (!q) return { error: 'That question is no longer in the bank. Pick another one.' };
  if (q.dip_location_id && q.dip_location_id !== locationId) return { error: 'That question is already used at another location. Pick another one.' };
  return { choice: q.id };
}

// Give a location this question (or none); a question it had before goes back to the bank
function assignQuestion(locationId, questionId) {
  db.prepare('UPDATE questions SET dip_location_id = NULL WHERE dip_location_id = ? AND id != ?').run(locationId, questionId || 0);
  if (questionId) db.prepare('UPDATE questions SET dip_location_id = ? WHERE id = ?').run(locationId, questionId);
}

function readLocation(body) {
  const loc = {
    name: (body.name || '').trim(),
    latitude: toNum(body.latitude),
    longitude: toNum(body.longitude),
    radius_m: toId(body.radius_m) || RULES.defaultRadiusM,
    is_active: body.is_active ? 1 : 0
  };
  let error = null;
  if (loc.name.length < 2) error = 'Location name must be at least 2 characters.';
  else if (!validLat(loc.latitude) || !validLng(loc.longitude)) error = 'Pick the location on the map or enter valid coordinates.';
  else if (loc.radius_m < 5 || loc.radius_m > 1000) error = 'Radius must be between 5 and 1000 metres.';
  return { loc, error };
}

// Only allow going "back" to one of our own admin pages
const safeBack = (v) => (typeof v === 'string' && /^\/admin\/[\w/-]*$/.test(v) ? v : null);
const newPuzzleForm = () => ({ kind: 'choice', points: 10 });

function locationsPage(res, extra = {}) {
  const locations = db
    .prepare(
      `SELECT l.*, (SELECT q.id FROM questions q WHERE q.dip_location_id = l.id ORDER BY q.id LIMIT 1) AS puzzle_id,
              (SELECT q.kind FROM questions q WHERE q.dip_location_id = l.id ORDER BY q.id LIMIT 1) AS puzzle_kind,
              (SELECT COUNT(*) FROM dips d WHERE d.dip_location_id = l.id) AS dips,
              (SELECT GROUP_CONCAT(t.name, ', ') FROM location_teams lt JOIN teams t ON t.id = lt.team_id
                WHERE lt.dip_location_id = l.id) AS team_names
       FROM dip_locations l ORDER BY l.id`
    )
    .all();
  res.status(extra.error ? 400 : 200).render('admin/locations', {
    title: 'Dipping locations',
    useMap: true,
    locations,
    homebases: homebaseList(),
    teams: teamList(),
    bank: bankList(),
    kinds: KINDS,
    limits: LIMITS,
    error: null,
    success: null,
    focus: null, // { lat, lng } to centre the map on (the location just added/edited)
    form: { radius_m: RULES.defaultRadiusM, is_active: 1, question_id: '', ...newPuzzleForm() },
    ...extra
  });
}

router.get('/admin/locations', (req, res) => locationsPage(res));

// Add a location: pick its question from the bank (or write a new one) and which teams it's for
router.post('/admin/locations', (req, res) => {
  const { loc, error } = readLocation(req.body);
  const teamIds = readTeams(req.body);
  const { choice, error: choiceError } = readQuestionChoice(req.body, null);
  const { puzzle, error: puzzleError } = choice === 'new' ? readPuzzle(req.body) : {};
  const problem = error || choiceError || puzzleError;
  if (problem) {
    const focus = validLat(loc.latitude) && validLng(loc.longitude) ? { lat: loc.latitude, lng: loc.longitude } : null;
    return locationsPage(res, { error: problem, focus, form: { ...req.body, is_active: loc.is_active, team_ids: teamIds } });
  }
  const id = db
    .prepare('INSERT INTO dip_locations (name, latitude, longitude, radius_m, is_active) VALUES (?,?,?,?,?)')
    .run(loc.name, loc.latitude, loc.longitude, loc.radius_m, loc.is_active).lastInsertRowid;
  if (puzzle) savePuzzle(id, puzzle);
  else if (choice) assignQuestion(id, choice);
  saveTeams(id, teamIds);
  const forWho = teamIds.length ? ` for ${teamIds.length} team${teamIds.length === 1 ? '' : 's'}` : ' for every team';
  logActivity(req.session.user, `Added dip location "${loc.name}"${forWho}${choice ? ' with a question' : ''}`);
  locationsPage(res, {
    success: choice
      ? `Added "${loc.name}"${forWho}, with its question.`
      : `Added "${loc.name}"${forWho}, as a plain dip. You can give it a question any time.`,
    focus: { lat: loc.latitude, lng: loc.longitude }
  });
});

function locationEditPage(res, id, extra = {}) {
  const location = db.prepare('SELECT * FROM dip_locations WHERE id = ?').get(id);
  if (!location) return res.status(404).render('404', { title: 'Not found' });
  const questions = db.prepare('SELECT id, kind, question_text, points FROM questions WHERE dip_location_id = ?').all(id);
  const form = {
    ...location,
    question_id: questions.length ? questions[0].id : '',
    team_ids: db.prepare('SELECT team_id FROM location_teams WHERE dip_location_id = ?').all(id).map((r) => r.team_id)
  };
  res.status(extra.error ? 400 : 200).render('admin/location-edit', {
    title: location.name,
    useMap: true,
    location,
    form,
    questions,
    teams: teamList(),
    bank: bankList(),
    locations: locationList(),
    kinds: KINDS,
    limits: LIMITS,
    error: null,
    ...extra
  });
}

router.get('/admin/locations/:id/edit', (req, res) => locationEditPage(res, toId(req.params.id)));

router.post('/admin/locations/:id', (req, res) => {
  const id = toId(req.params.id);
  if (!db.prepare('SELECT 1 FROM dip_locations WHERE id = ?').get(id)) return res.redirect('/admin/locations');
  const { loc, error } = readLocation(req.body);
  const teamIds = readTeams(req.body);
  const { choice, error: choiceError } = readQuestionChoice(req.body, id);
  const problem = error || choiceError || (choice === 'new' ? 'Write new questions with "+ Write a new question".' : null);
  if (problem) return locationEditPage(res, id, { error: problem, form: { ...req.body, is_active: loc.is_active, team_ids: teamIds } });
  assignQuestion(id, choice);
  saveTeams(id, teamIds);
  db.prepare('UPDATE dip_locations SET name = ?, latitude = ?, longitude = ?, radius_m = ?, is_active = ? WHERE id = ?').run(
    loc.name,
    loc.latitude,
    loc.longitude,
    loc.radius_m,
    loc.is_active,
    id
  );
  logActivity(req.session.user, `Updated dip location "${loc.name}"`);
  locationsPage(res, { success: `Saved "${loc.name}".`, focus: { lat: loc.latitude, lng: loc.longitude } });
});

router.post('/admin/locations/:id/toggle', (req, res) => {
  const id = toId(req.params.id);
  const l = db.prepare('SELECT name, is_active FROM dip_locations WHERE id = ?').get(id);
  if (l) {
    db.prepare('UPDATE dip_locations SET is_active = ? WHERE id = ?').run(l.is_active ? 0 : 1, id);
    logActivity(req.session.user, `${l.is_active ? 'Deactivated' : 'Activated'} dip location "${l.name}"`);
  }
  res.redirect('/admin/locations');
});

router.post('/admin/locations/:id/delete', (req, res) => {
  const id = toId(req.params.id);
  const l = db.prepare('SELECT name FROM dip_locations WHERE id = ?').get(id);
  if (!l) return res.redirect('/admin/locations');
  db.prepare('DELETE FROM dip_locations WHERE id = ?').run(id); // its questions and dips go too
  logActivity(req.session.user, `Deleted dip location "${l.name}"`);
  locationsPage(res, { success: `Deleted "${l.name}".` });
});

/* =====================================================================
   PUZZLES (questions table) - the puzzle types live in lib/puzzles.js
   ===================================================================== */
router.get('/admin/questions', (req, res) => {
  const questions = db
    .prepare(
      `SELECT q.*, l.name AS location,
              (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.id) AS options,
              (SELECT GROUP_CONCAT(answer_text, ' > ') FROM (SELECT answer_text FROM answers a WHERE a.question_id = q.id ORDER BY a.id)) AS items
       FROM questions q LEFT JOIN dip_locations l ON l.id = q.dip_location_id
       ORDER BY q.dip_location_id IS NOT NULL, l.id, q.id`
    )
    .all();
  res.render('admin/questions', {
    title: 'Questions',
    questions,
    locations: locationList(),
    kinds: KINDS,
    limits: LIMITS,
    success: req.query.saved ? 'Question saved.' : req.query.deleted ? 'Question deleted.' : null
  });
});

function questionForm(res, extra) {
  res.status(extra.error ? 400 : 200).render('admin/question-form', {
    title: extra.form.id ? 'Edit puzzle' : 'Add puzzle',
    locations: locationList(),
    kinds: KINDS,
    limits: LIMITS,
    error: null,
    ...extra
  });
}

// Returns { locationId } or { error }. No location = the question waits in the bank.
// A location can only have one question.
function readLocationChoice(body, editingId) {
  if (!body.dip_location_id) return { locationId: null };
  const id = toId(body.dip_location_id);
  if (!id || !db.prepare('SELECT 1 FROM dip_locations WHERE id = ?').get(id)) return { error: 'That dip location no longer exists.' };
  const taken = db.prepare('SELECT id FROM questions WHERE dip_location_id = ? AND id != ?').get(id, editingId || 0);
  if (taken) return { error: 'That location already has a puzzle. Edit that puzzle instead, or pick another location.' };
  return { locationId: id };
}

router.get('/admin/questions/new', (req, res) =>
  questionForm(res, { form: { ...newPuzzleForm(), dip_location_id: toId(req.query.location) } })
);

router.post('/admin/questions', (req, res) => {
  const { locationId, error: locationError } = readLocationChoice(req.body);
  const { puzzle, error } = readPuzzle(req.body);
  const problem = locationError || error;
  if (problem) return questionForm(res, { error: problem, form: { ...req.body, back: safeBack(req.body.back) } });
  const id = savePuzzle(locationId, puzzle);
  logActivity(req.session.user, `Added ${KINDS[puzzle.kind].label.toLowerCase()} question #${id}${locationId ? '' : ' to the bank'}`);
  const back = safeBack(req.body.back);
  res.redirect(back ? `${back}${back.includes('?') ? '&' : '?'}saved=1` : '/admin/questions?saved=1');
});

router.get('/admin/questions/:id/edit', (req, res) => {
  const q = db.prepare('SELECT * FROM questions WHERE id = ?').get(toId(req.params.id));
  if (!q) return res.status(404).render('404', { title: 'Not found' });
  questionForm(res, { form: formFromPuzzle(q) });
});

router.post('/admin/questions/:id', (req, res) => {
  const id = toId(req.params.id);
  if (!db.prepare('SELECT 1 FROM questions WHERE id = ?').get(id)) return res.redirect('/admin/questions');
  const { locationId, error: locationError } = readLocationChoice(req.body, id);
  const { puzzle, error } = readPuzzle(req.body);
  const problem = locationError || error;
  if (problem) return questionForm(res, { error: problem, form: { ...req.body, id } });
  savePuzzle(locationId, puzzle, id);
  logActivity(req.session.user, `Edited puzzle #${id}`);
  res.redirect('/admin/questions?saved=1');
});

router.post('/admin/questions/:id/delete', (req, res) => {
  const id = toId(req.params.id);
  db.prepare('DELETE FROM questions WHERE id = ?').run(id);
  logActivity(req.session.user, `Deleted puzzle #${id}`);
  const back = safeBack(req.body.back);
  res.redirect(back || '/admin/questions?deleted=1');
});

/* =====================================================================
   HOMEBASES
   A homebase is a place on the map. Each team gets a "Home Base" (start)
   and optionally a separate "Finish" point (falls back to its homebase).
   ===================================================================== */
function homebasesPage(res, extra = {}) {
  const assignments = db
    .prepare(
      `SELECT t.id AS team_id, t.name AS team, 'Home Base' AS type, h.name AS location, h.latitude, h.longitude
         FROM teams t JOIN homebases h ON h.id = t.homebase_id
       UNION ALL
       SELECT t.id, t.name, 'Finish', h.name, h.latitude, h.longitude
         FROM teams t JOIN homebases h ON h.id = t.finish_id
       ORDER BY 2, 3 DESC`
    )
    .all();
  const homebases = db
    .prepare(
      `SELECT h.*, (SELECT COUNT(*) FROM teams t WHERE t.homebase_id = h.id OR t.finish_id = h.id) AS teams
       FROM homebases h ORDER BY h.name`
    )
    .all();
  res.status(extra.error ? 400 : 200).render('admin/homebases', {
    title: 'Homebases',
    useMap: true,
    homebases,
    teams: db.prepare('SELECT id, name FROM teams ORDER BY name').all(),
    assignments,
    error: null,
    success: null,
    form: {},
    ...extra
  });
}

router.get('/admin/homebases', (req, res) => homebasesPage(res));

// Create a new homebase / finish point
router.post('/admin/homebases', (req, res) => {
  const name = (req.body.name || '').trim();
  const lat = toNum(req.body.latitude);
  const lng = toNum(req.body.longitude);
  const description = (req.body.description || '').trim() || null;
  if (name.length < 2) return homebasesPage(res, { error: 'Homebase name must be at least 2 characters.', form: req.body });
  if (!validLat(lat) || !validLng(lng)) {
    return homebasesPage(res, { error: 'Pick the homebase on the map or enter valid coordinates.', form: req.body });
  }
  db.prepare('INSERT INTO homebases (name, latitude, longitude, description) VALUES (?,?,?,?)').run(name, lat, lng, description);
  logActivity(req.session.user, `Created homebase "${name}"`);
  homebasesPage(res, { success: `Created "${name}". You can now assign it to a team.` });
});

// Assign a homebase to a team as its Home Base or Finish
router.post('/admin/homebases/assign', (req, res) => {
  const teamId = toId(req.body.team_id);
  const homebaseId = toId(req.body.homebase_id);
  const col = req.body.type === 'finish' ? 'finish_id' : 'homebase_id';
  const t = db.prepare('SELECT name FROM teams WHERE id = ?').get(teamId);
  const h = db.prepare('SELECT name FROM homebases WHERE id = ?').get(homebaseId);
  if (!t || !h) return homebasesPage(res, { error: 'Choose a team and a location.' });
  db.prepare(`UPDATE teams SET ${col} = ? WHERE id = ?`).run(homebaseId, teamId);
  const label = col === 'finish_id' ? 'finish' : 'homebase';
  logActivity(req.session.user, `Set ${label} for "${t.name}" to "${h.name}"`);
  homebasesPage(res, { success: `"${h.name}" is now the ${label} for ${t.name}.` });
});

// Apply one homebase to every team at once (useful if all teams share a start)
router.post('/admin/homebases/assign-all', (req, res) => {
  const homebaseId = toId(req.body.homebase_id);
  const col = req.body.type === 'finish' ? 'finish_id' : 'homebase_id';
  const h = db.prepare('SELECT name FROM homebases WHERE id = ?').get(homebaseId);
  if (!h) return homebasesPage(res, { error: 'Choose a location.' });
  db.prepare(`UPDATE teams SET ${col} = ?`).run(homebaseId);
  const label = col === 'finish_id' ? 'finish' : 'homebase';
  logActivity(req.session.user, `Set ${label} for all teams to "${h.name}"`);
  homebasesPage(res, { success: `"${h.name}" is now the ${label} for every team.` });
});

router.post('/admin/homebases/unassign', (req, res) => {
  const col = req.body.type === 'Finish' ? 'finish_id' : 'homebase_id';
  db.prepare(`UPDATE teams SET ${col} = NULL WHERE id = ?`).run(toId(req.body.team_id));
  res.redirect('/admin/homebases');
});

router.post('/admin/homebases/:id/delete', (req, res) => {
  const id = toId(req.params.id);
  const h = db.prepare('SELECT name FROM homebases WHERE id = ?').get(id);
  if (!h) return res.redirect('/admin/homebases');
  db.prepare('DELETE FROM homebases WHERE id = ?').run(id);
  logActivity(req.session.user, `Deleted homebase "${h.name}"`);
  homebasesPage(res, { success: `Deleted "${h.name}".` });
});

module.exports = router;
