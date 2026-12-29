import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security.js';
import { seedMiniRooms } from './miniroomCatalog.js';

const schema = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    nickname TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    mood TEXT NOT NULL,
    mood_message TEXT NOT NULL DEFAULT '',
    profile_text TEXT NOT NULL,
    title TEXT NOT NULL,
    total_visits INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS guestbooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS guestbooks_owner_created
    ON guestbooks(owner_id, created_at DESC, id DESC);
  CREATE TABLE IF NOT EXISTS visitors (
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visit_date TEXT NOT NULL,
    first_visited_at TEXT NOT NULL,
    PRIMARY KEY(owner_id, visitor_id, visit_date)
  );
  CREATE INDEX IF NOT EXISTS visitors_owner_date ON visitors(owner_id, visit_date);
  CREATE TABLE IF NOT EXISTS diaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    diary_date TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    visibility TEXT NOT NULL DEFAULT '전체',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS diaries_owner_date
    ON diaries(owner_id, diary_date DESC, created_at DESC, id DESC);
  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    stored_name TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS photos_owner_created
    ON photos(owner_id, created_at DESC, id DESC);
  CREATE TABLE IF NOT EXISTS boards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS boards_owner_created
    ON boards(owner_id, created_at DESC, id DESC);
  CREATE TABLE IF NOT EXISTS photo_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    photo_id INTEGER NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS photo_comments_photo_created
    ON photo_comments(photo_id, created_at ASC, id ASC);
  CREATE TABLE IF NOT EXISTS mini_rooms (
    owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    wall TEXT NOT NULL,
    floor TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    items_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mini_room_visits (
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visit_date TEXT NOT NULL,
    last_visited_at TEXT NOT NULL,
    PRIMARY KEY(owner_id, visitor_id, visit_date)
  );
  CREATE INDEX IF NOT EXISTS mini_room_visits_recent
    ON mini_room_visits(owner_id, visit_date, last_visited_at DESC);
  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ilchon_friends (
    user_low TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_high TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    low_calls_high TEXT NOT NULL,
    high_calls_low TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(user_low, user_high),
    CHECK(user_low < user_high)
  );
  CREATE INDEX IF NOT EXISTS ilchon_friends_high ON ilchon_friends(user_high, user_low);
  CREATE TABLE IF NOT EXISTS ilchon_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pair_key TEXT NOT NULL,
    sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL DEFAULT '',
    sender_name TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    CHECK(sender_id <> recipient_id)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ilchon_requests_pending_pair
    ON ilchon_requests(pair_key) WHERE status = 'pending';
  CREATE INDEX IF NOT EXISTS ilchon_requests_recipient
    ON ilchon_requests(recipient_id, status, created_at DESC);
  CREATE TABLE IF NOT EXISTS login_failures (
    id TEXT PRIMARY KEY,
    failures INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT
  );
  CREATE TABLE IF NOT EXISTS login_ip_attempts (
    ip TEXT PRIMARY KEY,
    window_started_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
  );
`;

export function transaction(db, callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function seedDatabase(db) {
  if (Number(db.prepare('SELECT COUNT(*) AS count FROM users').get().count) !== 0) return;
  const now = new Date();
  const seeds = [
    { id: 'minjun', nickname: '민준', mood: '행복', message: '오늘도 좋은 하루', total: 100 },
    { id: 'soyeon', nickname: '소연', mood: '설렘', message: '주말이 기다려져', total: 50 },
    { id: 'jiho', nickname: '지호', mood: '졸림', message: '커피 한 잔 더', total: 30 },
  ];
  transaction(db, () => {
    if (Number(db.prepare('SELECT COUNT(*) AS count FROM users').get().count) !== 0) return;
    const insertUser = db.prepare(`
      INSERT INTO users
        (id, nickname, password_salt, password_hash, mood, mood_message, profile_text, title, total_visits, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const seed of seeds) {
      const password = hashPassword('pass1234!');
      insertUser.run(
        seed.id,
        seed.nickname,
        password.salt,
        password.hash,
        seed.mood,
        seed.message,
        '안녕하세요!',
        `${seed.nickname}님의 미니홈피`,
        seed.total,
        now.toISOString(),
      );
    }
    const insertEntry = db.prepare(`
      INSERT INTO guestbooks (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)
    `);
    insertEntry.run('minjun', 'soyeon', '민준아 생일 축하해!', new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString());
    insertEntry.run('minjun', 'soyeon', '오늘 같이 점심 먹자', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString());
  });
}

function ensureColumn(db, table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedIlchon(db) {
  if (db.prepare('SELECT 1 FROM app_meta WHERE key = ?').get('ilchon_seed')) return;
  const users = db.prepare('SELECT id FROM users WHERE id IN (?, ?, ?)').all('minjun', 'soyeon', 'jiho');
  if (users.length !== 3) return;
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM app_meta WHERE key = ?').get('ilchon_seed')) return;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT OR IGNORE INTO ilchon_friends
        (user_low, user_high, low_calls_high, high_calls_low, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('minjun', 'soyeon', '단짝', '듬직이', now);
    const existingRelation = db.prepare(`
      SELECT 1 FROM ilchon_friends WHERE user_low = ? AND user_high = ?
      UNION ALL
      SELECT 1 FROM ilchon_requests WHERE pair_key = ?
      LIMIT 1
    `).get('jiho', 'minjun', 'jiho|minjun');
    if (!existingRelation) {
      db.prepare(`
        INSERT OR IGNORE INTO ilchon_requests
          (pair_key, sender_id, recipient_id, message, sender_name, recipient_name, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run('jiho|minjun', 'jiho', 'minjun', '일촌 해요!', '형님', '막내', 'pending', now);
    }
    db.prepare('INSERT OR IGNORE INTO app_meta (key, value) VALUES (?, ?)').run('ilchon_seed', now);
  });
}

export function openDatabase(config) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(schema);
  ensureColumn(db, 'users', 'title', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'diaries', 'visibility', "TEXT NOT NULL DEFAULT '전체'");
  const blankTitles = db.prepare('SELECT id, nickname FROM users WHERE title = ?').all('');
  const updateTitle = db.prepare('UPDATE users SET title = ? WHERE id = ?');
  for (const user of blankTitles) updateTitle.run(`${user.nickname}님의 미니홈피`, user.id);
  seedDatabase(db);
  seedIlchon(db);
  transaction(db, () => seedMiniRooms(db));
  return db;
}
