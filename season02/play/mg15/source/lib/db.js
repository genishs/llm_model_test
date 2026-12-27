const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { makeCredentials } = require('./auth');
const { todayKST } = require('./util');

function dataDir() { return path.resolve(process.env.DATA_DIR || './data'); }
function uploadsDir() { return path.join(dataDir(), 'uploads'); }
function openDb() {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(uploadsDir(), { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'hompy.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      nickname TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT '평온',
      mood_text TEXT NOT NULL DEFAULT '',
      profile_text TEXT NOT NULL DEFAULT '안녕하세요!',
      title TEXT NOT NULL,
      today_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL DEFAULT 0,
      today_date TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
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
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      entry_date TEXT NOT NULL,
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
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ilchon_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES users(id),
      recipient_id INTEGER NOT NULL REFERENCES users(id),
      message TEXT NOT NULL DEFAULT '',
      name_for_recipient TEXT NOT NULL,
      name_for_requester TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(requester_id, recipient_id)
    );
    CREATE TABLE IF NOT EXISTS friendships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a INTEGER NOT NULL REFERENCES users(id),
      user_b INTEGER NOT NULL REFERENCES users(id),
      name_a_calls_b TEXT NOT NULL,
      name_b_calls_a TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_a, user_b)
    );
    CREATE TABLE IF NOT EXISTS login_failures (
      username TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0, locked_until TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS login_ip (
      ip TEXT PRIMARY KEY, window_start TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0
    );
  `);
  const diaryCols = db.prepare('PRAGMA table_info(diary)').all().map((c) => c.name);
  if (!diaryCols.includes('visibility')) db.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'");
  seed(db);
  seedIlchon(db);
  return db;
}

function seed(db) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return;
  const now = new Date().toISOString();
  const data = [
    ['minjun', '민준', '행복', '오늘도 좋은 하루', 100],
    ['soyeon', '소연', '설렘', '주말이 기다려져', 50],
    ['jiho', '지호', '졸림', '커피 한 잔 더', 30],
  ];
  const ids = {};
  for (const [username, nickname, mood, moodText, total] of data) {
    const { salt, hash } = makeCredentials('pass1234!');
    const r = db.prepare('INSERT INTO users (username, nickname, password_hash, salt, mood, mood_text, profile_text, title, today_count, total_count, today_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(username, nickname, hash, salt, mood, moodText, '안녕하세요!', `${nickname}님의 미니홈피`, 0, total, todayKST(), now);
    ids[username] = Number(r.lastInsertRowid);
  }
  const ins = db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)');
  ins.run(ids.minjun, ids.soyeon, '민준아 생일 축하해!', new Date(Date.now() - 86400000 * 2).toISOString());
  ins.run(ids.minjun, ids.soyeon, '오늘 같이 점심 먹자', new Date(Date.now() - 86400000).toISOString());
}
function seedIlchon(db) {
  if (db.prepare("SELECT 1 FROM meta WHERE key = 'ilchon_seeded'").get()) return;
  db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('ilchon_seeded', '1')").run();
  const byName = (n) => db.prepare('SELECT id FROM users WHERE username = ?').get(n);
  const minjun = byName('minjun'), soyeon = byName('soyeon'), jiho = byName('jiho');
  if (!minjun || !soyeon || !jiho) return;
  const now = new Date().toISOString();
  const [a, b] = minjun.id < soyeon.id ? [minjun.id, soyeon.id] : [soyeon.id, minjun.id];
  if (!db.prepare('SELECT 1 FROM friendships WHERE user_a = ? AND user_b = ?').get(a, b)) {
    db.prepare('INSERT OR IGNORE INTO friendships (user_a, user_b, name_a_calls_b, name_b_calls_a, created_at) VALUES (?, ?, ?, ?, ?)').run(a, b, a === minjun.id ? '단짝' : '듬직이', a === minjun.id ? '듬직이' : '단짝', now);
  }
  const hasFriend = db.prepare('SELECT 1 FROM friendships WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(jiho.id, minjun.id, minjun.id, jiho.id);
  const hasPending = db.prepare('SELECT 1 FROM ilchon_requests WHERE (requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?)').get(jiho.id, minjun.id, minjun.id, jiho.id);
  if (!hasFriend && !hasPending) {
    db.prepare('INSERT OR IGNORE INTO ilchon_requests (requester_id, recipient_id, message, name_for_recipient, name_for_requester, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(jiho.id, minjun.id, '일촌 해요!', '형님', '막내', now);
  }
}
module.exports = { openDb, dataDir, uploadsDir };
