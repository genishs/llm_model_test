'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR, DB_PATH, UPLOADS_DIR } = require('./config');

let db = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  nickname TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '평온',
  mood_note TEXT NOT NULL DEFAULT '',
  profile_text TEXT NOT NULL DEFAULT '안녕하세요!',
  total_visits INTEGER NOT NULL DEFAULT 0,
  today_visits INTEGER NOT NULL DEFAULT 0,
  today_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS guestbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id),
  author_user_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id),
  visitor_key TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  UNIQUE(hompy_user_id, visitor_key, visit_date)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id),
  entry_date TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS board (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_user_id INTEGER NOT NULL REFERENCES users(id),
  filename TEXT NOT NULL,
  ext TEXT NOT NULL,
  title TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ilchon_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id INTEGER NOT NULL REFERENCES users(id),
  to_user_id INTEGER NOT NULL REFERENCES users(id),
  message TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  decided_at TEXT,
  UNIQUE(from_user_id, to_user_id)
);
CREATE TABLE IF NOT EXISTS ilchons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  partner_id INTEGER NOT NULL REFERENCES users(id),
  my_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, partner_id)
);
CREATE INDEX IF NOT EXISTS idx_guestbook_hompy ON guestbook(hompy_user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_visits_hompy_date ON visits(hompy_user_id, visit_date);
CREATE INDEX IF NOT EXISTS idx_diary_hompy ON diary(hompy_user_id, entry_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_board_hompy ON board(hompy_user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_photos_hompy ON photos(hompy_user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_ilchon_req_to ON ilchon_requests(to_user_id, status);
CREATE INDEX IF NOT EXISTS idx_ilchon_partner ON ilchons(partner_id);
`;

const DIARY_VISIBILITIES = new Set(['public', 'friends', 'private']);

function tableExists(table) {
  return Boolean(db.prepare('SELECT name FROM sqlite_master WHERE type = ? AND name = ?').get('table', table));
}

function hasColumn(table, column) {
  if (!tableExists(table)) return false;
  return db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
}

// v1 의 visits 는 (hompy_user_id, visitor_key) 유일 제약(하루 1회 의미)이었고 visit_date 열이 없었다.
// 스키마·인덱스·열 순서로 마이그레이션 단계를 정한다.
function visitsConstraintIsLegacy() {
  for (const row of db.prepare('PRAGMA index_list(visits)').all()) {
    const cols = db.prepare(`PRAGMA index_info(${row.name})`).all().map((c) => c.name);
    if (row.unique === 1 && cols.length === 2 && cols.includes('hompy_user_id') && cols.includes('visitor_key')) return true;
  }
  return false;
}

function rebuildVisitsTable() {
  const legacyDate = hasColumn('visits', 'visit_date');
  db.exec(`CREATE TABLE visits_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hompy_user_id INTEGER NOT NULL REFERENCES users(id),
    visitor_key TEXT NOT NULL,
    visit_date TEXT NOT NULL,
    UNIQUE(hompy_user_id, visitor_key, visit_date)
  );`);
  if (legacyDate) {
    db.exec(`INSERT OR IGNORE INTO visits_new (id, hompy_user_id, visitor_key, visit_date)
      SELECT id, hompy_user_id, visitor_key, COALESCE(NULLIF(visit_date, ''), today_date_of_hompy) FROM (
        SELECT v.id AS id, v.hompy_user_id AS hompy_user_id, v.visitor_key AS visitor_key, v.visit_date AS visit_date,
               (SELECT u.today_date FROM users u WHERE u.id = v.hompy_user_id) AS today_date_of_hompy
        FROM visits v
      )`);
  } else {
    db.exec(`INSERT OR IGNORE INTO visits_new (id, hompy_user_id, visitor_key, visit_date)
      SELECT v.id, v.hompy_user_id, v.visitor_key, COALESCE(NULLIF(u.today_date, ''), '1970-01-01')
      FROM visits v JOIN users u ON u.id = v.hompy_user_id`);
  }
  db.exec('DROP TABLE visits;');
  db.exec('ALTER TABLE visits_new RENAME TO visits;');
}

function addColumnIfMissing(table, column, definition) {
  if (!tableExists(table)) return false;
  if (hasColumn(table, column)) return true;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  return true;
}

function backfillDiaryVisibility() {
  if (!hasColumn('diary', 'visibility')) return;
  db.prepare("UPDATE diary SET visibility = 'public' WHERE visibility IS NULL OR visibility = ''").run();
}

function migrate() {
  if (tableExists('visits') && !hasColumn('visits', 'visit_date')) {
    rebuildVisitsTable();
  } else if (tableExists('visits') && visitsConstraintIsLegacy()) {
    rebuildVisitsTable();
  }
  addColumnIfMissing('diary', 'visibility', "TEXT NOT NULL DEFAULT 'public'");
  backfillDiaryVisibility();
}

function openDb() {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  migrate();
  db.exec(SCHEMA);
  return db;
}

function normalizeVisibility(value) {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (v === 'friends' || v === 'friend' || v === 'ilchon') return 'friends';
  if (v === 'private' || v === 'secret' || v === 'hidden') return 'private';
  if (v === 'public' || v === 'all' || v === '') return 'public';
  return null;
}

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch (e) {}
    throw err;
  }
}

function getDb() {
  return openDb();
}

module.exports = { getDb, openDb, transaction, normalizeVisibility, DIARY_VISIBILITIES };
