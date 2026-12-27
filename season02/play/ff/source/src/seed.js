'use strict';
const { getDb } = require('./db');
const { hashPassword, verifyPassword } = require('./auth');

const SEED_PASSWORD = 'pass1234!';

const SEED_USERS = [
  { username: 'minjun', nickname: '민준', mood: '행복', mood_note: '오늘도 좋은 하루', total: 100 },
  { username: 'soyeon', nickname: '소연', mood: '설렘', mood_note: '주말이 기다려져', total: 50 },
  { username: 'jiho', nickname: '지호', mood: '졸림', mood_note: '커피 한 잔 더', total: 30 },
];

function seedIfEmpty() {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (Number(row.c) > 0) return false;

  const created = new Date().toISOString();
  const insUser = db.prepare(
    `INSERT INTO users (username, password_hash, password_salt, nickname, mood, mood_note, profile_text, total_visits, today_visits, today_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, '안녕하세요!', ?, 0, '', ?)`
  );
  const ids = {};
  for (const u of SEED_USERS) {
    const { hash, salt } = hashPassword(SEED_PASSWORD);
    const info = insUser.run(u.username, hash, salt, u.nickname, u.mood, u.mood_note, u.total, created);
    ids[u.username] = Number(info.lastInsertRowid);
  }

  const insGuest = db.prepare(
    'INSERT INTO guestbook (hompy_user_id, author_user_id, body, created_at) VALUES (?, ?, ?, ?)'
  );
  const base = Date.now();
  const notes = ['민준아 생일 축하해!', '오늘 같이 점심 먹자'];
  notes.forEach((body, i) => {
    const ts = new Date(base - (i + 1) * 3600 * 1000).toISOString();
    insGuest.run(ids.minjun, ids.soyeon, body, ts);
  });

  seedIlchon(db, ids, created);
  return true;
}

function hasTable(db, name) {
  return Boolean(db.prepare('SELECT name FROM sqlite_master WHERE type = ? AND name = ?').get('table', name));
}

function seedIlchon(db, ids, created) {
  if (!hasTable(db, 'ilchons') || !hasTable(db, 'ilchon_requests')) return;
  const linkCount = Number(db.prepare('SELECT COUNT(*) AS c FROM ilchons').get().c);
  if (linkCount === 0 && ids.minjun && ids.soyeon) {
    const insLink = db.prepare(
      'INSERT INTO ilchons (user_id, partner_id, my_name, created_at) VALUES (?, ?, ?, ?)'
    );
    insLink.run(ids.minjun, ids.soyeon, '단짝', created);
    insLink.run(ids.soyeon, ids.minjun, '듬직이', created);
  }
  const reqCount = Number(db.prepare('SELECT COUNT(*) AS c FROM ilchon_requests').get().c);
  if (reqCount === 0 && ids.jiho && ids.minjun) {
    db.prepare(
      `INSERT INTO ilchon_requests (from_user_id, to_user_id, message, from_name, to_name, status, created_at)
       VALUES (?, ?, '일촌 해요!', '형님', '막내', 'pending', ?)`
    ).run(ids.jiho, ids.minjun, created);
  }
}

module.exports = { seedIfEmpty };
