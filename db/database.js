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

// Seed starter data the first time only
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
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
  insertUser.run('admin', 'admin@example.com', bcrypt.hashSync('Admin123!', 10), 'admin', null);
  insertUser.run('testuser', 'user@example.com', bcrypt.hashSync('User123!', 10), 'user', team.lastInsertRowid);

  // Sample dip locations so the map isn't empty
  const loc = db.prepare('INSERT INTO dip_locations (name, latitude, longitude, radius_m) VALUES (?,?,?,?)');
  const q = db.prepare(
    "INSERT INTO questions (dip_location_id, type, question_text, correct_answer, points) VALUES (?,?,?,?,?)"
  );
  const a = db.prepare('INSERT INTO answers (question_id, answer_text, is_correct) VALUES (?,?,?)');

  const l1 = loc.run('Sample Location 1', 51.5081, -0.1281, 15).lastInsertRowid;
  const q1 = q.run(l1, 'question', 'Sample question - how many sides does a square have?', '4', 10).lastInsertRowid;
  [['3', 0], ['4', 1], ['5', 0], ['6', 0]].forEach(([t, c]) => a.run(q1, t, c));

  const l2 = loc.run('Sample Location 2', 51.5101, -0.1340, 15).lastInsertRowid;
  const q2 = q.run(l2, 'puzzle', 'Sample puzzle - what has keys but cannot open locks?', 'Piano', 20).lastInsertRowid;
  [['Piano', 1], ['Map', 0], ['Keyboard warrior', 0], ['Castle', 0]].forEach(([t, c]) => a.run(q2, t, c));

  // A plain dip location (no puzzle - players just press Dip)
  loc.run('Sample Location 3', 51.5068, -0.1235, 15);

  console.log('Database seeded: admin@example.com / Admin123!  and  user@example.com / User123!');
}

module.exports = db;
