'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const auth = require('./auth');
const util = require('./util');

let db = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  password_hash  TEXT NOT NULL,
  password_salt  TEXT NOT NULL,
  nickname       TEXT NOT NULL,
  title          TEXT NOT NULL,
  mood           TEXT NOT NULL,
  mood_text      TEXT NOT NULL,
  profile_text   TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  today_visitors INTEGER NOT NULL DEFAULT 0,
  total_visitors INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS guestbook (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  author_id  TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guestbook_hompy ON guestbook (hompy_id, id);

CREATE TABLE IF NOT EXISTS visits (
  hompy_id   TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  PRIMARY KEY (hompy_id, visitor_id, visit_date)
);

CREATE TABLE IF NOT EXISTS sessions (
  sid      TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS diary (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  post_date  TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diary_hompy ON diary (hompy_id, id);

CREATE TABLE IF NOT EXISTS photos (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id     TEXT NOT NULL,
  title        TEXT NOT NULL,
  filename     TEXT NOT NULL,
  content_type TEXT NOT NULL,
  file_size    INTEGER NOT NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photos_hompy ON photos (hompy_id, id);

CREATE TABLE IF NOT EXISTS board (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_hompy ON board (hompy_id, id);

CREATE TABLE IF NOT EXISTS ilchon (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id    TEXT NOT NULL,
  friend_id   TEXT NOT NULL,
  friend_name TEXT NOT NULL,
  my_name     TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  UNIQUE(hompy_id, friend_id)
);

CREATE TABLE IF NOT EXISTS ilchon_request (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id    TEXT NOT NULL,
  to_id      TEXT NOT NULL,
  message    TEXT NOT NULL DEFAULT '',
  from_name  TEXT NOT NULL,
  to_name    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ilchon_pending_pair
  ON ilchon_request (min(from_id, to_id), max(from_id, to_id));
`;

function initDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  migrate(db);
  seedIfEmpty();
  seedIlchonIfEmpty();
  return db;
}

function getDb() {
  if (!db) throw new Error('database not initialized');
  return db;
}

// Add columns that predate the current schema so existing databases keep working.
function migrate(d) {
  const colNames = d.prepare('PRAGMA table_info(diary)').all().map((r) => r.name);
  if (!colNames.includes('visibility')) {
    d.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'");
  }
}

// Friendship seed is independent of whether users already existed: it runs the
// first time the ilchon tables are empty, and never disturbs existing relations.
function seedIlchonIfEmpty() {
  const users = db.prepare('SELECT id FROM users WHERE id IN (?, ?, ?)').all('minjun', 'soyeon', 'jiho');
  const have = new Set(users.map((u) => u.id));
  const needed = have.has('minjun') && have.has('soyeon') && have.has('jiho');
  if (!needed) return;

  if (db.prepare('SELECT COUNT(*) AS c FROM ilchon').get().c === 0) {
    const ins = db.prepare(
      'INSERT OR IGNORE INTO ilchon (hompy_id, friend_id, friend_name, my_name, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    ins.run('minjun', 'soyeon', '단짝', '듬직이', '2006.04.10');
    ins.run('soyeon', 'minjun', '듬직이', '단짝', '2006.04.10');
  }

  const pending = db
    .prepare('SELECT 1 FROM ilchon_request WHERE from_id = ? AND to_id = ?')
    .get('jiho', 'minjun');
  if (!pending) {
    db.prepare(
      'INSERT INTO ilchon_request (from_id, to_id, message, from_name, to_name, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('jiho', 'minjun', '일촌 해요!', '형님', '막내', '2006.04.12 10:00');
  }
}

function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return;

  const seeded = [
    { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total: 100, created: '2006.03.14' },
    { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total: 50, created: '2006.03.20' },
    { id: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total: 30, created: '2006.04.02' },
  ];

  const insertUser = db.prepare(
    `INSERT INTO users (id, password_hash, password_salt, nickname, title, mood, mood_text, profile_text, created_at, today_visitors, total_visitors)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  );

  for (const s of seeded) {
    const cred = auth.newPassword('pass1234!');
    insertUser.run(
      s.id,
      cred.hash,
      cred.salt,
      s.nickname,
      `${s.nickname}님의 미니홈피`,
      s.mood,
      s.mood_text,
      '안녕하세요!',
      s.created,
      s.total
    );
  }

  // Guestbook: two entries on minjun's hompy, both written by soyeon.
  const insertEntry = db.prepare(
    'INSERT INTO guestbook (hompy_id, author_id, content, created_at) VALUES (?, ?, ?, ?)'
  );
  insertEntry.run('minjun', 'soyeon', '민준아 생일 축하해!', '2006.04.01 13:20');
  insertEntry.run('minjun', 'soyeon', '오늘 같이 점심 먹자', '2006.04.05 12:05');
}

// Register a visit for a logged-in viewer. The owner's own visits are never
// counted; a given visitor only increments a hompy's counters once per day.
// Returns the hompy's { today, total } counters AFTER this visit is applied.
function recordVisit(hompyId, viewerId) {
  if (hompyId === viewerId) {
    const u = db.prepare('SELECT today_visitors, total_visitors FROM users WHERE id = ?').get(hompyId);
    return { today: u.today_visitors, total: u.total_visitors };
  }
  const key = util.todayKoreaDateKey();
  const already = db
    .prepare('SELECT 1 FROM visits WHERE hompy_id = ? AND visitor_id = ? AND visit_date = ?')
    .get(hompyId, viewerId, key);
  if (!already) {
    db.prepare('INSERT OR IGNORE INTO visits (hompy_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(
      hompyId,
      viewerId,
      key
    );
    db.prepare('UPDATE users SET today_visitors = today_visitors + 1 WHERE id = ?').run(hompyId);
    db.prepare('UPDATE users SET total_visitors = total_visitors + 1 WHERE id = ?').run(hompyId);
  }
  const u = db.prepare('SELECT today_visitors, total_visitors FROM users WHERE id = ?').get(hompyId);
  return { today: u.today_visitors, total: u.total_visitors };
}

// --- session helpers -------------------------------------------------------

function getSessionUser(sid) {
  if (!sid) return null;
  const row = db.prepare('SELECT user_id FROM sessions WHERE sid = ?').get(sid);
  if (!row) return null;
  return db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(row.user_id);
}

function createSession(userId) {
  const sid = auth.newSessionId();
  db.prepare('INSERT OR REPLACE INTO sessions (sid, user_id) VALUES (?, ?)').run(sid, userId);
  return sid;
}

function destroySession(sid) {
  if (!sid) return;
  db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
}

module.exports = {
  initDb,
  getDb,
  recordVisit,
  getSessionUser,
  createSession,
  destroySession,
};
