// Past matches.
// When a challenge ends (timer runs out, Stop challenge, or Reset match), the results are
// copied into matches / match_teams / match_dips, and the live dips are cleared so every
// team's progress goes back to 0. Rankings, the dip log, reports and team details can show
// either the live match or any past match.
const db = require('../db/database');
const { RULES, teamResults, locationsForTeam } = require('./helpers');

// Copy the live results into a new past match, then clear them. Returns the match id,
// or null if nothing happened in the live match (nothing to keep).
function archiveMatch({ start = null, end = null } = {}) {
  const dips = db.prepare('SELECT COUNT(*) AS c FROM dips').get().c;
  const finished = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE finished_at IS NOT NULL').get().c;
  if (!dips && !finished) return null;

  db.exec('BEGIN');
  try {
    const total = db.prepare('SELECT COUNT(*) AS c FROM dip_locations WHERE is_active = 1').get().c;
    const matchId = db
      .prepare('INSERT INTO matches (started_at, ended_at, total_locations) VALUES (?,?,?)')
      .run(start, end || new Date().toISOString(), total).lastInsertRowid;

    const teams = db
      .prepare(
        `SELECT t.id, t.name, h.name AS homebase, f.name AS finish, t.finished_at,
                (SELECT COUNT(*) FROM users u WHERE u.team_id = t.id) AS members
         FROM teams t LEFT JOIN homebases h ON h.id = t.homebase_id LEFT JOIN homebases f ON f.id = t.finish_id`
      )
      .all();
    const addTeam = db.prepare(
      `INSERT INTO match_teams (match_id, team_id, team_name, homebase, finish, members, finished_at, total_locations)
       VALUES (?,?,?,?,?,?,?,?)`
    );
    for (const t of teams) {
      addTeam.run(matchId, t.id, t.name, t.homebase, t.finish, t.members, t.finished_at, locationsForTeam(t.id));
    }

    db.prepare(
      `INSERT INTO match_dips (match_id, team_id, team_name, location_name, username, completed_at, question_text,
                               answer_given, correct_answer, answered_correctly, points_awarded, members_present,
                               submitted_lat, submitted_lng)
       SELECT ?, d.team_id, t.name, l.name, u.username, d.completed_at, q.question_text,
              d.answer_given, q.correct_answer, d.answered_correctly, d.points_awarded, d.members_present,
              d.submitted_lat, d.submitted_lng
       FROM dips d JOIN teams t ON t.id = d.team_id JOIN dip_locations l ON l.id = d.dip_location_id
       LEFT JOIN users u ON u.id = d.user_id
       LEFT JOIN questions q ON q.id = (SELECT id FROM questions WHERE dip_location_id = l.id ORDER BY id LIMIT 1)`
    ).run(matchId);

    db.prepare('DELETE FROM dips').run();
    db.prepare('DELETE FROM checkins').run();
    db.prepare('UPDATE teams SET finished_at = NULL').run();
    db.exec('COMMIT');
    return matchId;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// Newest first, with a readable label
function listMatches() {
  return db
    .prepare(
      `SELECT m.*, (SELECT COUNT(*) FROM match_dips d WHERE d.match_id = m.id) AS dips
       FROM matches m ORDER BY m.id DESC`
    )
    .all()
    .map((m) => ({ ...m, label: `Match ${m.id} (ended ${m.ended_at.slice(0, 16).replace('T', ' ')})` }));
}

const getMatch = (id) => (id ? db.prepare('SELECT * FROM matches WHERE id = ?').get(id) || null : null);

// Which match a page shows: ?match=<id> for a past one, ?match=live for the live one.
// With no choice: the live match, unless it's empty and a past match exists (just after a challenge ended).
function pickMatch(query) {
  const q = query.match;
  if (q === 'live') return null;
  const asked = getMatch(Number.parseInt(q, 10));
  if (asked) return asked;
  const liveDips = db.prepare('SELECT COUNT(*) AS c FROM dips').get().c;
  if (liveDips) return null;
  return db.prepare('SELECT * FROM matches ORDER BY id DESC LIMIT 1').get() || null;
}

// Every dip of a match, in one shape for live and past matches
function matchDips(match, { teamId = null, teamName = null, soloOnly = false } = {}) {
  const solo = RULES.expectedMembersPresent;
  if (!match) {
    return db
      .prepare(
        `SELECT d.id, d.team_id, t.name AS team, l.name AS location, u.username, d.completed_at,
                q.question_text, d.answer_given, q.correct_answer, d.answered_correctly, d.points_awarded,
                d.members_present, d.submitted_lat, d.submitted_lng,
                (SELECT GROUP_CONCAT(DISTINCT u2.username) FROM checkins c JOIN users u2 ON u2.id = c.user_id
                  WHERE c.team_id = d.team_id AND c.dip_location_id = d.dip_location_id
                    AND c.created_at BETWEEN datetime(d.completed_at, ?) AND d.completed_at) AS present
         FROM dips d JOIN teams t ON t.id = d.team_id JOIN dip_locations l ON l.id = d.dip_location_id
         LEFT JOIN users u ON u.id = d.user_id
         LEFT JOIN questions q ON q.id = (SELECT id FROM questions WHERE dip_location_id = l.id ORDER BY id LIMIT 1)
         WHERE (? IS NULL OR d.team_id = ?) AND (? = 0 OR d.members_present < ?)
         ORDER BY d.completed_at, d.id`
      )
      .all(`-${RULES.checkinWindowMinutes} minutes`, teamId, teamId, soloOnly ? 1 : 0, solo);
  }
  return db
    .prepare(
      `SELECT d.id, d.team_id, d.team_name AS team, d.location_name AS location, d.username, d.completed_at,
              d.question_text, d.answer_given, d.correct_answer, d.answered_correctly, d.points_awarded,
              d.members_present, d.submitted_lat, d.submitted_lng, NULL AS present
       FROM match_dips d
       WHERE d.match_id = ? AND (? IS NULL OR d.team_id = ?) AND (? IS NULL OR d.team_name = ?)
         AND (? = 0 OR d.members_present < ?)
       ORDER BY d.completed_at, d.id`
    )
    .all(match.id, teamId, teamId, teamName, teamName, soloOnly ? 1 : 0, solo);
}

// Team results (same shape as teamResults) for a live or past match
function matchResults(match) {
  if (!match) return teamResults();
  const rows = db
    .prepare(
      `SELECT mt.team_id AS id, mt.team_name AS name, mt.homebase, mt.finish, mt.members, mt.finished_at,
              COUNT(d.id) AS dips, COALESCE(SUM(d.points_awarded), 0) AS score,
              COALESCE(SUM(d.answered_correctly), 0) AS correct,
              COALESCE(SUM(d.members_present < ${RULES.expectedMembersPresent}), 0) AS solo,
              MAX(d.completed_at) AS last_dip, mt.total_locations
       FROM match_teams mt LEFT JOIN match_dips d ON d.match_id = mt.match_id AND d.team_name = mt.team_name
       WHERE mt.match_id = ? GROUP BY mt.team_name`
    )
    .all(match.id);
  rows.forEach((r) => {
    r.status = r.finished_at ? 'Finished' : r.dips > 0 ? 'Did not finish' : 'Did not start';
    // Matches saved before teams had their own locations only kept one total for everyone
    r.totalLocations = r.total_locations != null ? r.total_locations : match.total_locations;
    r.progress = r.totalLocations ? Math.min(100, Math.round((r.dips / r.totalLocations) * 100)) : 0;
  });
  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const at = a.finished_at || a.last_dip || '9999';
    const bt = b.finished_at || b.last_dip || '9999';
    return at.localeCompare(bt) || a.name.localeCompare(b.name);
  });
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

module.exports = { archiveMatch, listMatches, getMatch, pickMatch, matchDips, matchResults };
