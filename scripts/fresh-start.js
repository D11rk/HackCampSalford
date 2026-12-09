// npm run fresh-start
// Starts again with new people and new passwords:
//   - backs up the database first (db/dipping.db-backup-<date>, git-ignored)
//   - removes every user, team, dip, past match, report and the timer
//   - keeps your locations, questions and homebases
//   - creates a new admin and 4 teams x 3 players, and writes all logins to logins.txt (git-ignored)
// Stop the website before running this.
const path = require('path');

if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
  console.error('This deletes every account. On the live site, run it with --force if you really mean it.');
  process.exit(1);
}

const db = require('../db/database');
const { freshStart } = require('../lib/setup');

const dbFile = process.env.DB_FILE || path.join(__dirname, '..', 'db', 'dipping.db');
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const backup = `${dbFile}-backup-${stamp}`;
db.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
console.log(`Backup saved: ${backup}`);

const rows = freshStart();
console.log(`Fresh start done: ${rows.length} new logins. Locations, questions and homebases were kept.`);
