'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./security');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  nickname TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  mood TEXT NOT NULL DEFAULT '평온',
  mood_text TEXT NOT NULL DEFAULT '',
  profile_text TEXT NOT NULL DEFAULT '',
  total_visits INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guestbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  author_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guestbook_owner ON guestbook(owner_id, created_at);

CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  visitor_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  UNIQUE(owner_id, visitor_id, day)
);
CREATE INDEX IF NOT EXISTS idx_visits_owner_day ON visits(owner_id, day);

CREATE TABLE IF NOT EXISTS diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diary_owner ON diary(owner_id, day, id);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  file TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photos_owner ON photos(owner_id, id);

CREATE TABLE IF NOT EXISTS board (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_owner ON board(owner_id, id);

CREATE TABLE IF NOT EXISTS photo_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  photo_id INTEGER NOT NULL,
  author_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photo_comments_photo ON photo_comments(photo_id, id);

CREATE TABLE IF NOT EXISTS ilchon (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT '대기',
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  UNIQUE(from_id, to_id)
);
CREATE INDEX IF NOT EXISTS idx_ilchon_from ON ilchon(from_id, status);
CREATE INDEX IF NOT EXISTS idx_ilchon_to ON ilchon(to_id, status);
`;

// v3 마이그레이션 — 이전 버전 DB 에 다이어리 공개 범위 컬럼을 더한다.
// 기존 글은 DEFAULT '전체' 가 자동으로 채운다(멱등).
function migrate(db) {
  const cols = db.prepare('PRAGMA table_info(diary)').all();
  if (!cols.some((c) => c.name === 'visibility')) {
    db.exec(`ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'`);
  }
}

const SEED_PASSWORD = 'pass1234!';

const SEED_USERS = [
  { username: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total: 100, created: '2026-03-14T00:00:00.000Z' },
  { username: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total: 50, created: '2026-04-02T00:00:00.000Z' },
  { username: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total: 30, created: '2026-05-20T00:00:00.000Z' },
];

// DB 가 비어 있을 때만 시드를 넣는다(멱등).
function seedIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (Number(row.c) > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (username, password_hash, salt, nickname, title, mood, mood_text, profile_text, total_visits, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const ids = {};
  for (const seed of SEED_USERS) {
    const { salt, hash } = hashPassword(SEED_PASSWORD);
    const title = `${seed.nickname}님의 미니홈피`;
    const r = insertUser.run(
      seed.username, hash, salt, seed.nickname, title,
      seed.mood, seed.mood_text, '안녕하세요!', seed.total, seed.created
    );
    ids[seed.username] = Number(r.lastInsertRowid);
  }

  const insertGb = db.prepare(
    'INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)'
  );
  insertGb.run(ids.minjun, ids.soyeon, '민준아 생일 축하해!', '2026-12-20T09:10:00.000Z');
  insertGb.run(ids.minjun, ids.soyeon, '오늘 같이 점심 먹자', '2026-12-21T23:30:00.000Z');
}

// v3 일촌 시드 — 일촌 자료가 한 번도 만들어지지 않은 DB 에만 넣는다(멱등).
// 이미 일촌 관계가 있으면(수동 포함) 전혀 건드리지 않는다.
function seedIlchon(db) {
  const count = Number(db.prepare('SELECT COUNT(*) AS c FROM ilchon').get().c);
  if (count > 0) return;

  const users = db.prepare(
    `SELECT id, username FROM users WHERE username IN ('minjun', 'soyeon', 'jiho')`
  ).all();
  if (users.length < 3) return;
  const ids = Object.fromEntries(users.map((u) => [u.username, u.id]));

  db.prepare(
    `INSERT INTO ilchon (from_id, to_id, message, from_name, to_name, status, created_at, accepted_at)
     VALUES (?, ?, '', '단짝', '듬직이', '수락', ?, ?)`
  ).run(ids.minjun, ids.soyeon, '2026-06-15T00:00:00.000Z', '2026-06-15T00:00:00.000Z');

  db.prepare(
    `INSERT INTO ilchon (from_id, to_id, message, from_name, to_name, status, created_at, accepted_at)
     VALUES (?, ?, '일촌 해요!', '형님', '막내', '대기', ?, NULL)`
  ).run(ids.jiho, ids.minjun, '2026-12-25T00:00:00.000Z');
}

function openDatabase(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'hompy.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  migrate(db);
  seedIfEmpty(db);
  seedIlchon(db);
  return db;
}

module.exports = { openDatabase };