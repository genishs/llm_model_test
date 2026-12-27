'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY,
  nickname     TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt         TEXT NOT NULL,
  profile_text TEXT NOT NULL DEFAULT '안녕하세요!',
  mood         TEXT NOT NULL DEFAULT '평온',
  mood_text    TEXT NOT NULL DEFAULT '',
  total_visits INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token   TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guestbook (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  author_id  TEXT NOT NULL,
  author_nickname TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gb_hompy ON guestbook(hompy_id, id);

CREATE TABLE IF NOT EXISTS visits (
  hompy_id   TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  PRIMARY KEY (hompy_id, visitor_id, visit_date)
);

CREATE TABLE IF NOT EXISTS counters (
  name   TEXT PRIMARY KEY,
  value  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS diary (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  ddate      TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diary_hompy ON diary(hompy_id, id);

CREATE TABLE IF NOT EXISTS photo (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  title      TEXT NOT NULL,
  mime       TEXT NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  bytes      BLOB NOT NULL,
  saved_as   TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photo_hompy ON photo(hompy_id, id);

CREATE TABLE IF NOT EXISTS board (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  hompy_id   TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_hompy ON board(hompy_id, id);

CREATE TABLE IF NOT EXISTS ilchon (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id    TEXT NOT NULL,
  to_id      TEXT NOT NULL,
  from_name  TEXT NOT NULL,
  to_name    TEXT NOT NULL,
  message    TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(from_id, to_id)
);
CREATE INDEX IF NOT EXISTS idx_ilchon_on_id ON ilchon(to_id, status);
CREATE INDEX IF NOT EXISTS idx_ilchon_from_id ON ilchon(from_id, status);

CREATE TABLE IF NOT EXISTS login_locks (
  kind       TEXT NOT NULL,
  key        TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  reset_at   TEXT NOT NULL,
  PRIMARY KEY (kind, key)
);
`;

const SEED_USERS = [
  { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루' },
  { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져' },
  { id: 'jiho',   nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더' },
];

const SEED_TOTAL = { minjun: 100, soyeon: 50, jiho: 30 };

function openDB(dataDir) {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'minijworld.db');
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  migrateDiaryVisibility(db);
  seedIfNeeded(db);
  seedIlchon(db);
  return db;
}

// v2 DB: 기존 다이어리 글에 visibility 컬럼 추가 (기본 전체)
function migrateDiaryVisibility(db) {
  const cols = db.prepare("PRAGMA table_info('diary')").all();
  const hasVis = cols.some(c => c.name === 'visibility');
  if (!hasVis) {
    db.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'");
  }
}

function seedIfNeeded(db) {
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (row.c > 0) return;

  for (const u of SEED_USERS) {
    const { hash, salt } = hashPassword('pass1234!');
    db.prepare(
      'INSERT INTO users (id, nickname, password_hash, salt, profile_text, mood, mood_text, total_visits, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
    ).run(
      u.id, u.nickname, hash, salt, '안녕하세요!', u.mood, u.mood_text,
      SEED_TOTAL[u.id], '2026.01.01 00:00'
    );
  }

  const now = '2026.01.01 00:00';
  db.prepare(
    'INSERT INTO guestbook (hompy_id, author_id, author_nickname, body, created_at) VALUES (?,?,?,?,?)'
  ).run('minjun', 'soyeon', '소연', '민준아 생일 축하해!', now);
  db.prepare(
    'INSERT INTO guestbook (hompy_id, author_id, author_nickname, body, created_at) VALUES (?,?,?,?,?)'
  ).run('minjun', 'soyeon', '소연', '오늘 같이 점심 먹자', now);

  // 일촌 시드: minjun <-> soyeon (서로 수락된 관계)
  const ilchonNow = now;
  db.prepare(
    'INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run('minjun', 'soyeon', '단짝', '듬직이', '영원的朋友', 'accepted', ilchonNow, ilchonNow);
  db.prepare(
    'INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run('soyeon', 'minjun', '듬직이', '단짝', '영원的朋友', 'accepted', ilchonNow, ilchonNow);

  // jiho -> minjun 대기 신청
  db.prepare(
    'INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run('jiho', 'minjun', '형님', '막내', '일촌 해요!', 'pending', ilchonNow, ilchonNow);
}

// 일촌 시드는 기존 DB에도 항상 반영 (v1/v2 DB는 ilchon 테이블이 비어있을 수 있음)
function seedIlchon(db) {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM ilchon').get();
  if (existing.c > 0) return;

  const now = '2026.01.01 00:00';
  db.prepare(
    'INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run('minjun', 'soyeon', '단짝', '듬직이', '영원的朋友', 'accepted', now, now);
  db.prepare(
    'INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run('soyeon', 'minjun', '듬직이', '단짝', '영원的朋友', 'accepted', now, now);
  db.prepare(
    'INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run('jiho', 'minjun', '형님', '막내', '일촌 해요!', 'pending', now, now);
}

module.exports = { openDB, SCHEMA };
