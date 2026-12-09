// Creates 4 teams with 3 players each, with temporary passwords (same as the admin dashboard button).
//
//   npm run seed:teams            create any teams/players that don't exist yet
//   npm run seed:teams -- --reset also give the 12 players NEW temporary passwords
//
// The logins are added to logins.txt (git-ignored, never uploaded).
// Uses the same database as the website (DB_FILE, or db/dipping.db).
const { createTeams } = require('../lib/team-seed');
const { writeLogins } = require('../lib/logins-file');

const { logins, skipped, homebase } = createTeams({ reset: process.argv.includes('--reset') });

if (!logins.length) {
  console.log(`All ${skipped} players already exist, so no passwords were changed.`);
  console.log('Run "npm run seed:teams -- --reset" to give them new temporary passwords.');
  process.exit(0);
}

const file = writeLogins(
  'Player logins',
  logins.map((l) => ({ group: l.team, username: l.username, email: l.email, password: l.password, temporary: true }))
);
console.log(`${logins.length} player logins written to ${file}`);
if (skipped) console.log(`${skipped} players already existed and kept their passwords.`);
if (!homebase) console.log("No homebase exists yet: set each team's homebase in Admin > Teams.");
