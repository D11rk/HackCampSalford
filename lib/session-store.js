// Keeps login sessions in the SQLite database instead of memory, so people stay logged in
// when the server restarts or a new version is deployed.
const session = require('express-session');
const db = require('../db/database');

db.exec(`CREATE TABLE IF NOT EXISTS sessions (
  sid     TEXT PRIMARY KEY,
  sess    TEXT NOT NULL,
  expires INTEGER NOT NULL
)`);

const DEFAULT_MS = 1000 * 60 * 60 * 2;
const expiry = (sess) => {
  const e = sess && sess.cookie && sess.cookie.expires;
  return e ? new Date(e).getTime() : Date.now() + DEFAULT_MS;
};

class SqliteStore extends session.Store {
  constructor() {
    super();
    // Clear out expired sessions every 15 minutes
    this.timer = setInterval(() => db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now()), 15 * 60 * 1000);
    this.timer.unref();
  }

  get(sid, cb) {
    try {
      const row = db.prepare('SELECT sess, expires FROM sessions WHERE sid = ?').get(sid);
      if (!row || row.expires < Date.now()) return cb(null, null);
      cb(null, JSON.parse(row.sess));
    } catch (e) {
      cb(e);
    }
  }

  set(sid, sess, cb = () => {}) {
    try {
      db.prepare(
        'INSERT INTO sessions (sid, sess, expires) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires = excluded.expires'
      ).run(sid, JSON.stringify(sess), expiry(sess));
      cb(null);
    } catch (e) {
      cb(e);
    }
  }

  touch(sid, sess, cb = () => {}) {
    try {
      db.prepare('UPDATE sessions SET expires = ? WHERE sid = ?').run(expiry(sess), sid);
      cb(null);
    } catch (e) {
      cb(e);
    }
  }

  destroy(sid, cb = () => {}) {
    try {
      db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      cb(null);
    } catch (e) {
      cb(e);
    }
  }
}

module.exports = SqliteStore;
