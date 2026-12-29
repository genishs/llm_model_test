'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { hashPassword } = require('./auth');

let db = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '평온',
  mood_note TEXT NOT NULL DEFAULT '',
  profile_text TEXT NOT NULL DEFAULT '안녕하세요!',
  total_visits INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS guestbook_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visitor_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visit_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(hompy_user_id, visitor_user_id, visit_date)
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guestbook_hompy ON guestbook_entries(hompy_user_id, id);
CREATE INDEX IF NOT EXISTS idx_visits_hompy_date ON visits(hompy_user_id, visit_date);
CREATE TABLE IF NOT EXISTS diary_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS board_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photo_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  photo_id INTEGER NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ilchon_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(from_user_id, to_user_id)
);
CREATE TABLE IF NOT EXISTS ilchon_relations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  a_calls_b TEXT NOT NULL,
  b_calls_a TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_a_id, user_b_id)
);
CREATE INDEX IF NOT EXISTS idx_diary_hompy ON diary_entries(hompy_user_id, entry_date, id);
CREATE INDEX IF NOT EXISTS idx_board_hompy ON board_posts(hompy_user_id, id);
CREATE INDEX IF NOT EXISTS idx_photos_hompy ON photos(hompy_user_id, id);
CREATE INDEX IF NOT EXISTS idx_photo_comments_photo ON photo_comments(photo_id, id);
CREATE INDEX IF NOT EXISTS idx_ilchon_requests_to ON ilchon_requests(to_user_id, id);
CREATE INDEX IF NOT EXISTS idx_ilchon_requests_from ON ilchon_requests(from_user_id, id);
CREATE INDEX IF NOT EXISTS idx_ilchon_relations_a ON ilchon_relations(user_a_id);
CREATE INDEX IF NOT EXISTS idx_ilchon_relations_b ON ilchon_relations(user_b_id);
CREATE TABLE IF NOT EXISTS seed_marks (
  key TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);
`;

const USER_COLUMNS = [
  ['hompy_title', "TEXT NOT NULL DEFAULT ''"],
  ['visibility_default', "TEXT NOT NULL DEFAULT '전체'"],
];

function columnNames(dbHandle, table) {
  return new Set(dbHandle.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}

function migrate(dbHandle) {
  const cols = columnNames(dbHandle, 'users');
  for (const [name, definition] of USER_COLUMNS) {
    if (!cols.has(name)) dbHandle.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
  }
  dbHandle.exec(
    `UPDATE users SET hompy_title = nickname || '님의 미니홈피' WHERE hompy_title IS NULL OR hompy_title = ''`
  );
  const diaries = columnNames(dbHandle, 'diary_entries');
  if (!diaries.has('visibility')) {
    dbHandle.exec(`ALTER TABLE diary_entries ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'`);
  } else {
    dbHandle.exec(`UPDATE diary_entries SET visibility = '전체' WHERE visibility IS NULL OR visibility = ''`);
  }
}


const SEED_USERS = [
  { username: 'minjun', nickname: '민준', mood: '행복', mood_note: '오늘도 좋은 하루', total: 100 },
  { username: 'soyeon', nickname: '소연', mood: '설렘', mood_note: '주말이 기다려져', total: 50 },
  { username: 'jiho', nickname: '지호', mood: '졸림', mood_note: '커피 한 잔 더', total: 30 },
];

const TABLE_NAMES = [
  'users',
  'guestbook_entries',
  'visits',
  'sessions',
  'diary_entries',
  'board_posts',
  'photos',
  'photo_comments',
  'ilchon_requests',
  'ilchon_relations',
  'seed_marks',
];

function ensureSchema(dbHandle) {
  const existing = new Set(
    dbHandle.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name)
  );
  for (const statement of SCHEMA.split(';')) {
    const sql = statement.trim();
    if (!sql) continue;
    const declared = TABLE_NAMES.find((name) => sql.includes(` ${name} `));
    if (declared && existing.has(declared)) continue;
    dbHandle.exec(`${sql};`);
  }
}

function seed(dbHandle) {
  const now = new Date().toISOString();
  const insertUser = dbHandle.prepare(
    `INSERT INTO users (username, nickname, password_hash, salt, mood, mood_note, profile_text, hompy_title, total_visits, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const ids = {};
  for (const u of SEED_USERS) {
    const { hash, salt } = hashPassword('pass1234!');
    const info = insertUser.run(
      u.username,
      u.nickname,
      hash,
      salt,
      u.mood,
      u.mood_note,
      '안녕하세요!',
      `${u.nickname}님의 미니홈피`,
      u.total,
      now
    );
    ids[u.username] = Number(info.lastInsertRowid);
  }
  const insertEntry = dbHandle.prepare(
    `INSERT INTO guestbook_entries (hompy_user_id, author_user_id, body, created_at) VALUES (?, ?, ?, ?)`
  );
  const bodies = ['민준아 생일 축하해!', '오늘 같이 점심 먹자'];
  for (let i = 0; i < bodies.length; i += 1) {
    const t = new Date(Date.now() - (i + 1) * 3600 * 1000).toISOString();
    insertEntry.run(ids.minjun, ids.soyeon, bodies[i], t);
  }
}

function seedIlchon(dbHandle) {
  const now = new Date().toISOString();
  const usernames = ['minjun', 'soyeon', 'jiho'];
  const ids = {};
  for (const name of usernames) {
    const row = dbHandle.prepare('SELECT id FROM users WHERE username = ?').get(name);
    if (!row) return;
    ids[name] = row.id;
  }
  const hasRelation = dbHandle
    .prepare('SELECT 1 AS x FROM ilchon_relations WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)')
    .get(ids.minjun, ids.soyeon, ids.soyeon, ids.minjun);
  if (!hasRelation) {
    const marked = dbHandle.prepare('SELECT 1 AS x FROM seed_marks WHERE key = ?').get('ilchon_relation_minjun_soyeon');
    if (!marked) {
      dbHandle
        .prepare(
          `INSERT INTO ilchon_relations (user_a_id, user_b_id, a_calls_b, b_calls_a, created_at) VALUES (?, ?, ?, ?, ?)`
        )
        .run(ids.minjun, ids.soyeon, '단짝', '듬직이', now);
    }
  }
  dbHandle
    .prepare('INSERT OR IGNORE INTO seed_marks (key, created_at) VALUES (?, ?)')
    .run('ilchon_relation_minjun_soyeon', now);
  const hasRequest = dbHandle
    .prepare('SELECT 1 AS x FROM ilchon_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)')
    .get(ids.jiho, ids.minjun, ids.minjun, ids.jiho);
  if (!hasRequest) {
    const marked = dbHandle.prepare('SELECT 1 AS x FROM seed_marks WHERE key = ?').get('ilchon_request_jiho_minjun');
    if (!marked) {
      dbHandle
        .prepare(
          `INSERT INTO ilchon_requests (from_user_id, to_user_id, message, from_name, to_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(ids.jiho, ids.minjun, '일촌 해요!', '형님', '막내', now);
    }
  }
  dbHandle
    .prepare('INSERT OR IGNORE INTO seed_marks (key, created_at) VALUES (?, ?)')
    .run('ilchon_request_jiho_minjun', now);
}

function getDb() {
  if (db) return db;
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.photosDir, { recursive: true });
  db = new DatabaseSync(config.dbFile);
  db.exec('PRAGMA foreign_keys = ON;');
  ensureSchema(db);
  migrate(db);
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (row && row.c === 0) {
    seed(db);
  }
  seedIlchon(db);
  return db;
}

function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = { getDb, closeDb };
