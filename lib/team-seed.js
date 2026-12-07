// Creates 4 teams (Red, Blue, Green, Yellow) with 3 players each, with temporary passwords.
// Used by the admin dashboard button and by "npm run seed:teams".
// Each player must choose their own password the first time they log in.

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db/database');

const TEAMS = ['Red', 'Blue', 'Green', 'Yellow'];
const PLAYERS_PER_TEAM = 3;

// Easy to read out loud: no 0/O, 1/l/I
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tempPassword = () => Array.from(crypto.randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join('');

// reset: also give players that already exist a NEW temporary password
// Returns { logins: [{ team, username, email, password }], skipped, homebase }
function createTeams({ reset = false } = {}) {
  // New teams start and finish at the first homebase, if there is one (change it later in Admin > Teams)
  const homebase = db.prepare('SELECT id, name FROM homebases ORDER BY id LIMIT 1').get() || null;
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
        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing && !reset) {
          skipped++;
          continue;
        }
        const password = tempPassword();
        const hash = bcrypt.hashSync(password, 10);
        if (existing) {
          db.prepare('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?').run(hash, existing.id);
        } else {
          db.prepare(
            "INSERT INTO users (username, email, password_hash, role, team_id, must_change_password) VALUES (?,?,?,'user',?,1)"
          ).run(username, email, hash, team.id);
        }
        logins.push({ team: teamName, username, email, password });
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return { logins, skipped, homebase };
}

module.exports = { createTeams, TEAMS, PLAYERS_PER_TEAM };
