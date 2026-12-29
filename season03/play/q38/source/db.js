'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function createDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'hompy.db'));
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      nickname TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      mood TEXT NOT NULL,
      mood_text TEXT NOT NULL,
      profile_text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      home_title TEXT NOT NULL,
      total_visits INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS guestbook (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_guestbook_owner ON guestbook(owner_id, id);
    CREATE TABLE IF NOT EXISTS visits (
      visitor_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      visit_date TEXT NOT NULL,
      PRIMARY KEY (visitor_id, owner_id, visit_date)
    );
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      diary_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_diary_owner ON diary(owner_id, id);
    CREATE TABLE IF NOT EXISTS ilchon_request (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_id INTEGER NOT NULL,
      to_id INTEGER NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      from_call TEXT NOT NULL,
      to_call TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      UNIQUE(from_id, to_id)
    );
    CREATE INDEX IF NOT EXISTS idx_ilchon_req_to ON ilchon_request(to_id, status);
    CREATE TABLE IF NOT EXISTS ilchon (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a INTEGER NOT NULL,
      user_b INTEGER NOT NULL,
      call_a TEXT NOT NULL,
      call_b TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_a, user_b)
    );
    CREATE INDEX IF NOT EXISTS idx_ilchon_a ON ilchon(user_a);
    CREATE INDEX IF NOT EXISTS idx_ilchon_b ON ilchon(user_b);
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_photos_owner ON photos(owner_id, id);
    CREATE TABLE IF NOT EXISTS pboard (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pboard_owner ON pboard(owner_id, id);
    CREATE TABLE IF NOT EXISTS pcomments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL,
      owner_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pcomments_photo ON pcomments(photo_id, id);
  `);
  // v3 마이그레이션: 다이어리에 공개 범위 열 추가 (기존 글은 '전체')
  const diaryCols = db.prepare("PRAGMA table_info(diary)").all();
  if (diaryCols.length > 0 && !diaryCols.some((c) => c.name === 'visibility')) {
    db.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT '전체'");
  }
  return db;
}

function seedIfEmpty(db, insertUser) {
  const row = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (row.n > 0) return false;
  const seeds = [
    { username: 'minjun', nickname: '민준', mood: '행복', moodText: '오늘도 좋은 하루', total: 100 },
    { username: 'soyeon', nickname: '소연', mood: '설렘', moodText: '주말이 기다려져', total: 50 },
    { username: 'jiho', nickname: '지호', mood: '졸림', moodText: '커피 한 잔 더', total: 30 },
  ];
  const ids = {};
  for (const s of seeds) {
    const info = insertUser(s.username, s.nickname, s.mood, s.moodText, '안녕하세요!', s.total);
    ids[s.username] = info;
  }
  const ins = db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)');
  ins.run(ids.minjun.id, ids.soyeon.id, '민준아 생일 축하해!', '2026-12-27T12:00:00.000Z');
  ins.run(ids.minjun.id, ids.soyeon.id, '오늘 같이 점심 먹자', '2026-12-27T13:00:00.000Z');
  db.exec("DELETE FROM sqlite_sequence WHERE name = 'guestbook';");
  // v3 시드: minjun<->soyeon 일촌, jiho->minjun 대기 신청 (이미 있으면 건드리지 않음)
  const now = new Date().toISOString();
  const pairExists = db.prepare(
    'SELECT id FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(ids.minjun.id, ids.soyeon.id, ids.soyeon.id, ids.minjun.id);
  if (!pairExists) {
    db.prepare('INSERT INTO ilchon (user_a, user_b, call_a, call_b, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(ids.minjun.id, ids.soyeon.id, '단짝', '듬직이', '2026-12-27T14:00:00.000Z');
  }
  const reqExists = db.prepare(
    'SELECT id FROM ilchon_request WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').get(
      ids.jiho.id, ids.minjun.id, ids.minjun.id, ids.jiho.id);
  if (!reqExists) {
    db.prepare('INSERT INTO ilchon_request (from_id, to_id, message, from_call, to_call, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(ids.jiho.id, ids.minjun.id, '일촌 해요!', '형님', '막내', 'pending', now);
  }
  db.exec("DELETE FROM sqlite_sequence WHERE name = 'ilchon';");
  db.exec("DELETE FROM sqlite_sequence WHERE name = 'ilchon_request';");
  return true;
}

function seedIlchonIfMissing(db) {
  // 기존 v1/v2 DB에 일촌 데이터가 처음 생겼을 때 시드
  const row = db.prepare('SELECT COUNT(*) AS n FROM ilchon').get();
  if (row.n > 0) return;
  const reqRow = db.prepare('SELECT COUNT(*) AS n FROM ilchon_request').get();
  if (reqRow.n > 0) return;
  const mj = db.prepare("SELECT id FROM users WHERE username = 'minjun'").get();
  const sy = db.prepare("SELECT id FROM users WHERE username = 'soyeon'").get();
  const jh = db.prepare("SELECT id FROM users WHERE username = 'jiho'").get();
  if (!mj || !sy || !jh) return;
  const pairExists = db.prepare(
    'SELECT id FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(mj.id, sy.id, sy.id, mj.id);
  if (!pairExists) {
    db.prepare('INSERT INTO ilchon (user_a, user_b, call_a, call_b, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(mj.id, sy.id, '단짝', '듬직이', new Date().toISOString());
  }
  const reqExists = db.prepare(
    'SELECT id FROM ilchon_request WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').get(jh.id, mj.id, mj.id, jh.id);
  if (!reqExists) {
    db.prepare('INSERT INTO ilchon_request (from_id, to_id, message, from_call, to_call, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(jh.id, mj.id, '일촌 해요!', '형님', '막내', 'pending', new Date().toISOString());
  }
}

const q = {
  userByUsername: (db, username) => db.prepare('SELECT * FROM users WHERE username = ?').get(username),
  userById: (db, id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id),
  publicUser: (db, id) =>
    db.prepare('SELECT id, username, nickname, mood, mood_text, profile_text, created_at, home_title, total_visits FROM users WHERE id = ?')
      .get(id),
  insertUser(db, { username, nickname, salt, hash, mood, moodText, profileText, homeTitle, total }) {
    const info = db
      .prepare('INSERT INTO users (username, nickname, password_salt, password_hash, mood, mood_text, profile_text, created_at, home_title, total_visits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(username, nickname, salt, hash, mood, moodText, profileText, new Date().toISOString(), homeTitle, total);
    return info.lastInsertRowid;
  },
  addVisit(db, visitorId, ownerId, dateKey) {
    try {
      db.prepare('INSERT INTO visits (visitor_id, owner_id, visit_date) VALUES (?, ?, ?)').run(visitorId, ownerId, dateKey);
    } catch {
      return;
    }
    db.prepare('UPDATE users SET total_visits = total_visits + 1 WHERE id = ?').run(ownerId);
  },
  todayCount(db, ownerId, dateKey) {
    return db.prepare('SELECT COUNT(*) AS n FROM visits WHERE owner_id = ? AND visit_date = ?').get(ownerId, dateKey).n;
  },
  addGuest(db, ownerId, authorId, body) {
    const info = db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(
      ownerId, authorId, body, new Date().toISOString());
    return info.lastInsertRowid;
  },
  guestList(db, ownerId, page, perPage) {
    const offset = (page - 1) * perPage;
    const total = db.prepare('SELECT COUNT(*) AS n FROM guestbook WHERE owner_id = ?').get(ownerId).n;
    const rows = db.prepare(
      `SELECT g.id, g.author_id, g.body, g.created_at, u.nickname, u.username
       FROM guestbook g JOIN users u ON u.id = g.author_id
       WHERE g.owner_id = ?
       ORDER BY g.id DESC LIMIT ? OFFSET ?`).all(ownerId, perPage, offset);
    return { rows, total, page, perPage };
  },
  guestGet(db, id) {
    const g = db.prepare('SELECT * FROM guestbook WHERE id = ?').get(id);
    if (!g) return null;
    const u = db.prepare('SELECT id, username, nickname FROM users WHERE id = ?').get(g.author_id);
    return { ...g, author: u };
  },
  deleteGuest(db, id) {
    return db.prepare('DELETE FROM guestbook WHERE id = ?').run(id).changes > 0;
  },
  recentGuests(db, ownerId) {
    return db.prepare(
      `SELECT g.id, g.body, g.created_at, u.nickname, u.username
       FROM guestbook g JOIN users u ON u.id = g.author_id
       WHERE g.owner_id = ? ORDER BY g.id DESC LIMIT 3`).all(ownerId);
  },
  addDiary(db, ownerId, title, body, diaryDate, visibility) {
    const vis = ['전체', '일촌', '비공개'].includes(visibility) ? visibility : '전체';
    const info = db.prepare(
      'INSERT INTO diary (owner_id, title, body, diary_date, created_at, visibility) VALUES (?, ?, ?, ?, ?, ?)')
      .run(ownerId, title, body, diaryDate, new Date().toISOString(), vis);
    return info.lastInsertRowid;
  },
  diaryList(db, ownerId) {
    return db.prepare(
      'SELECT id, title, body, diary_date, created_at, visibility FROM diary WHERE owner_id = ? ORDER BY diary_date DESC, id DESC LIMIT 20')
      .all(ownerId);
  },
  diaryGet(db, id) {
    return db.prepare('SELECT * FROM diary WHERE id = ?').get(id);
  },
  deleteDiary(db, id) {
    return db.prepare('DELETE FROM diary WHERE id = ?').run(id).changes > 0;
  },
  recentDiaries(db, ownerId) {
    return db.prepare(
      'SELECT id, title, diary_date, created_at, visibility FROM diary WHERE owner_id = ? ORDER BY diary_date DESC, id DESC LIMIT 3')
      .all(ownerId);
  },
  // ---- 일촌 ----
  ilchonPair(db, a, b) {
    return db.prepare(
      'SELECT * FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(a, b, b, a) || null;
  },
  isIlchon(db, a, b) {
    if (a === b) return false;
    return !!db.prepare(
      'SELECT id FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(a, b, b, a);
  },
  ilchonCall(db, owner, other) {
    // 주인(owner)이 other 를 부르는 이름
    const p = db.prepare(
      'SELECT user_a, call_a FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(owner, other, other, owner);
    if (!p) return null;
    return p.user_a === owner ? p.call_a : null;
  },
  ilchonFriends(db, userId) {
    return db.prepare(
      `SELECT CASE WHEN i.user_a = ? THEN i.user_b ELSE i.user_a END AS friend_id,
              CASE WHEN i.user_a = ? THEN i.call_a ELSE i.call_b END AS my_call,
              i.created_at, u.username, u.nickname
       FROM ilchon i JOIN users u ON u.id = CASE WHEN i.user_a = ? THEN i.user_b ELSE i.user_a END
       WHERE i.user_a = ? OR i.user_b = ?
       ORDER BY i.created_at ASC`).all(userId, userId, userId, userId, userId);
  },
  pendingRequestBetween(db, a, b) {
    return db.prepare(
      'SELECT * FROM ilchon_request WHERE status = \'pending\' AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))')
      .get(a, b, b, a) || null;
  },
  insertIlchonRequest(db, { fromId, toId, message, fromCall, toCall }) {
    const info = db.prepare(
      'INSERT INTO ilchon_request (from_id, to_id, message, from_call, to_call, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(fromId, toId, message, fromCall, toCall, 'pending', new Date().toISOString());
    return info.lastInsertRowid;
  },
  ilchonRequestGet(db, id) {
    const r = db.prepare('SELECT * FROM ilchon_request WHERE id = ?').get(id);
    if (!r) return null;
    const from = db.prepare('SELECT id, username, nickname FROM users WHERE id = ?').get(r.from_id);
    const to = db.prepare('SELECT id, username, nickname FROM users WHERE id = ?').get(r.to_id);
    return { ...r, from: from, to: to };
  },
  ilchonAccept(db, requestId, fromId, toId, fromCall, toCall) {
    // 트랜잭션: 수락 + 일촌 관계 생성(중복 방지)
    db.exec('BEGIN');
    try {
      const upd = db.prepare("UPDATE ilchon_request SET status = 'accepted' WHERE id = ? AND status = 'pending'").run(requestId);
      if (upd.changes === 0) {
        db.exec('ROLLBACK');
        return { ok: false, reason: 'notfound' };
      }
      // 이미 일촌이면 관계만 만들고 종료
      const existing = db.prepare(
        'SELECT id FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(fromId, toId, toId, fromId);
      if (!existing) {
        // (user_a < user_b) 순서로 정렬해 UNIQUE 제약과 일치
        const a = Math.min(fromId, toId);
        const b = Math.max(fromId, toId);
        const callForA = (a === fromId) ? fromCall : toCall;
        const callForB = (b === fromId) ? fromCall : toCall;
        try {
          db.prepare('INSERT INTO ilchon (user_a, user_b, call_a, call_b, created_at) VALUES (?, ?, ?, ?, ?)')
            .run(a, b, callForA, callForB, new Date().toISOString());
        } catch (e) {
          // UNIQUE 제약으로 인한 중복 — 무시하고 계속
        }
      }
      db.exec('COMMIT');
      return { ok: true };
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      return { ok: false, reason: 'error' };
    }
  },
  ilchonReject(db, requestId) {
    const upd = db.prepare("DELETE FROM ilchon_request WHERE id = ? AND status = 'pending'").run(requestId);
    return upd.changes > 0;
  },
  ilchonRequestsReceived(db, toId) {
    return db.prepare(
      `SELECT r.id, r.from_id, r.to_id, r.message, r.from_call, r.to_call, r.created_at,
              u.id AS from_user_id, u.username, u.nickname
       FROM ilchon_request r JOIN users u ON u.id = r.from_id
       WHERE r.to_id = ? AND r.status = 'pending' ORDER BY r.id DESC`).all(toId);
  },
  ilchonRequestsSent(db, fromId) {
    return db.prepare(
      `SELECT r.id, r.from_id, r.to_id, r.message, r.from_call, r.to_call, r.created_at,
              u.id AS to_user_id, u.username, u.nickname
       FROM ilchon_request r JOIN users u ON u.id = r.to_id
       WHERE r.from_id = ? AND r.status = 'pending' ORDER BY r.id DESC`).all(fromId);
  },
  ilchonCountReceived(db, toId) {
    return db.prepare("SELECT COUNT(*) AS n FROM ilchon_request WHERE to_id = ? AND status = 'pending'").get(toId).n;
  },
  updateProfile(db, userId, homeTitle, mood, profileText) {
    db.prepare('UPDATE users SET home_title = ?, mood = ?, profile_text = ? WHERE id = ?').run(homeTitle, mood, profileText, userId);
  },
  addPhoto(db, ownerId, title, fileName, mime, size) {
    const info = db.prepare(
      'INSERT INTO photos (owner_id, title, file_name, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(ownerId, title, fileName, mime, size, new Date().toISOString());
    return info.lastInsertRowid;
  },
  photoList(db, ownerId) {
    return db.prepare(
      `SELECT p.id, p.title, p.file_name, p.mime, p.size, p.created_at,
              (SELECT COUNT(*) FROM pcomments pc WHERE pc.photo_id = p.id) AS comment_count
       FROM photos p WHERE p.owner_id = ? ORDER BY p.id DESC LIMIT 30`).all(ownerId);
  },
  photoGet(db, id) {
    return db.prepare('SELECT * FROM photos WHERE id = ?').get(id);
  },
  deletePhoto(db, id) {
    return db.prepare('DELETE FROM photos WHERE id = ?').run(id).changes > 0;
  },
  recentPhotos(db, ownerId) {
    return db.prepare(
      'SELECT id, title, created_at FROM photos WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(ownerId);
  },
  addBoard(db, ownerId, title, body) {
    const info = db.prepare(
      'INSERT INTO pboard (owner_id, title, body, created_at) VALUES (?, ?, ?, ?)')
      .run(ownerId, title, body, new Date().toISOString());
    return info.lastInsertRowid;
  },
  boardList(db, ownerId) {
    return db.prepare(
      'SELECT id, title, body, created_at FROM pboard WHERE owner_id = ? ORDER BY id DESC LIMIT 20').all(ownerId);
  },
  boardGet(db, id) {
    return db.prepare('SELECT * FROM pboard WHERE id = ?').get(id);
  },
  deleteBoard(db, id) {
    return db.prepare('DELETE FROM pboard WHERE id = ?').run(id).changes > 0;
  },
  recentBoards(db, ownerId) {
    return db.prepare(
      'SELECT id, title, created_at FROM pboard WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(ownerId);
  },
  addPhotoComment(db, photoId, ownerId, authorId, body) {
    const info = db.prepare(
      'INSERT INTO pcomments (photo_id, owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(photoId, ownerId, authorId, body, new Date().toISOString());
    return info.lastInsertRowid;
  },
  photoComments(db, photoId) {
    return db.prepare(
      `SELECT pc.id, pc.author_id, pc.body, pc.created_at, u.nickname, u.username
       FROM pcomments pc JOIN users u ON u.id = pc.author_id
       WHERE pc.photo_id = ? ORDER BY pc.id ASC`).all(photoId);
  },
  photoCommentGet(db, id) {
    const pc = db.prepare('SELECT * FROM pcomments WHERE id = ?').get(id);
    if (!pc) return null;
    const u = db.prepare('SELECT id, username, nickname FROM users WHERE id = ?').get(pc.author_id);
    return { ...pc, author: u };
  },
  deletePhotoComment(db, id) {
    return db.prepare('DELETE FROM pcomments WHERE id = ?').run(id).changes > 0;
  },
  deletePhotoComments(db, photoId) {
    return db.prepare('DELETE FROM pcomments WHERE photo_id = ?').run(photoId).changes;
  },
};

module.exports = { createDb, seedIfEmpty, seedIlchonIfMissing, q };
