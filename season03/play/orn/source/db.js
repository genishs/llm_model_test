'use strict';

const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  nickname   TEXT NOT NULL,
  password   TEXT NOT NULL,
  salt       TEXT NOT NULL,
  title      TEXT NOT NULL,
  mood       TEXT NOT NULL,
  mood_text  TEXT NOT NULL,
  profile    TEXT NOT NULL,
  today      INTEGER NOT NULL DEFAULT 0,
  total      INTEGER NOT NULL DEFAULT 0,
  joined     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token    TEXT PRIMARY KEY,
  id       TEXT NOT NULL,
  created  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id         TEXT PRIMARY KEY,
  failed     INTEGER NOT NULL DEFAULT 0,
  locked_at  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS guestbooks (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  owner    TEXT NOT NULL,
  author   TEXT NOT NULL,
  body     TEXT NOT NULL,
  created  INTEGER NOT NULL,
  FOREIGN KEY (owner) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_gb_owner ON guestbooks(owner);

CREATE TABLE IF NOT EXISTS visits (
  owner  TEXT NOT NULL,
  visitor TEXT NOT NULL,
  day    INTEGER NOT NULL,
  PRIMARY KEY (owner, visitor, day)
);

CREATE INDEX IF NOT EXISTS idx_visits ON visits(owner, day);

CREATE TABLE IF NOT EXISTS diaries (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  owner    TEXT NOT NULL,
  ddate    TEXT NOT NULL,
  title    TEXT NOT NULL,
  body     TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT '전체',
  created  INTEGER NOT NULL,
  FOREIGN KEY (owner) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_diary_owner ON diaries(owner);

CREATE TABLE IF NOT EXISTS friends (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id  TEXT NOT NULL,
  to_id    TEXT NOT NULL,
  from_name TEXT NOT NULL,
  to_name  TEXT NOT NULL,
  message  TEXT NOT NULL,
  status   TEXT NOT NULL DEFAULT '대기',
  created  INTEGER NOT NULL,
  updated  INTEGER NOT NULL,
  FOREIGN KEY (from_id) REFERENCES users(id),
  FOREIGN KEY (to_id) REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friends_pair ON friends(from_id, to_id);
CREATE INDEX IF NOT EXISTS idx_friends_to ON friends(to_id, status);

CREATE TABLE IF NOT EXISTS photos (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  owner   TEXT NOT NULL,
  title   TEXT NOT NULL,
  stored  TEXT NOT NULL,
  mime    TEXT NOT NULL,
  bytes   INTEGER NOT NULL,
  posted  INTEGER NOT NULL,
  FOREIGN KEY (owner) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_photo_owner ON photos(owner);

CREATE TABLE IF NOT EXISTS board (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  owner   TEXT NOT NULL,
  title   TEXT NOT NULL,
  body    TEXT NOT NULL,
  created INTEGER NOT NULL,
  FOREIGN KEY (owner) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_board_owner ON board(owner);

CREATE TABLE IF NOT EXISTS comments (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  photo    INTEGER NOT NULL,
  author   TEXT NOT NULL,
  body     TEXT NOT NULL,
  created  INTEGER NOT NULL,
  FOREIGN KEY (photo) REFERENCES photos(id) ON DELETE CASCADE,
  FOREIGN KEY (author) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_comment_photo ON comments(photo);
`;

const SEED = [
  { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total: 100 },
  { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total: 50 },
  { id: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total: 30 },
];

const SEED_GUESTBOOKS = [
  { owner: 'minjun', author: 'soyeon', body: '민준아 생일 축하해!' },
  { owner: 'minjun', author: 'soyeon', body: '오늘 같이 점심 먹자' },
];

const SEED_FRIENDS = [
  // minjun ↔ soyeon (mutual)
  { from_id: 'minjun', to_id: 'soyeon', from_name: '단짝', to_name: '듬직이', message: '일촌 해요!', status: '수락', created: 0, updated: 0 },
  { from_id: 'soyeon', to_id: 'minjun', from_name: '듬직이', to_name: '단짝', message: '일촌 해요!', status: '수락', created: 0, updated: 0 },
  // pending jiho → minjun
  { from_id: 'jiho', to_id: 'minjun', from_name: '형님', to_name: '막내', message: '일촌 해요!', status: '대기', created: 0, updated: 0 },
];

function open(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  // Enable ON DELETE CASCADE so removing a photo also removes its comments.
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}

function needsSeed(db) {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM users').get();
  return total === 0;
}

function seed(db) {
  if (!needsSeed(db)) return;
  const now = Date.now();
  const insUser = db.prepare(
    'INSERT INTO users (id, nickname, password, salt, title, mood, mood_text, profile, total, today, joined) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
  );
  const gb = db.prepare(
    'INSERT INTO guestbooks (owner, author, body, created) VALUES (?,?,?,?)'
  );
  const insFriend = db.prepare(
    'INSERT INTO friends (from_id, to_id, from_name, to_name, message, status, created, updated) VALUES (?,?,?,?,?,?,?,?)'
  );
  const tx = () => {
    for (const s of SEED) {
      const { password, salt } = require('./crypto').hashPassword('pass1234!');
      insUser.run(s.id, s.nickname, password, salt, `${s.nickname}님의 미니홈피`, s.mood, s.mood_text, '안녕하세요!', s.total, 0, now);
    }
    for (const g of SEED_GUESTBOOKS) {
      gb.run(g.owner, g.author, g.body, now);
    }
    for (const f of SEED_FRIENDS) {
      insFriend.run(f.from_id, f.to_id, f.from_name, f.to_name, f.message, f.status, now, now);
    }
  };
  tx();
}

// ---- friends helpers -------------------------------------------------------

const MOODS = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];

function isFriend(db, a, b) {
  // mutual ( 쌍방) relationship, approved only
  const row = db.prepare(
    'SELECT 1 FROM friends WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) AND status=\'수락\''
  ).get(a, b, b, a);
  return !!row;
}

function friendsOf(db, userId) {
  // list of { id, nickname, from_name, to_name } for the given user
  // from_name = how the OWNER (userId) calls the friend; to_name = how friend calls userId
  return db.prepare(
    `SELECT u.id, u.nickname,
            (SELECT to_name FROM friends f WHERE f.from_id=? AND f.to_id=u.id) AS from_name,
            (SELECT from_name FROM friends f WHERE f.from_id=u.id AND f.to_id=?) AS to_name
     FROM users u
     WHERE (EXISTS (SELECT 1 FROM friends f WHERE f.from_id=? AND f.to_id=u.id AND status='수락'))
        OR (EXISTS (SELECT 1 FROM friends f WHERE f.from_id=u.id AND f.to_id=? AND status='수락'))`
  ).all(userId, userId, userId, userId);
}

module.exports = { open, seed, needsSeed, MOODS, isFriend, friendsOf };
