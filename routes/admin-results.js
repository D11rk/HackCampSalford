// Admin pages for results: team rankings and downloadable reports.
const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { teamResults, getEvent, logActivity } = require('../lib/helpers');

const router = express.Router();
router.use('/admin', requireRole('admin'));

router.get('/admin/rankings', (req, res) => {
  res.render('admin/rankings', { title: 'Team rankings', teams: teamResults(), event: getEvent() });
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
           LEFT JOIN questions q ON q.id = (SELECT id FROM questions WHERE dip_location_id = l.id ORDER BY id LIMIT 1)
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
