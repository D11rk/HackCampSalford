const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'dipping.db');
const db = new DatabaseSync(DB_FILE);
const { randomPassword, writeLogins } = require('../lib/logins-file'); // logins.txt (git-ignored)

db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Older local databases were created before some columns existed.
// CREATE TABLE IF NOT EXISTS won't add them, so add any that are missing.
function addColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn('teams', 'finish_id', 'INTEGER REFERENCES homebases(id) ON DELETE SET NULL');
addColumn('teams', 'finished_at', 'TEXT');
addColumn('dips', 'user_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL');
addColumn('dips', 'answer_given', 'TEXT');
addColumn('dips', 'members_present', 'INTEGER NOT NULL DEFAULT 1');
addColumn('users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
addColumn('questions', 'kind', 'TEXT');
// Puzzles made before puzzle types existed: options = multiple choice, otherwise typed answer
db.exec(`UPDATE questions SET kind = CASE WHEN EXISTS (SELECT 1 FROM answers a WHERE a.question_id = questions.id)
          THEN 'choice' ELSE 'text' END WHERE kind IS NULL`);
addColumn('match_teams', 'total_locations', 'INTEGER');

// The question bank: questions used to have to belong to a location. Rebuild the table so
// dip_location_id can be empty (a question waiting in the bank) and deleting a location puts
// its question back in the bank instead of deleting it.
const qLocation = db.prepare('PRAGMA table_info(questions)').all().find((c) => c.name === 'dip_location_id');
if (qLocation && qLocation.notnull) {
  db.exec('PRAGMA foreign_keys = OFF'); // so dropping the old table doesn't delete the answers
  db.exec(`BEGIN;
    CREATE TABLE questions_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dip_location_id INTEGER,
      type TEXT NOT NULL CHECK (type IN ('question','puzzle')) DEFAULT 'question',
      kind TEXT,
      question_text TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 10,
      FOREIGN KEY (dip_location_id) REFERENCES dip_locations(id) ON DELETE SET NULL
    );
    INSERT INTO questions_new (id, dip_location_id, type, kind, question_text, correct_answer, points)
      SELECT id, dip_location_id, type, kind, question_text, correct_answer, points FROM questions;
    DROP TABLE questions;
    ALTER TABLE questions_new RENAME TO questions;
    COMMIT;`);
  db.exec('PRAGMA foreign_keys = ON');
}
// Riddles are questions, not puzzles: the type always follows the answer style
db.exec(`UPDATE questions SET type = CASE WHEN kind IN ('choice','text') THEN 'question' ELSE 'puzzle' END`);

// A brand-new database: the live site's organiser login must come from the host's settings
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0 && process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
  console.error("First run online: set ADMIN_EMAIL and ADMIN_PASSWORD in the host's environment variables, then start again.");
  process.exit(1);
}

// Sample content the first time only (an empty database), on laptops only: the live site
// (NODE_ENV=production) starts completely empty so the organiser adds the real course.
// People (admin, teams, players) are created by lib/setup.js when the website starts, or by "npm run fresh-start".
const isEmpty = ['users', 'homebases', 'dip_locations'].every((t) => db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c === 0);
if (isEmpty && process.env.NODE_ENV !== 'production') {
  db.prepare('INSERT INTO homebases (name, latitude, longitude, description) VALUES (?,?,?,?)')
    .run('Test Homebase', 51.5074, -0.1278, 'Sample homebase - replace with real data');

  // Sample dip locations so the map isn't empty
  const loc = db.prepare('INSERT INTO dip_locations (name, latitude, longitude, radius_m) VALUES (?,?,?,?)');
  const q = db.prepare(
    "INSERT INTO questions (dip_location_id, type, kind, question_text, correct_answer, points) VALUES (?,?,?,?,?,?)"
  );
  const a = db.prepare('INSERT INTO answers (question_id, answer_text, is_correct) VALUES (?,?,?)');

  const l1 = loc.run('Sample Location 1', 51.5081, -0.1281, 15).lastInsertRowid;
  const q1 = q.run(l1, 'question', 'choice', 'Sample question - how many sides does a square have?', '4', 10).lastInsertRowid;
  [['3', 0], ['4', 1], ['5', 0], ['6', 0]].forEach(([t, c]) => a.run(q1, t, c));

  const l2 = loc.run('Sample Location 2', 51.5101, -0.1340, 15).lastInsertRowid;
  const q2 = q.run(l2, 'question', 'choice', 'Sample riddle - what has keys but cannot open locks?', 'Piano', 20).lastInsertRowid;
  [['Piano', 1], ['Map', 0], ['Keyboard warrior', 0], ['Castle', 0]].forEach(([t, c]) => a.run(q2, t, c));

  // A plain dip location (no puzzle - players just press Dip)
  loc.run('Sample Location 3', 51.5068, -0.1235, 15);

  // One sample of each hands-on puzzle type
  const l4 = loc.run('Sample Location 4', 51.5055, -0.1300, 15).lastInsertRowid;
  q.run(l4, 'puzzle', 'scramble', 'Unscramble the letters to spell a river in London.', 'THAMES', 15);

  const l5 = loc.run('Sample Location 5', 51.5045, -0.1250, 15).lastInsertRowid;
  const q5 = q.run(l5, 'puzzle', 'order', 'Put these numbers in order, smallest first.', '', 15).lastInsertRowid;
  ['One', 'Two', 'Three', 'Four'].forEach((t) => a.run(q5, t, 0)); // saved in the correct order

  const l6 = loc.run('Sample Location 6', 51.5090, -0.1220, 15).lastInsertRowid;
  q.run(l6, 'puzzle', 'code', 'Unlock the padlock: the code is the year the Great Fire of London happened.', '1666', 20);

  console.log('Database created with sample locations and questions.');
}

// Older copies of this project used demo passwords that were published on GitHub.
// If any account still has one, give it a new random password so it can't be guessed.
const RETIRED = ['Admin123!', 'User123!'];
const retiredFixed = [];
for (const u of db.prepare("SELECT id, email, password_hash FROM users WHERE email IN ('admin@example.com', 'user@example.com')").all()) {
  if (RETIRED.some((pw) => bcrypt.compareSync(pw, u.password_hash))) {
    const password = randomPassword();
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), u.id);
    retiredFixed.push({ email: u.email, password });
  }
}
if (retiredFixed.length) console.log(`Old public demo passwords replaced (see ${writeLogins('Old public demo passwords replaced', retiredFixed)})`);

module.exports = db;
