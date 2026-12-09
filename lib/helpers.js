const db = require('../db/database');

// ---------- Rules (change these in one place) ----------
const RULES = {
  // Teams should have at least this many members at a dip. The app does NOT block
  // solo dips (client request) - it records them so the organiser can apply a penalty.
  expectedMembersPresent: 2,
  // A check-in counts towards "present" for this many minutes
  checkinWindowMinutes: 10,
  // Default check-in radius for new locations (client brief: within 15 m)
  defaultRadiusM: 15,
  // Points for a location with no puzzle (a plain dip)
  plainDipPoints: 10,
  // How close (metres) a team must be to its finish point to finish
  finishRadiusM: 100,
  // Live location: how often phones send their position, and when a position counts as stale
  liveShareSeconds: 15,
  liveStaleMinutes: 10
};

const toId = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const toNum = (v) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

const validLat = (n) => n !== null && n >= -90 && n <= 90;
const validLng = (n) => n !== null && n >= -180 && n <= 180;

// Distance between two points in metres (haversine)
function distanceM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

// ---------- Which locations a team has to dip ----------
// A location with no teams ticked is for every team; otherwise only for the ticked teams.
// Use inside a query on dip_locations "l"; it takes one parameter, the team id.
const FOR_TEAM = `l.is_active = 1 AND (
  NOT EXISTS (SELECT 1 FROM location_teams lt WHERE lt.dip_location_id = l.id)
  OR EXISTS (SELECT 1 FROM location_teams lt WHERE lt.dip_location_id = l.id AND lt.team_id = ?))`;

// How many of its locations a team still has to dip
function locationsLeft(teamId) {
  return db
    .prepare(`SELECT COUNT(*) AS c FROM dip_locations l WHERE ${FOR_TEAM}
              AND NOT EXISTS (SELECT 1 FROM dips d WHERE d.dip_location_id = l.id AND d.team_id = ?)`)
    .get(teamId, teamId).c;
}
const locationsForTeam = (teamId) => db.prepare(`SELECT COUNT(*) AS c FROM dip_locations l WHERE ${FOR_TEAM}`).get(teamId).c;

// ---------- Activity log ----------
function logActivity(user, action) {
  db.prepare('INSERT INTO activity_log (user_id, username, action) VALUES (?,?,?)').run(
    user ? user.id : null,
    user ? user.username : null,
    action
  );
}

// ---------- Challenge timer ----------
const getSetting = (key) => {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
};
const setSetting = (key, value) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    value
  );

// status: 'not_set' (no timer - play is open), 'running', 'ended'
function getEvent() {
  const start = getSetting('event_start');
  const end = getSetting('event_end');
  let status = 'not_set';
  if (start && end) status = Date.now() >= Date.parse(end) ? 'ended' : 'running';
  // The first time we notice the challenge has ended (Stop pressed or timer ran out), save this
  // match's results as a past match and reset every team's progress to 0 for the next one.
  if (status === 'ended' && getSetting('archived_end') !== end) {
    require('./matches').archiveMatch({ start, end });
    setSetting('archived_end', end);
  }
  return { start, end, status };
}

function startEvent(minutes) {
  const now = new Date();
  setSetting('event_start', now.toISOString());
  setSetting('event_end', new Date(now.getTime() + minutes * 60000).toISOString());
}

function stopEvent() {
  if (getSetting('event_start')) setSetting('event_end', new Date().toISOString());
  db.prepare('DELETE FROM live_locations').run(); // stop keeping people's positions once it's over
  getEvent(); // archives the match and resets progress
}

function resetEvent() {
  db.prepare("DELETE FROM settings WHERE key IN ('event_start','event_end')").run();
  db.prepare('DELETE FROM live_locations').run();
}

// Start a fresh match: every team can dip every location again.
// Anything in the live match is first saved as a past match (nothing is lost), then the
// dips, check-ins, finish times, live positions and the timer are cleared.
// Teams, players, locations and questions are kept.
function resetMatch() {
  const dips = db.prepare('SELECT COUNT(*) AS c FROM dips').get().c;
  require('./matches').archiveMatch({ start: getSetting('event_start'), end: getSetting('event_end') });
  resetEvent();
  return dips;
}

// Players whose phones have reported a position recently
function livePositions(teamId) {
  return db
    .prepare(
      `SELECT u.id AS user_id, u.username, t.id AS team_id, t.name AS team,
              ll.latitude, ll.longitude, ll.accuracy_m,
              CAST((julianday('now') - julianday(ll.updated_at)) * 86400 AS INTEGER) AS age_s
       FROM live_locations ll JOIN users u ON u.id = ll.user_id LEFT JOIN teams t ON t.id = u.team_id
       WHERE ll.updated_at >= datetime('now', ?) ${teamId ? 'AND u.team_id = ?' : ''}
       ORDER BY t.name, u.username`
    )
    .all(`-${RULES.liveStaleMinutes} minutes`, ...(teamId ? [teamId] : []));
}

// ---------- Is the event complete? ----------
// Teams that have players. The event is complete when every one of them has finished.
function eventProgress() {
  const teams = db
    .prepare(
      `SELECT t.id, t.name, t.finished_at FROM teams t
       WHERE EXISTS (SELECT 1 FROM users u WHERE u.team_id = t.id AND u.role = 'user') ORDER BY t.name`
    )
    .all();
  const finished = teams.filter((t) => t.finished_at);
  return {
    total: teams.length,
    finished: finished.length,
    finishedTeams: finished.sort((a, b) => a.finished_at.localeCompare(b.finished_at)),
    waiting: teams.filter((t) => !t.finished_at).map((t) => t.name),
    allFinished: teams.length > 0 && finished.length === teams.length
  };
}

// SQLite times ("2026-12-09 12:30:00") are UTC without a zone; turn them into ISO for the browser
const isoTime = (s) => (s && !/[zZ]$|[+-]\d\d:\d\d$/.test(s) ? s.replace(' ', 'T') + 'Z' : s);

// ---------- Team results / rankings ----------
// One row per team with score, dips, puzzles correct, finish time and status, best first.
function teamResults() {
  const rows = db
    .prepare(
      `SELECT t.id, t.name, t.finished_at,
              h.name AS homebase, f.name AS finish,
              (SELECT COUNT(*) FROM users u WHERE u.team_id = t.id) AS members,
              COUNT(d.id) AS dips,
              COALESCE(SUM(d.points_awarded), 0) AS score,
              COALESCE(SUM(d.answered_correctly), 0) AS correct,
              COALESCE(SUM(d.members_present < ${RULES.expectedMembersPresent}), 0) AS solo,
              MAX(d.completed_at) AS last_dip
       FROM teams t
       LEFT JOIN homebases h ON h.id = t.homebase_id
       LEFT JOIN homebases f ON f.id = t.finish_id
       LEFT JOIN dips d ON d.team_id = t.id
       GROUP BY t.id`
    )
    .all();

  rows.forEach((r) => {
    r.status = r.finished_at ? 'Finished' : r.dips > 0 ? 'In progress' : 'Not started';
    const totalLocations = locationsForTeam(r.id); // each team can have its own locations
    r.progress = totalLocations ? Math.min(100, Math.round((r.dips / totalLocations) * 100)) : 0;
    r.totalLocations = totalLocations;
  });

  // Highest score first; ties go to the team that finished (or last dipped) earliest
  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const at = a.finished_at || a.last_dip || '9999';
    const bt = b.finished_at || b.last_dip || '9999';
    return at.localeCompare(bt) || a.name.localeCompare(b.name);
  });
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

// JSON for an inline <script type="application/json"> tag, safe from </script> breakouts
const safeJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

module.exports = {
  RULES,
  FOR_TEAM,
  locationsLeft,
  locationsForTeam,
  toId,
  toNum,
  validLat,
  validLng,
  distanceM,
  logActivity,
  getEvent,
  startEvent,
  stopEvent,
  resetEvent,
  resetMatch,
  teamResults,
  livePositions,
  eventProgress,
  isoTime,
  safeJson
};
