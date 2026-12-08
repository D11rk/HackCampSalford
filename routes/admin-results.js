// Admin pages for results: team rankings and downloadable reports.
const express = require('express');
const db = require('../db/database');
const { requireRole } = require('../middleware/auth');
const { RULES, getEvent, logActivity, toId } = require('../lib/helpers');
const { listMatches, pickMatch, matchDips, matchResults } = require('../lib/matches');

const router = express.Router();
router.use('/admin', requireRole('admin'));

const matchQuery = (match) => (match ? `match=${match.id}` : 'match=live');

router.get('/admin/rankings', (req, res) => {
  const match = pickMatch(req.query);
  res.render('admin/rankings', {
    title: 'Team rankings',
    teams: matchResults(match),
    event: getEvent(),
    match,
    matches: listMatches(),
    matchQuery: matchQuery(match)
  });
});

// ---------- Dip log (who dipped where, and when) ----------
router.get('/admin/dips', (req, res) => {
  const match = pickMatch(req.query);
  const teamId = toId(req.query.team);
  const soloOnly = req.query.solo === '1';
  const dips = matchDips(match, { teamId, soloOnly }).reverse(); // newest first
  const teams = match
    ? db.prepare('SELECT team_id AS id, team_name AS name FROM match_teams WHERE match_id = ? ORDER BY team_name').all(match.id)
    : db.prepare('SELECT id, name FROM teams ORDER BY name').all();
  res.render('admin/dips', {
    title: 'Dip log',
    dips,
    teams,
    filter: { team: teamId, solo: soloOnly },
    expected: RULES.expectedMembersPresent,
    event: getEvent(),
    match,
    matches: listMatches(),
    matchQuery: matchQuery(match)
  });
});

// ---------- Reports ----------
// Each report is a title, description, and a function that returns rows (plain objects).
// match = null for the live match, or a past match.
const REPORTS = {
  dips: {
    title: 'Dip log',
    description: 'Every dip, with the team, the person and the time it was logged.',
    perMatch: true,
    rows: (match) =>
      matchDips(match).map((d) => ({
        time: d.completed_at,
        team: d.team,
        player: d.username,
        location: d.location,
        type: d.answer_given === null ? 'dip' : 'question',
        members_present: d.members_present,
        solo: d.members_present < RULES.expectedMembersPresent ? 'yes' : 'no',
        latitude: d.submitted_lat,
        longitude: d.submitted_lng,
        points: d.points_awarded
      }))
  },
  results: {
    title: 'Team results',
    description: "Each team's final score, finish time and status.",
    perMatch: true,
    rows: (match) =>
      matchResults(match).map((t) => ({
        rank: t.rank,
        team: t.name,
        members: t.members,
        score: t.score,
        dips: t.dips,
        correct_answers: t.correct,
        solo_dips: t.solo,
        finish_time: t.finished_at || '',
        status: t.status
      }))
  },
  answers: {
    title: 'Answers',
    description: 'Answers given at each location, and whether they were correct.',
    perMatch: true,
    rows: (match) =>
      matchDips(match)
        .filter((d) => d.answer_given !== null)
        .map((d) => ({
          time: d.completed_at,
          team: d.team,
          player: d.username,
          location: d.location,
          question: d.question_text,
          answer_given: d.answer_given,
          correct_answer: d.correct_answer,
          correct: d.answered_correctly ? 'yes' : 'no'
        }))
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
  res.render('admin/reports', { title: 'Reports', reports: REPORTS, recent, matches: listMatches() });
});

router.get('/admin/reports/:kind', (req, res) => {
  const report = REPORTS[req.params.kind];
  if (!report) return res.status(404).render('404', { title: 'Not found' });
  const format = req.query.format === 'json' ? 'json' : 'csv';
  const match = report.perMatch ? pickMatch(req.query) : null;
  const rows = report.rows(match);
  db.prepare('INSERT INTO reports (kind, format, rows, created_by) VALUES (?,?,?,?)').run(
    req.params.kind,
    format,
    rows.length,
    req.session.user.username
  );
  logActivity(req.session.user, `Generated ${report.title} report (${format.toUpperCase()})`);

  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const filename = `${req.params.kind}${match ? '-match' + match.id : ''}-${stamp}.${format}`;
  res.attachment(filename);
  if (format === 'json') return res.type('application/json').send(JSON.stringify(rows, null, 2));
  res.type('text/csv').send(toCsv(rows));
});

module.exports = router;
