const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function getDbPath(dataDir) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, 'data.db');
}

function initDb(dataDir) {
  const dbPath = getDbPath(dataDir);
  const db = new DatabaseSync(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      nickname TEXT NOT NULL,
      title TEXT NOT NULL,
      mood TEXT NOT NULL,
      mood_text TEXT NOT NULL,
      profile_text TEXT NOT NULL,
      join_date TEXT NOT NULL,
      today_visits INTEGER NOT NULL DEFAULT 0,
      total_visits INTEGER NOT NULL DEFAULT 0
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS guestbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_id TEXT NOT NULL,
      writer_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS visits (
      hompy_id TEXT NOT NULL,
      visitor_id TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      PRIMARY KEY (hompy_id, visitor_id, visit_date)
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS diaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_id TEXT NOT NULL,
      diary_date TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT '전체'
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_id TEXT NOT NULL,
      title TEXT NOT NULL,
      filename TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS boards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hompy_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS photo_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL,
      writer_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS ilchons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      applicant_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      applicant_friend_name TEXT NOT NULL,
      recipient_friend_name TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(applicant_id, recipient_id)
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS diary_visibility (
      diary_id INTEGER PRIMARY KEY,
      visibility TEXT NOT NULL,
      FOREIGN KEY (diary_id) REFERENCES diaries(id)
    );
  `);

  const photosDir = path.join(dataDir, 'photos');
  if (!fs.existsSync(photosDir)) {
    fs.mkdirSync(photosDir, { recursive: true });
  }

  const userCount = db.prepare('SELECT count(*) as c FROM users').get();
  if (userCount.c === 0) {
    seedDb(db);
  }

  return db;
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
}

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function seedDb(db) {
  const now = new Date();
  const seoulOffset = 9 * 60;
  const koreaTime = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + seoulOffset * 60000);
  const y = koreaTime.getFullYear();
  const m = String(koreaTime.getMonth() + 1).padStart(2, '0');
  const d = String(koreaTime.getDate()).padStart(2, '0');
  const joinDate = `${y}.${m}.${d}`;

  const users = [
    { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total_visits: 100, today_visits: 0 },
    { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total_visits: 50, today_visits: 0 },
    { id: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total_visits: 30, today_visits: 0 },
  ];

  const stmtUser = db.prepare(`
    INSERT INTO users (id, password_hash, salt, nickname, title, mood, mood_text, profile_text, join_date, today_visits, total_visits)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const u of users) {
    const salt = generateSalt();
    const hash = hashPassword('pass1234!', salt);
    const title = `${u.nickname}님의 미니홈피`;
    const profileText = '안녕하세요!';
    stmtUser.run(u.id, hash, salt, u.nickname, title, u.mood, u.mood_text, profileText, joinDate, u.today_visits, u.total_visits);
  }

  const koreaDateTimeStr = `${y}.${m}.${d} ${String(koreaTime.getHours()).padStart(2,'0')}:${String(koreaTime.getMinutes()).padStart(2,'0')}`;
  const stmtGb = db.prepare(`
    INSERT INTO guestbooks (hompy_id, writer_id, content, created_at)
    VALUES (?, ?, ?, ?)
  `);

  stmtGb.run('minjun', 'soyeon', '민준아 생일 축하해!', koreaDateTimeStr);
  stmtGb.run('minjun', 'soyeon', '오늘 같이 점심 먹자', koreaDateTimeStr);

  const stmtIlchon = db.prepare(`
    INSERT INTO ilchons (applicant_id, recipient_id, applicant_friend_name, recipient_friend_name, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const ilchonCreatedAt = koreaDateTimeStr;
  const ilchonStatus = 'accepted';

  stmtIlchon.run('minjun', 'soyeon', '단짝', '듬직이', '', ilchonStatus, ilchonCreatedAt);
  stmtIlchon.run('jiho', 'minjun', '형님', '막내', '일촌 해요!', 'pending', ilchonCreatedAt);
}

module.exports = { initDb, hashPassword, generateSalt };
