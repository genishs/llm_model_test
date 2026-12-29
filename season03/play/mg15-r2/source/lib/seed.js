'use strict';
const { hashPassword } = require('./auth');

function seed(db) {
  const insertUser = db.prepare(
    'INSERT INTO users (username, nickname, password_hash, salt, mood, mood_text, profile_text, title, created_at, total, today, today_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)'
  );
  const now = Date.now();
  const data = [
    ['minjun', '민준', '행복', '오늘도 좋은 하루', 100, new Date(now - 100 * 86400000).toISOString()],
    ['soyeon', '소연', '설렘', '주말이 기다려져', 50, new Date(now - 50 * 86400000).toISOString()],
    ['jiho', '지호', '졸림', '커피 한 잔 더', 30, new Date(now - 30 * 86400000).toISOString()],
  ];
  const ids = {};
  for (const [username, nickname, mood, moodText, total, createdAt] of data) {
    const { salt, hash } = hashPassword('pass1234!');
    const info = insertUser.run(username, nickname, hash, salt, mood, moodText, '안녕하세요!', `${nickname}님의 미니홈피`, createdAt, total);
    ids[username] = Number(info.lastInsertRowid);
  }
  const insertGb = db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)');
  insertGb.run(ids.minjun, ids.soyeon, '민준아 생일 축하해!', new Date(now - 2 * 86400000).toISOString());
  insertGb.run(ids.minjun, ids.soyeon, '오늘 같이 점심 먹자', new Date(now - 1 * 86400000).toISOString());
}
module.exports = { seed };
