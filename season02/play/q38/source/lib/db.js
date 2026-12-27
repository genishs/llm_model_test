'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

let db = null;

// DB 파일 위치: DATA_DIR (기본 ./data)
function dbPath() {
  const dir = process.env.DATA_DIR || './data';
  return path.join(dir, 'miniworld.db');
}

function init() {
  if (db) return db;
  const dir = process.env.DATA_DIR || './data';
  fs.mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(dbPath());
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  migrate();
  seedIfNeeded();
  seedIlchonIfNeeded();
  return db;
}

function get() {
  if (!db) init();
  return db;
}

function migrate() {
  const d = get();
  d.exec(`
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
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS visits (
      hompy_user_id INTEGER NOT NULL,
      visitor_user_id INTEGER NOT NULL,
      visit_date TEXT NOT NULL,
      PRIMARY KEY (hompy_user_id, visitor_user_id, visit_date),
      FOREIGN KEY (hompy_user_id) REFERENCES users(id),
      FOREIGN KEY (visitor_user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS guestbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_user_id INTEGER NOT NULL,
      author_user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (hompy_user_id) REFERENCES users(id),
      FOREIGN KEY (author_user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS diaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (hompy_user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_user_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (hompy_user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS boards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (hompy_user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_gb_hompy ON guestbooks (hompy_user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_sess_user ON sessions (user_id);
    CREATE INDEX IF NOT EXISTS idx_diary_hompy ON diaries (hompy_user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_photo_hompy ON photos (hompy_user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_board_hompy ON boards (hompy_user_id, id DESC);

    -- v3: 일촌(친구) 관계
    CREATE TABLE IF NOT EXISTS ilchon (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      a_user_id INTEGER NOT NULL,
      b_user_id INTEGER NOT NULL,
      a_name TEXT NOT NULL,
      b_name TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      accepted_at INTEGER,
      FOREIGN KEY (a_user_id) REFERENCES users(id),
      FOREIGN KEY (b_user_id) REFERENCES users(id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ilchon_pair ON ilchon (a_user_id, b_user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ilchon_pair_rev ON ilchon (b_user_id, a_user_id);
    CREATE INDEX IF NOT EXISTS idx_ilchon_a ON ilchon (a_user_id, status);
    CREATE INDEX IF NOT EXISTS idx_ilchon_b ON ilchon (b_user_id, status);

    -- v3: 로그인 실패 잠금
    CREATE TABLE IF NOT EXISTS login_lock (
      username TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      last_attempt INTEGER NOT NULL DEFAULT 0
    );
  `);

  // v3: diaries 에 visibility 컬럼 추가 (기존 글은 'all')
  const cols = d.prepare("PRAGMA table_info(diaries)").all();
  if (!cols.some(c => c.name === 'visibility')) {
    d.exec("ALTER TABLE diaries ADD COLUMN visibility TEXT NOT NULL DEFAULT 'all'");
  }
}

// 한국 시간(Asia/Seoul) 기준 YYYY-MM-DD
function seoulDate(d = new Date()) {
  const dt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(d);
  const y = dt.find(p => p.type === 'year').value;
  const mo = dt.find(p => p.type === 'month').value;
  const day = dt.find(p => p.type === 'day').value;
  return `${y}-${mo}-${day}`;
}

// 시드: DB 가 비어 있을 때만. 시드의 방문 기록은 만들지 않는다.
function seedIfNeeded() {
  const d = get();
  const row = d.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (row.c > 0) return;

  const { hashPassword } = require('./password');
  const now = Date.now();
  const seedUsers = [
    { username: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루' },
    { username: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져' },
    { username: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더' }
  ];
  const insertUser = d.prepare(
    'INSERT INTO users (username, nickname, password_hash, salt, mood, mood_text, profile_text, title, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  );
  const ids = {};
  for (const u of seedUsers) {
    const { hash, salt } = hashPassword('pass1234!');
    const r = insertUser.run(u.username, u.nickname, hash, salt, u.mood, u.mood_text, '안녕하세요!', `${u.nickname}님의 미니홈피`, now);
    ids[u.username] = Number(r.lastInsertRowid);
  }

  // 시드 홈피에 TOTAL/TODAY 시작값을 방문 기록으로 표현한다.
  // TODAY 는 0 이므로 오늘 날짜 방문 기록을 만들지 않는다.
  // TOTAL 은 과거(어제)의 방문 기록으로 누적하게 한다.
  const yesterday = seoulDate(new Date(Date.now() - 86400000));
  const insertVisit = d.prepare('INSERT OR IGNORE INTO visits (hompy_user_id, visitor_user_id, visit_date) VALUES (?,?,?)');
  const totals = { minjun: 100, soyeon: 50, jiho: 30 };
  for (const [name, total] of Object.entries(totals)) {
    const owner = ids[name];
    // 다른 시드 계정 + owner 스스로를 반복하여 total 만큼 방문 기록을 만든다.
    const visitors = Object.values(ids); // minjun,soyeon,jiho
    for (let i = 0; i < total; i++) {
      const v = visitors[i % visitors.length];
      insertVisit.run(owner, v, yesterday);
    }
  }

  // 방명록: minjun 홈피에 소연이 쓴 2개
  const insertGb = d.prepare(
    'INSERT INTO guestbooks (hompy_user_id, author_user_id, content, created_at) VALUES (?,?,?,?)'
  );
  insertGb.run(ids.minjun, ids.soyeon, '민준아 생일 축하해!', now - 3600000);
  insertGb.run(ids.minjun, ids.soyeon, '오늘 같이 점심 먹자', now - 1800000);
}

// v3 시드: 일촌 데이터. 이미 일촌 관계가 있으면 건드리지 않는다.
function seedIlchonIfNeeded() {
  const d = get();
  const count = Number(d.prepare('SELECT COUNT(*) AS c FROM ilchon').get().c);
  if (count > 0) return;
  const now = Date.now();
  const getU = d.prepare('SELECT id FROM users WHERE username = ?');
  const minjun = getU.get('minjun');
  const soyeon = getU.get('soyeon');
  const jiho = getU.get('jiho');
  if (!minjun || !soyeon || !jiho) return;

  const ins = d.prepare(
    'INSERT OR IGNORE INTO ilchon (a_user_id, b_user_id, a_name, b_name, message, status, created_at, accepted_at) VALUES (?,?,?,?,?,?,?,?)'
  );
  // minjun <-> soyeon 일촌 (민준이 소연을 「단짝」, 소연이 민준을 「듬직이」)
  ins.run(minjun.id, soyeon.id, '단짝', '듬직이', '항상 함께해요', 'accepted', now - 86400000 * 2, now - 86400000);
  // 대기 신청 jiho -> minjun (지호→민준 「형님」, 민준→지호 「막내」)
  ins.run(jiho.id, minjun.id, '형님', '막내', '일촌 해요!', 'pending', now - 3600000, null);
}

function close() {
  if (db) { db.close(); db = null; }
}

module.exports = { init, get, dbPath, seoulDate, close };
