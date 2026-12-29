const Database = require('node:sqlite').DatabaseSync;
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

function getDbPath(dataDir) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, 'minihompy.db');
}

function initDB(dataDir) {
  const dbPath = getDbPath(dataDir);
  const db = new Database(dbPath);

  // users 테이블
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
      created_at TEXT NOT NULL
    )
  `);

  // guestbooks 테이블
  db.exec(`
    CREATE TABLE IF NOT EXISTS guestbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      visitor_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // visits 테이블 (방문자 수 추적)
  db.exec(`
    CREATE TABLE IF NOT EXISTS visits (
      user_id TEXT NOT NULL,
      visitor_id TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      PRIMARY KEY (user_id, visitor_id, visit_date),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // diary 테이블 (다이어리)
  db.exec(`
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      diary_date TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // photos 테이블 (사진첩)
  db.exec(`
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // photo_comments 테이블 (사진 댓글)
  db.exec(`
    CREATE TABLE IF NOT EXISTS photo_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (photo_id) REFERENCES photos(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // board 테이블 (게시판)
  db.exec(`
    CREATE TABLE IF NOT EXISTS board (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // ilchon 테이블 (일촌)
  db.exec(`
    CREATE TABLE IF NOT EXISTS ilchon (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      friend_id TEXT NOT NULL,
      my_name TEXT NOT NULL,
      friend_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      UNIQUE(user_id, friend_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (friend_id) REFERENCES users(id)
    )
  `);

  // diary隐私 테이블 (다이어리 공개 범위)
  db.exec(`
    CREATE TABLE IF NOT EXISTS diary_privacy (
      diary_id INTEGER PRIMARY KEY,
      privacy_level TEXT NOT NULL DEFAULT 'public',
      FOREIGN KEY (diary_id) REFERENCES diary(id) ON DELETE CASCADE
    )
  `);

  // 시드 데이터가 비어있을 때만 삽입
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    const now = new Date();
    const formatDate = (d) => `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`;
    const formatDateTime = (d) => `${formatDate(d)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;

    const insertUser = db.prepare(`
      INSERT INTO users (id, password_hash, salt, nickname, title, mood, mood_text, profile_text, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertGuestbook = db.prepare(`
      INSERT INTO guestbooks (user_id, visitor_id, content, created_at)
      VALUES (?, ?, ?, ?)
    `);

    // 시드 비밀번호: pass1234!
    const salt = crypto.randomBytes(16).toString('hex');
    const password = 'pass1234!';
    const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');

    const seededUsers = [
      { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', title: '민준님의 미니홈피' },
      { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', title: '소연님의 미니홈피' },
      { id: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', title: '지호님의 미니홈피' }
    ];

    for (const u of seededUsers) {
      insertUser.run(u.id, passwordHash, salt, u.nickname, u.title, u.mood, u.mood_text, '안녕하세요!', formatDate(now));
    }

    // minjun 홈피에 소연이 쓴 방명록 2개
    const nowStr = formatDateTime(now);
    insertGuestbook.run('minjun', 'soyeon', '민준아 생일 축하해!', nowStr);
    insertGuestbook.run('minjun', 'soyeon', '오늘 같이 점심 먹자', nowStr);

    // ilchon 시드 데이터
    const insertIlchon = db.prepare(`
      INSERT INTO ilchon (user_id, friend_id, my_name, friend_name, status, created_at)
      VALUES (?, ?, ?, ?, 'confirmed', ?)
    `);
    // minjun ↔ soyeon 일촌 (민준이 소연을 "단짝", 소연이 민준을 "듬직이")
    insertIlchon.run('minjun', 'soyeon', '단짝', '듬직이', formatDate(now));
    insertIlchon.run('soyeon', 'minjun', '듬직이', '단짝', formatDate(now));
    // jiho → minjun 대기 신청
    const insertPendingIlchon = db.prepare(`
      INSERT INTO ilchon (user_id, friend_id, my_name, friend_name, status, created_at)
      VALUES (?, ?, ?, ?, 'pending', ?)
    `);
    insertPendingIlchon.run('jiho', 'minjun', '형님', '막내', formatDate(now));

    // TOTAL 값 설정 (visits 테이블은 시드에 넣지 않음, users에 직접 TOTAL/TODAY는 없음)
    // 방문자 수는 visits 테이블로 계산하므로 시드에서는 visits를 만들지 않음
  }

  return db;
}

module.exports = { initDB, getDbPath };
