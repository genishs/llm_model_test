const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const { hashPassword, generateSalt } = require('./auth');

const DATA_DIR = process.env.DATA_DIR || './data';
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
if (!fs.existsSync(PHOTOS_DIR)) {
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
}

const dbPath = path.join(DATA_DIR, 'minihompy.db');
const db = new DatabaseSync(dbPath);

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      nickname TEXT NOT NULL,
      mood TEXT NOT NULL,
      mood_text TEXT,
      profile_text TEXT,
      created_at TEXT NOT NULL,
      total_visitors INTEGER DEFAULT 0,
      homepage_title TEXT
    );
    CREATE TABLE IF NOT EXISTS guestbook (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (author_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS visits (
      user_id INTEGER NOT NULL,
      visitor_id INTEGER NOT NULL,
      visit_date TEXT NOT NULL,
      PRIMARY KEY (user_id, visitor_id, visit_date),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (visitor_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS board (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS photo_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (photo_id) REFERENCES photos(id),
      FOREIGN KEY (author_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS ilchon_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      message TEXT,
      from_nickname TEXT NOT NULL,
      to_nickname TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      FOREIGN KEY (from_user_id) REFERENCES users(id),
      FOREIGN KEY (to_user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS ilchon (
      user_id INTEGER NOT NULL,
      friend_id INTEGER NOT NULL,
      nickname TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, friend_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (friend_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS login_attempts (
      username TEXT PRIMARY KEY,
      attempts INTEGER DEFAULT 0,
      lock_until TEXT
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      ip TEXT PRIMARY KEY,
      count INTEGER DEFAULT 0,
      window_start TEXT
    );
  `);

  // Migration: Add visibility to diary
  const diaryInfo = db.prepare('PRAGMA table_info(diary)').all();
  if (!diaryInfo.some(col => col.name === 'visibility')) {
    db.prepare('ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT \'all\'').run();
  }

  // Migration: Add homepage_title to users
  const userInfo = db.prepare('PRAGMA table_info(users)').all();
  if (!userInfo.some(col => col.name === 'homepage_title')) {
    db.prepare('ALTER TABLE users ADD COLUMN homepage_title TEXT').run();
    db.prepare('UPDATE users SET homepage_title = nickname || \'님의 미니홈피\'').run();
  }

  // Seed data if users table is empty
  const userCount = db.prepare('SELECT count(*) as count FROM users').get().count;
  if (userCount === 0) {
    const seedUsers = [
      { username: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total: 100 },
      { username: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total: 50 },
      { username: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total: 30 },
    ];

    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, salt, nickname, mood, mood_text, profile_text, created_at, total_visitors)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date().toISOString();
    const userMap = {};

    for (const u of seedUsers) {
      const salt = generateSalt();
      const hash = hashPassword('pass1234!', salt);
      insertUser.run(u.username, hash, salt, u.nickname, u.mood, u.mood_text, '안녕하세요!', now, u.total);
      const row = db.prepare('SELECT id FROM users WHERE username = ?').get(u.username);
      userMap[u.username] = row.id;
    }

    // Seed guestbook for minjun
    const insertGuestbook = db.prepare(`
      INSERT INTO guestbook (user_id, author_id, content, created_at)
      VALUES (?, ?, ?, ?)
    `);
    
    const minjunId = userMap['minjun'];
    const soyeonId = userMap['soyeon'];
    
    insertGuestbook.run(minjunId, soyeonId, '민준아 생일 축하해!', now);
    insertGuestbook.run(minjunId, soyeonId, '오늘 같이 점심 먹자', now);

    // Seed ilchon for minjun and soyeon
    const insertIlchon = db.prepare(`
      INSERT INTO ilchon (user_id, friend_id, nickname, created_at)
      VALUES (?, ?, ?, ?)
    `);
    insertIlchon.run(minjunId, soyeonId, '단짝', now);
    insertIlchon.run(soyeonId, minjunId, '듬직이', now);

    // Seed ilchon request from jiho to minjun
    const jihoId = userMap['jiho'];
    const insertRequest = db.prepare(`
      INSERT INTO ilchon_requests (from_user_id, to_user_id, message, from_nickname, to_nickname, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertRequest.run(jihoId, minjunId, '일촌 해요!', '막내', '형님', 'pending', now);
  }
}

initDb();

module.exports = {
  db,
  initDb
};
