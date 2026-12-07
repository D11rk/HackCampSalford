// Creates 4 teams with 3 players each, with temporary passwords.
//
//   npm run seed:teams            create any teams/players that don't exist yet
//   npm run seed:teams -- --reset also give the 12 players NEW temporary passwords
//
// The logins are written to player-logins.txt in the project folder. That file is in
// .gitignore, so the passwords never go to GitHub. Hand them out, then delete the file.
// Each player must choose their own password the first time they log in.
// Uses the same database as the website (DB_FILE, or db/dipping.db).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../db/database');

const TEAMS = ['Red', 'Blue', 'Green', 'Yellow'];
const PLAYERS_PER_TEAM = 3;
const OUT_FILE = process.env.LOGINS_FILE || path.join(__dirname, '..', 'player-logins.txt');
const reset = process.argv.includes('--reset');

// Easy to read out loud: no 0/O, 1/l/I
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tempPassword = () => Array.from(crypto.randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join('');

// New teams start and finish at the first homebase, if there is one (change it later in Admin > Teams)
const homebase = db.prepare('SELECT id, name FROM homebases ORDER BY id LIMIT 1').get();

const logins = [];
let skipped = 0;

db.exec('BEGIN');
try {
  for (const colour of TEAMS) {
    const teamName = `Team ${colour}`;
    let team = db.prepare('SELECT id FROM teams WHERE name = ?').get(teamName);
    if (!team) {
      const id = db
        .prepare('INSERT INTO teams (name, homebase_id, finish_id) VALUES (?,?,?)')
        .run(teamName, homebase ? homebase.id : null, homebase ? homebase.id : null).lastInsertRowid;
      team = { id };
    }

    for (let n = 1; n <= PLAYERS_PER_TEAM; n++) {
      const username = `${colour.toLowerCase()}${n}`;
      const email = `${username}@dipradius.test`;
      const password = tempPassword();
      const hash = bcrypt.hashSync(password, 10);
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);

      if (!existing) {
        db.prepare(
          "INSERT INTO users (username, email, password_hash, role, team_id, must_change_password) VALUES (?,?,?,'user',?,1)"
        ).run(username, email, hash, team.id);
      } else if (reset) {
        db.prepare('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?').run(hash, existing.id);
      } else {
        skipped++;
        continue;
      }
      logins.push({ team: teamName, username, email, password });
    }
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}

if (!logins.length) {
  console.log(`All ${skipped} players already exist, so no passwords were changed.`);
  console.log('Run "npm run seed:teams -- --reset" to give them new temporary passwords.');
  process.exit(0);
}

const lines = [
  'Dip Radius - player logins (TEMPORARY passwords)',
  `Created ${new Date().toLocaleString('en-GB')}`,
  'Each player must choose their own password the first time they log in.',
  'Keep this file private. It is in .gitignore so it is never uploaded. Delete it once handed out.',
  ''
];
let current = '';
for (const l of logins) {
  if (l.team !== current) {
    current = l.team;
    lines.push('', current, '-'.repeat(current.length));
  }
  lines.push(`  ${l.username.padEnd(8)}  email: ${l.email.padEnd(24)}  temporary password: ${l.password}`);
}
// Some players already existed: add to the file instead of wiping their earlier passwords
if (skipped && fs.existsSync(OUT_FILE)) fs.appendFileSync(OUT_FILE, '\n\n' + lines.join('\n') + '\n');
else fs.writeFileSync(OUT_FILE, lines.join('\n') + '\n');

console.log(`${logins.length} player logins written to ${OUT_FILE}`);
if (skipped) console.log(`${skipped} players already existed and kept their passwords.`);
if (!homebase) console.log('No homebase exists yet: set each team\'s homebase in Admin > Teams.');
