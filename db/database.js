const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, 'dipping.db'));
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

// Seed starter data the first time only
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0 && process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
  // Never put the public demo admin password (Admin123!) on a live website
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
  // Online, set ADMIN_EMAIL and ADMIN_PASSWORD in the host's environment so the public
  // demo password (Admin123!) is never used. The demo player is only made on your own laptop.
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase();
  insertUser.run('admin', adminEmail, bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'Admin123!', 10), 'admin', null);
  if (process.env.NODE_ENV !== 'production') {
    insertUser.run('testuser', 'user@example.com', bcrypt.hashSync('User123!', 10), 'user', team.lastInsertRowid);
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
  const q2 = q.run(l2, 'question', 'choice', 'Sample puzzle - what has keys but cannot open locks?', 'Piano', 20).lastInsertRowid;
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

  console.log(process.env.ADMIN_PASSWORD
    ? `Database seeded: admin is ${adminEmail} (password from ADMIN_PASSWORD)`
    : 'Database seeded: admin@example.com / Admin123!  and  user@example.com / User123!');
}

module.exports = db;
