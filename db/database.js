const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'dipping.db');
const db = new DatabaseSync(DB_FILE);

// No passwords live in the code or on GitHub. When the app has to make one up, it goes into
// local-logins.txt next to the database (git-ignored), and is shown in the terminal.
const LOGINS_FILE = path.join(path.dirname(DB_FILE), 'local-logins.txt');
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomPassword = () => Array.from(crypto.randomBytes(12), (b) => ALPHABET[b % ALPHABET.length]).join('');
function saveLogins(title, rows) {
  const lines = rows.map((r) => `  ${r.email}  password: ${r.password}`);
  fs.appendFileSync(LOGINS_FILE, [`${title} (${new Date().toLocaleString('en-GB')})`, ...lines, '', ''].join('\n'));
  console.log([`${title}:`, ...lines, `(saved in ${LOGINS_FILE})`].join('\n'));
}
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
// Riddles are questions, not puzzles: the type always follows the answer style
db.exec(`UPDATE questions SET type = CASE WHEN kind IN ('choice','text') THEN 'question' ELSE 'puzzle' END`);

// Seed starter data the first time only
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0 && process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
  // The live site's organiser login must come from the host's settings
  console.error("First run online: set ADMIN_EMAIL and ADMIN_PASSWORD in the host's environment variables, then start again.");
  process.exit(1);
}
if (userCount === 0) {
  const hb = db
    .prepare('INSERT INTO homebases (name, latitude, longitude, description) VALUES (?,?,?,?)')
    .run('Test Homebase', 51.5074, -0.1278, 'Sample homebase - replace with real data');
  const team = db
    .prepare('INSERT INTO teams (name, homebase_id, finish_id) VALUES (?,?,?)')
    .run('Team Alpha', hb.lastInsertRowid, hb.lastInsertRowid);

  const insertUser = db.prepare(
    'INSERT INTO users (username, email, password_hash, role, team_id) VALUES (?,?,?,?,?)'
  );
  // Admin login: ADMIN_EMAIL / ADMIN_PASSWORD from the environment (required online).
  // On a laptop without them, a random password is made. The demo player is only made on a laptop.
  const made = [];
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || randomPassword();
  if (!process.env.ADMIN_PASSWORD) made.push({ email: adminEmail, password: adminPassword });
  insertUser.run('admin', adminEmail, bcrypt.hashSync(adminPassword, 10), 'admin', null);
  if (process.env.NODE_ENV !== 'production') {
    const playerPassword = process.env.DEMO_PLAYER_PASSWORD || randomPassword();
    if (!process.env.DEMO_PLAYER_PASSWORD) made.push({ email: 'user@example.com', password: playerPassword });
    insertUser.run('testuser', 'user@example.com', bcrypt.hashSync(playerPassword, 10), 'user', team.lastInsertRowid);
  }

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

  console.log(`Database seeded. Admin login: ${adminEmail}`);
  if (made.length) saveLogins('New logins for this database', made);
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
if (retiredFixed.length) saveLogins('Old public demo passwords replaced', retiredFixed);

module.exports = db;
