// Admin pages for results: team rankings and downloadable reports.
const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { RULES, teamResults, getEvent, logActivity, toId } = require('../lib/helpers');

const router = express.Router();
router.use('/admin', requireRole('admin'));

router.get('/admin/rankings', (req, res) => {
  res.render('admin/rankings', { title: 'Team rankings', teams: teamResults(), event: getEvent() });
});

// ---------- Dip log (who dipped where, and when) ----------
router.get('/admin/dips', (req, res) => {
  const teamId = toId(req.query.team);
  const soloOnly = req.query.solo === '1';
  const where = [];
  const params = [];
  if (teamId) { where.push('d.team_id = ?'); params.push(teamId); }
  if (soloOnly) { where.push('d.members_present < ?'); params.push(RULES.expectedMembersPresent); }
  const dips = db
    .prepare(
      `SELECT d.id, d.completed_at, d.points_awarded, d.answered_correctly, d.answer_given, d.members_present,
              d.submitted_lat, d.submitted_lng, t.id AS team_id, t.name AS team, u.username, l.name AS location,
              (SELECT GROUP_CONCAT(DISTINCT u2.username) FROM checkins c JOIN users u2 ON u2.id = c.user_id
                WHERE c.team_id = d.team_id AND c.dip_location_id = d.dip_location_id
                  AND c.created_at BETWEEN datetime(d.completed_at, ?) AND d.completed_at) AS present
       FROM dips d JOIN teams t ON t.id = d.team_id JOIN dip_locations l ON l.id = d.dip_location_id
       LEFT JOIN users u ON u.id = d.user_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY d.completed_at DESC, d.id DESC`
    )
    .all(`-${RULES.checkinWindowMinutes} minutes`, ...params);
  res.render('admin/dips', {
    title: 'Dip log',
    dips,
    teams: db.prepare('SELECT id, name FROM teams ORDER BY name').all(),
    filter: { team: teamId, solo: soloOnly },
    expected: RULES.expectedMembersPresent,
    event: getEvent()
  });
});

// ---------- Reports ----------
// Each report is a title, description, and a function that returns rows (plain objects).
const REPORTS = {
  dips: {
    title: 'Dip log',
    description: 'Every dip, with the team, the person and the time it was logged.',
    rows: () =>
      db
        .prepare(
          `SELECT d.completed_at AS time, t.name AS team, u.username AS player, l.name AS location,
                  CASE WHEN d.answer_given IS NULL THEN 'dip' ELSE 'puzzle' END AS type,
                  d.members_present, CASE WHEN d.members_present < ${RULES.expectedMembersPresent} THEN 'yes' ELSE 'no' END AS solo,
                  d.submitted_lat AS latitude, d.submitted_lng AS longitude, d.points_awarded AS points
           FROM dips d JOIN teams t ON t.id = d.team_id JOIN dip_locations l ON l.id = d.dip_location_id
           LEFT JOIN users u ON u.id = d.user_id ORDER BY d.completed_at`
        )
        .all()
  },
  results: {
    title: 'Team results',
    description: "Each team's final score, finish time and status.",
    rows: () =>
      teamResults().map((t) => ({
        rank: t.rank,
        team: t.name,
        members: t.members,
        score: t.score,
        dips: t.dips,
        puzzles_correct: t.correct,
        solo_dips: t.solo,
        finish_time: t.finished_at || '',
        status: t.status
      }))
  },
  answers: {
    title: 'Puzzle answers',
    description: 'Answers given at each location, and whether they were correct.',
    rows: () =>
      db
        .prepare(
          `SELECT d.completed_at AS time, t.name AS team, u.username AS player, l.name AS location,
                  q.question_text AS question, d.answer_given, q.correct_answer,
                  CASE d.answered_correctly WHEN 1 THEN 'yes' ELSE 'no' END AS correct
           FROM dips d JOIN teams t ON t.id = d.team_id JOIN dip_locations l ON l.id = d.dip_location_id
           LEFT JOIN users u ON u.id = d.user_id
           JOIN questions q ON q.id = (SELECT id FROM questions WHERE dip_location_id = l.id ORDER BY id LIMIT 1)
           WHERE d.answer_given IS NOT NULL
           ORDER BY d.completed_at`
        )
        .all()
  },
  activity: {
    title: 'Activity log',
    description: 'Sign-ins, team changes and other admin actions.',
    rows: () => db.prepare('SELECT created_at AS time, username AS user, action FROM activity_log ORDER BY id').all()
  }
};

// CSV with quoting, and a leading ' on values that a spreadsheet would treat as a formula
function toCsv(rows) {
  if (!rows.length) return 'no data\r\n';
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cols = Object.keys(rows[0]);
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}

router.get('/admin/reports', (req, res) => {
  const recent = db.prepare('SELECT * FROM reports ORDER BY id DESC LIMIT 10').all();
  recent.forEach((r) => (r.title = REPORTS[r.kind] ? REPORTS[r.kind].title : r.kind));
  res.render('admin/reports', { title: 'Reports', reports: REPORTS, recent });
});

router.get('/admin/reports/:kind', (req, res) => {
  const report = REPORTS[req.params.kind];
  if (!report) return res.status(404).render('404', { title: 'Not found' });
  const format = req.query.format === 'json' ? 'json' : 'csv';
  const rows = report.rows();
  db.prepare('INSERT INTO reports (kind, format, rows, created_by) VALUES (?,?,?,?)').run(
    req.params.kind,
    format,
    rows.length,
    req.session.user.username
  );
  logActivity(req.session.user, `Generated ${report.title} report (${format.toUpperCase()})`);

  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const filename = `${req.params.kind}-${stamp}.${format}`;
  res.attachment(filename);
  if (format === 'json') return res.type('application/json').send(JSON.stringify(rows, null, 2));
  res.type('text/csv').send(toCsv(rows));
});

module.exports = router;
