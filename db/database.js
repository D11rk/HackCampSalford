const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'dipping.db'));
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Seed starter data the first time only
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0) {
  const hb = db
      .prepare('INSERT INTO homebases (name, latitude, longitude, description) VALUES (?,?,?,?)')
      .run('Test Homebase', 51.5074, -0.1278, 'Sample homebase - replace with real data');
  const team = db
      .prepare('INSERT INTO teams (name, homebase_id) VALUES (?,?)')
      .run('Team Alpha', hb.lastInsertRowid);

  const insertUser = db.prepare(
      'INSERT INTO users (username, email, password_hash, role, team_id) VALUES (?,?,?,?,?)'
  );
  insertUser.run('admin', 'admin@example.com', bcrypt.hashSync('Admin123!', 10), 'admin', null);
  insertUser.run('testuser', 'user@example.com', bcrypt.hashSync('User123!', 10), 'user', team.lastInsertRowid);

  console.log('Database seeded: admin / Admin123!  and  testuser / User123!');
}

module.exports = db;