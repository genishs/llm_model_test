'use strict';
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR, DB_PATH } = require('./config');

function initDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(require('node:path').join(DATA_DIR, 'uploads'), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      nickname TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT '평온',
      mood_text TEXT NOT NULL DEFAULT '',
      profile_text TEXT NOT NULL DEFAULT '안녕하세요!',
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      total INTEGER NOT NULL DEFAULT 0,
      today INTEGER NOT NULL DEFAULT 0,
      today_date TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guestbook (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      author_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS visits (
      owner_id INTEGER NOT NULL REFERENCES users(id),
      visitor_id INTEGER NOT NULL REFERENCES users(id),
      visit_date TEXT NOT NULL,
      PRIMARY KEY (owner_id, visitor_id, visit_date)
    );
    CREATE INDEX IF NOT EXISTS idx_guestbook_owner ON guestbook(owner_id, id DESC);
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      diary_date TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS board (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS photo_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL REFERENCES photos(id),
      author_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_diary_owner ON diary(owner_id, diary_date DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_photos_owner ON photos(owner_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_board_owner ON board(owner_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_photo_comments_photo ON photo_comments(photo_id, id ASC);
    CREATE TABLE IF NOT EXISTS ilchon (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a INTEGER NOT NULL REFERENCES users(id),
      user_b INTEGER NOT NULL REFERENCES users(id),
      name_a_for_b TEXT NOT NULL,
      name_b_for_a TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_a, user_b)
    );
    CREATE TABLE IF NOT EXISTS ilchon_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_id INTEGER NOT NULL REFERENCES users(id),
      to_id INTEGER NOT NULL REFERENCES users(id),
      message TEXT NOT NULL DEFAULT '',
      name_for_to_by_from TEXT NOT NULL,
      name_for_from_by_to TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(from_id, to_id)
    );
    CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS minirooms (
      owner_id INTEGER PRIMARY KEY REFERENCES users(id),
      wall TEXT NOT NULL, floor TEXT NOT NULL, message TEXT NOT NULL DEFAULT '',
      items TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS room_visits (
      owner_id INTEGER NOT NULL REFERENCES users(id),
      visitor_id INTEGER NOT NULL REFERENCES users(id),
      visit_date TEXT NOT NULL,
      seen_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (owner_id, visitor_id, visit_date)
    );
  `);
  const cols = db.prepare("PRAGMA table_info(diary)").all().map((c) => c.name);
  if (!cols.includes('visibility')) {
    db.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'");
  }
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count === 0) require('./seed').seed(db);
  seedIlchon(db);
  seedMinerooms(db);
  return db;
}
function seedIlchon(db) {
  if (db.prepare("SELECT 1 FROM app_meta WHERE key = 'ilchon_seeded'").get()) return;
  const get = (u) => db.prepare('SELECT id FROM users WHERE username = ?').get(u);
  const minjun = get('minjun'); const soyeon = get('soyeon'); const jiho = get('jiho');
  if (!minjun || !soyeon || !jiho) return;
  const a = Math.min(minjun.id, soyeon.id); const b = Math.max(minjun.id, soyeon.id);
  const minjunCallsSoyeon = '단짝'; const soyeonCallsMinjun = '듬직이';
  const nameA = a === minjun.id ? minjunCallsSoyeon : soyeonCallsMinjun;
  const nameB = a === minjun.id ? soyeonCallsMinjun : minjunCallsSoyeon;
  db.prepare('INSERT OR IGNORE INTO ilchon (user_a, user_b, name_a_for_b, name_b_for_a, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(a, b, nameA, nameB, new Date().toISOString());
  db.prepare('INSERT OR IGNORE INTO ilchon_requests (from_id, to_id, message, name_for_to_by_from, name_for_from_by_to, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(jiho.id, minjun.id, '일촌 해요!', '형님', '막내', new Date().toISOString());
  db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('ilchon_seeded', '1')").run();
}
function seedMinerooms(db) {
  const { seedRoom } = require('./miniroom');
  const users = db.prepare('SELECT id, username FROM users').all();
  const ins = db.prepare('INSERT OR IGNORE INTO minirooms (owner_id, wall, floor, message, items, version) VALUES (?, ?, ?, ?, ?, ?)');
  for (const u of users) {
    if (db.prepare('SELECT 1 FROM minirooms WHERE owner_id = ?').get(u.id)) continue;
    const r = seedRoom(u.username);
    ins.run(u.id, r.wall, r.floor, r.message, JSON.stringify(r.items), r.version);
  }
}
module.exports = { initDb };
