CREATE TABLE IF NOT EXISTS homebases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  homebase_id INTEGER,
  finish_id INTEGER,
  finished_at TEXT,
  FOREIGN KEY (homebase_id) REFERENCES homebases(id) ON DELETE SET NULL,
  FOREIGN KEY (finish_id) REFERENCES homebases(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','user')) DEFAULT 'user',
  team_id INTEGER,
  must_change_password INTEGER NOT NULL DEFAULT 0, -- 1 = admin gave a temporary password
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS dip_locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  radius_m INTEGER NOT NULL DEFAULT 15,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- Which teams a location is for. No rows for a location = every team can dip it.
CREATE TABLE IF NOT EXISTS location_teams (
  dip_location_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  PRIMARY KEY (dip_location_id, team_id),
  FOREIGN KEY (dip_location_id) REFERENCES dip_locations(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

-- The question bank. A question is used at one location (dip_location_id), or is
-- NULL = waiting in the bank to be picked when making or editing a location.
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dip_location_id INTEGER,
  type TEXT NOT NULL CHECK (type IN ('question','puzzle')) DEFAULT 'question',
  -- Puzzle type: choice (multiple choice), text (type the answer), scramble (unscramble a word),
  -- order (put items in the right order), code (set a number lock)
  kind TEXT,
  question_text TEXT NOT NULL,
  correct_answer TEXT NOT NULL, -- the answer for text / scramble / code puzzles
  points INTEGER NOT NULL DEFAULT 10,
  FOREIGN KEY (dip_location_id) REFERENCES dip_locations(id) ON DELETE SET NULL -- deleting a location puts its question back in the bank
);

-- choice puzzles: the options (is_correct marks the right one)
-- order puzzles: the items, saved in the correct order (lowest id first)
-- A location with no puzzle at all is a plain "dip" (just press Dip).
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL,
  answer_text TEXT NOT NULL,
  is_correct INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  dip_location_id INTEGER NOT NULL,
  user_id INTEGER,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_lat REAL,
  submitted_lng REAL,
  answer_given TEXT,
  members_present INTEGER NOT NULL DEFAULT 1,
  answered_correctly INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (dip_location_id) REFERENCES dip_locations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (team_id, dip_location_id)
);

-- A player saying "I'm here" at a location (GPS verified). Used to prove the
-- player was there, and to count how many team members were present at a dip.
CREATE TABLE IF NOT EXISTS checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  dip_location_id INTEGER NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (dip_location_id) REFERENCES dip_locations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  format TEXT NOT NULL,
  rows INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Simple key/value store (challenge timer start/end)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- Latest GPS position of each player, sent from their phone while the challenge
-- timer is running. One row per user (overwritten), cleared when the challenge stops.
CREATE TABLE IF NOT EXISTS live_locations (
  user_id INTEGER PRIMARY KEY,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_m INTEGER,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ---------- Past matches ----------
-- When a challenge ends, its results are copied here (a snapshot that won't change
-- even if teams or locations are edited later) and the live dips are cleared, so
-- every team's progress starts at 0 for the next match.
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT,
  ended_at TEXT NOT NULL,
  total_locations INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS match_teams (
  match_id INTEGER NOT NULL,
  team_id INTEGER,
  team_name TEXT NOT NULL,
  homebase TEXT,
  finish TEXT,
  members INTEGER NOT NULL DEFAULT 0,
  finished_at TEXT,
  total_locations INTEGER, -- how many locations this team had to dip
  FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS match_dips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  team_id INTEGER,
  team_name TEXT NOT NULL,
  location_name TEXT NOT NULL,
  username TEXT,
  completed_at TEXT NOT NULL,
  question_text TEXT,
  answer_given TEXT,
  correct_answer TEXT,
  answered_correctly INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  members_present INTEGER NOT NULL DEFAULT 1,
  submitted_lat REAL,
  submitted_lng REAL,
  FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
);

-- Login sessions (lib/session-store.js), so people stay logged in across restarts
CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  sess TEXT NOT NULL,
  expires INTEGER NOT NULL
);
