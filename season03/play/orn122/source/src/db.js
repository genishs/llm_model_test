'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR } = require('./config');
const { makePassword } = require('./hash');
const { nowIso } = require('./util');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'hompy.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// v2 content stores live alongside the DB file.
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
fs.mkdirSync(PHOTOS_DIR, { recursive: true });

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  nickname      TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  profile_title TEXT NOT NULL DEFAULT '',
  mood          TEXT NOT NULL DEFAULT '평온',
  mood_text     TEXT NOT NULL DEFAULT '',
  profile_text  TEXT NOT NULL DEFAULT '안녕하세요!',
  created_at    TEXT NOT NULL,
  total_visitors INTEGER NOT NULL DEFAULT 0,
  signup_seq    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS visitors (
  hompy_id       TEXT NOT NULL,
  visitor_user_id TEXT NOT NULL,
  visit_date     TEXT NOT NULL,
  PRIMARY KEY (hompy_id, visitor_user_id, visit_date),
  FOREIGN KEY (hompy_id) REFERENCES users(id),
  FOREIGN KEY (visitor_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS guestbook (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  writer_id  TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (hompy_id) REFERENCES users(id),
  FOREIGN KEY (writer_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_guestbook_hompy ON guestbook(hompy_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- v2 content: diary, photo, photo comments. Added with IF NOT EXISTS so an
-- existing v1 DB keeps working and its data is preserved.

CREATE TABLE IF NOT EXISTS diary (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  writer_id  TEXT NOT NULL,
  day        TEXT NOT NULL,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (hompy_id) REFERENCES users(id),
  FOREIGN KEY (writer_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_diary_hompy ON diary(hompy_id, day DESC, id DESC);

CREATE TABLE IF NOT EXISTS photo (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  writer_id  TEXT NOT NULL,
  title      TEXT NOT NULL,
  mime       TEXT NOT NULL,
  filename   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (hompy_id) REFERENCES users(id),
  FOREIGN KEY (writer_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_photo_hompy ON photo(hompy_id, id DESC);

CREATE TABLE IF NOT EXISTS photo_comment (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  photo_id   INTEGER NOT NULL,
  hompy_id   TEXT NOT NULL,
  writer_id  TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (photo_id) REFERENCES photo(id) ON DELETE CASCADE,
  FOREIGN KEY (hompy_id) REFERENCES users(id),
  FOREIGN KEY (writer_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_pcomment_photo ON photo_comment(photo_id, id ASC);

CREATE TABLE IF NOT EXISTS board (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  writer_id  TEXT NOT NULL,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (hompy_id) REFERENCES users(id),
  FOREIGN KEY (writer_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_board_hompy ON board(hompy_id, id DESC);

-- v3: friendship (canonical order user_a < user_b) and pending friend requests.
CREATE TABLE IF NOT EXISTS friendship (
  user_a TEXT NOT NULL,
  user_b TEXT NOT NULL,
  name_a TEXT NOT NULL DEFAULT '',
  name_b TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY(user_a, user_b),
  FOREIGN KEY (user_a) REFERENCES users(id),
  FOREIGN KEY (user_b) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS friend_request (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id    TEXT NOT NULL,
  to_id      TEXT NOT NULL,
  message    TEXT NOT NULL DEFAULT '',
  from_name  TEXT NOT NULL DEFAULT '',
  to_name    TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE(from_id, to_id),
  FOREIGN KEY (from_id) REFERENCES users(id),
  FOREIGN KEY (to_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_friendship_user ON friendship(user_a, user_b);
`);

// v3: per-diary visibility. Idempotent so an existing v1/v2 DB gains the column
// without error; pre-existing rows default to 전체.
try {
  db.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'");
} catch (e) {
  if (!/duplicate column/i.test(String((e && e.message) || ''))) throw e;
  console.warn('  diary.visibility already present');
}

// --- Idempotent seeding: only when the users table is empty ---
function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return;

  const seed = [
    { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total: 100 },
    { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total: 50 },
    { id: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total: 30 },
  ];

  const today = nowIso();
  const ins = db.prepare(
    `INSERT INTO users
       (id, nickname, password_hash, password_salt, profile_title, mood, mood_text, profile_text, created_at, total_visitors, signup_seq)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  );
  db.exec('BEGIN');
  try {
    seed.forEach((r, i) => {
      const { salt, hash } = makePassword('pass1234!');
      ins.run(
        r.id, r.nickname, hash, salt,
        `${r.nickname}님의 미니홈피`, r.mood, r.mood_text, '안녕하세요!',
        today, r.total, i + 1
      );
    });
    const g = db.prepare(
      `INSERT INTO guestbook (hompy_id, writer_id, content, created_at) VALUES (?,?,?,?)`
    );
    g.run('minjun', 'soyeon', '민준아 생일 축하해!', today);
    g.run('minjun', 'soyeon', '오늘 같이 점심 먹자', today);

    // v3 friendship: minjun ↔ soyeon (canonical order: minjun < soyeon).
    const fr = db.prepare(
      `INSERT OR IGNORE INTO friendship (user_a, user_b, name_a, name_b, created_at)
       VALUES (?,?,?,?,?)`
    );
    fr.run('minjun', 'soyeon', '단짝', '듬직이', today);

    // v3 pending request: jiho → minjun.
    const req = db.prepare(
      `INSERT OR IGNORE INTO friend_request (from_id, to_id, message, from_name, to_name, created_at)
       VALUES (?,?,?,?,?,?)`
    );
    req.run('jiho', 'minjun', '일촌 해요!', '형님', '막내', Date.now());

    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

seedIfEmpty();

module.exports = { db, PHOTOS_DIR };
