// Who can log in. Runs when the website starts, and from "npm run fresh-start".
//
// On a laptop, the first start creates:
//   - the organiser: admin@example.com (or ADMIN_EMAIL), random password (or ADMIN_PASSWORD)
//   - 4 teams (Red, Blue, Green, Yellow) x 3 players, red1@dipradius.test ... yellow3@dipradius.test,
//     with temporary passwords (each player picks their own at first log-in)
// and writes every login to logins.txt (git-ignored). Online (NODE_ENV=production) only the
// organiser is created; use the dashboard's "Create teams & players" button for the rest.
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const db = require('../db/database');
const { createTeams } = require('./team-seed');
const { LOGINS_FILE, randomPassword, writeLogins } = require('./logins-file');

const production = process.env.NODE_ENV === 'production';

function ensurePeople() {
  if (db.prepare('SELECT COUNT(*) AS c FROM users').get().c > 0) return null;
  const rows = [];

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || randomPassword(12);
  db.prepare("INSERT INTO users (username, email, password_hash, role) VALUES ('admin', ?, ?, 'admin')").run(
    adminEmail,
    bcrypt.hashSync(adminPassword, 10)
  );
  if (!process.env.ADMIN_PASSWORD) rows.push({ group: 'Organiser (admin)', username: 'admin', email: adminEmail, password: adminPassword });

  if (!production) {
    // Used by the automatic tests: a known demo player in "Team Alpha"
    if (process.env.DEMO_PLAYER_PASSWORD) {
      const hb = db.prepare('SELECT id FROM homebases ORDER BY id LIMIT 1').get();
      const teamId = db
        .prepare('INSERT INTO teams (name, homebase_id, finish_id) VALUES (?,?,?)')
        .run('Team Alpha', hb ? hb.id : null, hb ? hb.id : null).lastInsertRowid;
      db.prepare("INSERT INTO users (username, email, password_hash, role, team_id) VALUES ('testuser', 'user@example.com', ?, 'user', ?)").run(
        bcrypt.hashSync(process.env.DEMO_PLAYER_PASSWORD, 10),
        teamId
      );
    }
    if (process.env.SKIP_TEAM_SEED !== '1') {
      for (const l of createTeams().logins) {
        rows.push({ group: l.team, username: l.username, email: l.email, password: l.password, temporary: true });
      }
    }
  }

  console.log(`Accounts created. Organiser login: ${adminEmail}`);
  if (rows.length) console.log(`All new logins are in ${writeLogins('New logins', rows, 'write')}`);
  return rows;
}

// Start again with new people: keeps locations, questions and homebases; removes every user,
// team, dip, past match, report and the timer, then makes new logins (see ensurePeople).
function freshStart() {
  db.exec('BEGIN');
  try {
    for (const table of ['sessions', 'live_locations', 'checkins', 'dips', 'match_dips', 'match_teams', 'matches',
      'reports', 'activity_log', 'users', 'teams']) {
      db.prepare(`DELETE FROM ${table}`).run();
    }
    db.prepare("DELETE FROM settings WHERE key IN ('event_start', 'event_end', 'archived_end')").run();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  // Old login files would now be wrong, so remove them
  const root = path.join(__dirname, '..');
  for (const f of [LOGINS_FILE, path.join(root, 'player-logins.txt'), path.join(root, 'db', 'local-logins.txt')]) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  return ensurePeople();
}

module.exports = { ensurePeople, freshStart };
