// Creates 4 teams with 3 players each, with temporary passwords (same as the admin dashboard button).
//
//   npm run seed:teams            create any teams/players that don't exist yet
//   npm run seed:teams -- --reset also give the 12 players NEW temporary passwords
//
// The logins are written to player-logins.txt in the project folder. That file is in
// .gitignore, so the passwords never go to GitHub. Hand them out, then delete the file.
// Uses the same database as the website (DB_FILE, or db/dipping.db).

const fs = require('fs');
const path = require('path');
const { createTeams } = require('../lib/team-seed');

const OUT_FILE = process.env.LOGINS_FILE || path.join(__dirname, '..', 'player-logins.txt');
const { logins, skipped, homebase } = createTeams({ reset: process.argv.includes('--reset') });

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
if (!homebase) console.log("No homebase exists yet: set each team's homebase in Admin > Teams.");
