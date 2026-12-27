'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { hashPassword } = require('./auth');

let db = null;
const stmt = Object.create(null);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  nickname TEXT NOT NULL,
  title TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '평온',
  mood_text TEXT NOT NULL DEFAULT '',
  profile_text TEXT NOT NULL DEFAULT '안녕하세요!',
  total_base INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visits (
  user_id INTEGER NOT NULL,
  visitor_id INTEGER NOT NULL,
  visit_date TEXT NOT NULL,
  PRIMARY KEY (user_id, visitor_id, visit_date)
);
CREATE TABLE IF NOT EXISTS guestbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  author_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guestbook_user ON guestbook(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_visits_user_date ON visits(user_id, visit_date);
CREATE TABLE IF NOT EXISTS diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  diary_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diary_user_date ON diary(user_id, diary_date DESC, id DESC);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  filename TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photos_user ON photos(user_id, id DESC);
CREATE TABLE IF NOT EXISTS board (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_user ON board(user_id, id DESC);
CREATE TABLE IF NOT EXISTS ilchon (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_low INTEGER NOT NULL,
  user_high INTEGER NOT NULL,
  low_name TEXT NOT NULL,
  high_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_low, user_high)
);
CREATE INDEX IF NOT EXISTS idx_ilchon_pair ON ilchon(user_low, user_high);
CREATE TABLE IF NOT EXISTS ilchon_request (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ilchon_request_pending
  ON ilchon_request(from_id, to_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_ilchon_request_to ON ilchon_request(to_id, status);
`;

function init() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.photosDir, { recursive: true });
  db = new DatabaseSync(path.join(config.dataDir, 'jjabworld.db'));
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  migrate();
  prepareStatements();
  seedIfEmpty();
  seedIlchon();
}

// 구버전 DB 업그레이드: 다이어리에 공개 범위 열이 없으면 추가한다.
// 기존 글은 DEFAULT 'public'(전체)으로 들어간다(SPEC v3 §B).
function migrate() {
  const cols = db.prepare('PRAGMA table_info(diary)').all();
  const hasVisibility = cols.some((c) => c.name === 'visibility');
  if (!hasVisibility) {
    db.exec("ALTER TABLE diary ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'");
  }
}

function prepareStatements() {
  stmt.ping = db.prepare('SELECT 1 AS ok');
  stmt.userByName = db.prepare(
    'SELECT id, username, nickname, title, mood, mood_text, profile_text, total_base, created_at FROM users WHERE username = ?'
  );
  stmt.authByName = db.prepare(
    'SELECT id, username, password_hash, salt FROM users WHERE username = ?'
  );
  stmt.userById = db.prepare(
    'SELECT id, username, nickname, title, mood, mood_text, profile_text, total_base, created_at FROM users WHERE id = ?'
  );
  stmt.insertUser = db.prepare(
    `INSERT INTO users (username, password_hash, salt, nickname, title, mood, mood_text, profile_text, total_base, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  stmt.insertVisit = db.prepare(
    'INSERT OR IGNORE INTO visits (user_id, visitor_id, visit_date) VALUES (?, ?, ?)'
  );
  stmt.todayVisitors = db.prepare(
    'SELECT COUNT(*) AS n FROM visits WHERE user_id = ? AND visit_date = ?'
  );
  stmt.allVisits = db.prepare('SELECT COUNT(*) AS n FROM visits WHERE user_id = ?');
  stmt.gbCount = db.prepare('SELECT COUNT(*) AS n FROM guestbook WHERE user_id = ?');
  stmt.gbPage = db.prepare(
    `SELECT g.id, g.author_id, g.content, g.created_at, u.nickname, u.username
     FROM guestbook g JOIN users u ON u.id = g.author_id
     WHERE g.user_id = ? ORDER BY g.id DESC LIMIT ? OFFSET ?`
  );
  stmt.gbRecent = db.prepare(
    `SELECT g.id, g.author_id, g.content, g.created_at, u.nickname, u.username
     FROM guestbook g JOIN users u ON u.id = g.author_id
     WHERE g.user_id = ? ORDER BY g.id DESC LIMIT ?`
  );
  stmt.gbInsert = db.prepare(
    'INSERT INTO guestbook (user_id, author_id, content, created_at) VALUES (?, ?, ?, ?)'
  );
  stmt.gbGet = db.prepare('SELECT id, user_id, author_id, content, created_at FROM guestbook WHERE id = ?');
  stmt.gbDelete = db.prepare('DELETE FROM guestbook WHERE id = ?');

  // ── 다이어리 ──
  // 공개 범위(level): owner=주인, ilcheon=일촌, other=그 외. 볼 수 있는 글만 SQL 단계에서 거른다.
  stmt.diaryListOwner = db.prepare(
    'SELECT id, title, visibility, diary_date, created_at FROM diary WHERE user_id = ? ORDER BY diary_date DESC, id DESC LIMIT ?'
  );
  stmt.diaryListIlcheon = db.prepare(
    `SELECT id, title, visibility, diary_date, created_at FROM diary
     WHERE user_id = ? AND visibility IN ('public', 'ilcheon')
     ORDER BY diary_date DESC, id DESC LIMIT ?`
  );
  stmt.diaryListPublic = db.prepare(
    `SELECT id, title, visibility, diary_date, created_at FROM diary
     WHERE user_id = ? AND visibility = 'public'
     ORDER BY diary_date DESC, id DESC LIMIT ?`
  );
  stmt.diaryGet = db.prepare(
    'SELECT id, user_id, title, content, diary_date, visibility, created_at FROM diary WHERE id = ?'
  );
  stmt.diaryInsert = db.prepare(
    'INSERT INTO diary (user_id, title, content, diary_date, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  stmt.diaryDelete = db.prepare('DELETE FROM diary WHERE id = ?');
  stmt.diaryRecentOwner = db.prepare(
    'SELECT id, title, diary_date FROM diary WHERE user_id = ? ORDER BY diary_date DESC, id DESC LIMIT ?'
  );
  stmt.diaryRecentIlcheon = db.prepare(
    `SELECT id, title, diary_date FROM diary
     WHERE user_id = ? AND visibility IN ('public', 'ilcheon')
     ORDER BY diary_date DESC, id DESC LIMIT ?`
  );
  stmt.diaryRecentPublic = db.prepare(
    `SELECT id, title, diary_date FROM diary
     WHERE user_id = ? AND visibility = 'public'
     ORDER BY diary_date DESC, id DESC LIMIT ?`
  );

  // ── 사진첩 ──
  stmt.photoList = db.prepare(
    'SELECT id, title, filename, content_type, size, created_at FROM photos WHERE user_id = ? ORDER BY id DESC LIMIT ?'
  );
  stmt.photoGet = db.prepare('SELECT id, user_id, title, filename, content_type, size, created_at FROM photos WHERE id = ?');
  stmt.photoGetByFilename = db.prepare(
    'SELECT id, user_id, title, filename, content_type, size, created_at FROM photos WHERE filename = ?'
  );
  stmt.photoInsert = db.prepare(
    'INSERT INTO photos (user_id, title, filename, content_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  stmt.photoDelete = db.prepare('DELETE FROM photos WHERE id = ?');
  stmt.photoRecent = db.prepare(
    'SELECT id, title, created_at FROM photos WHERE user_id = ? ORDER BY id DESC LIMIT ?'
  );

  // ── 게시판 ──
  stmt.boardList = db.prepare(
    'SELECT id, title, created_at FROM board WHERE user_id = ? ORDER BY id DESC LIMIT ?'
  );
  stmt.boardGet = db.prepare('SELECT id, user_id, title, content, created_at FROM board WHERE id = ?');
  stmt.boardInsert = db.prepare(
    'INSERT INTO board (user_id, title, content, created_at) VALUES (?, ?, ?, ?)'
  );
  stmt.boardDelete = db.prepare('DELETE FROM board WHERE id = ?');
  stmt.boardRecent = db.prepare(
    'SELECT id, title, created_at FROM board WHERE user_id = ? ORDER BY id DESC LIMIT ?'
  );

  // ── 일촌 ──
  stmt.ilchonPair = db.prepare(
    `SELECT id, user_low, user_high, low_name, high_name, created_at FROM ilchon
     WHERE (user_low = ? AND user_high = ?) OR (user_low = ? AND user_high = ?)`
  );
  stmt.ilchonInsert = db.prepare(
    'INSERT OR IGNORE INTO ilchon (user_low, user_high, low_name, high_name, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  stmt.ilchonList = db.prepare(
    `SELECT i.id, i.created_at, i.user_low, i.low_name, i.high_name,
            u.id AS other_id, u.username AS other_username, u.nickname AS other_nickname
     FROM ilchon i
     JOIN users u ON u.id = CASE WHEN i.user_low = ? THEN i.user_high ELSE i.user_low END
     WHERE i.user_low = ? OR i.user_high = ?
     ORDER BY i.id DESC`
  );
  stmt.ilchonRequestInsert = db.prepare(
    `INSERT INTO ilchon_request (from_id, to_id, message, from_name, to_name, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`
  );
  stmt.ilchonRequestGet = db.prepare('SELECT * FROM ilchon_request WHERE id = ?');
  stmt.ilchonRequestPendingBetween = db.prepare(
    `SELECT id, from_id, to_id FROM ilchon_request
     WHERE status = 'pending' AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))`
  );
  stmt.ilchonRequestPendingTo = db.prepare(
    `SELECT r.id, r.message, r.from_name, r.to_name, r.created_at,
            u.username, u.nickname
     FROM ilchon_request r JOIN users u ON u.id = r.from_id
     WHERE r.to_id = ? AND r.status = 'pending'
     ORDER BY r.id DESC`
  );
  stmt.ilchonRequestCountTo = db.prepare(
    `SELECT COUNT(*) AS n FROM ilchon_request WHERE to_id = ? AND status = 'pending'`
  );
  stmt.ilchonRequestSetStatus = db.prepare('UPDATE ilchon_request SET status = ? WHERE id = ? AND status = \'pending\'');
  stmt.ilchonRequestDelete = db.prepare(
    `DELETE FROM ilchon_request WHERE id = ? AND to_id = ? AND status = 'pending'`
  );
}

// DB가 비어 있을 때만 시드를 넣는다(SPEC §9). 방문 기록은 만들지 않는다.
function seedIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (row.n > 0) return;

  const seedUsers = [
    { username: 'minjun', nickname: '민준', mood: '행복', moodText: '오늘도 좋은 하루', total: 100, created: '2026-11-01T00:00:00.000Z' },
    { username: 'soyeon', nickname: '소연', mood: '설렘', moodText: '주말이 기다려져', total: 50, created: '2026-11-02T00:00:00.000Z' },
    { username: 'jiho', nickname: '지호', mood: '졸림', moodText: '커피 한 잔 더', total: 30, created: '2026-11-03T00:00:00.000Z' },
  ];
  const ids = Object.create(null);
  for (const u of seedUsers) {
    const { hash, salt } = hashPassword('pass1234!');
    const title = `${u.nickname}님의 미니홈피`;
    const info = stmt.insertUser.run(u.username, hash, salt, u.nickname, title, u.mood, u.moodText, '안녕하세요!', u.total, u.created);
    ids[u.username] = Number(info.lastInsertRowid);
  }
  const gbSeed = [
    { author: 'soyeon', to: 'minjun', content: '민준아 생일 축하해!', created: '2026-12-01T05:00:00.000Z' },
    { author: 'soyeon', to: 'minjun', content: '오늘 같이 점심 먹자', created: '2026-12-05T02:30:00.000Z' },
  ];
  for (const g of gbSeed) {
    stmt.gbInsert.run(ids[g.to], ids[g.author], g.content, g.created);
  }
}

function ping() {
  return stmt.ping.get();
}

function getUserByUsername(username) {
  return stmt.userByName.get(username) || null;
}

function getAuthByName(username) {
  return stmt.authByName.get(username) || null;
}

function getUserById(id) {
  return stmt.userById.get(id) || null;
}

function createUser({ username, password, nickname, title }) {
  const { hash, salt } = hashPassword(password);
  const info = stmt.insertUser.run(
    username, hash, salt, nickname, title, '평온', '', '안녕하세요!', 0, new Date().toISOString()
  );
  return getUserById(Number(info.lastInsertRowid));
}

// 방문 기록(같은 날 같은 사람은 1회). 이번 방문이 처음이면 true.
function recordVisit(ownerId, visitorId, dateKey) {
  const info = stmt.insertVisit.run(ownerId, visitorId, dateKey);
  return Number(info.changes) > 0;
}

function visitStats(ownerId, dateKey) {
  const today = stmt.todayVisitors.get(ownerId, dateKey).n;
  const all = stmt.allVisits.get(ownerId).n;
  const owner = getUserById(ownerId);
  const total = (owner ? owner.total_base : 0) + all;
  return { today, total };
}

function guestbookPage(ownerId, page) {
  const total = stmt.gbCount.get(ownerId).n;
  const size = config.guestbookPageSize;
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(Math.max(1, page), pages);
  const items = stmt.gbPage.all(ownerId, size, (p - 1) * size);
  return { items, total, pages, page: p };
}

function guestbookRecent(ownerId, n) {
  return stmt.gbRecent.all(ownerId, n);
}

function addGuestbook(ownerId, authorId, content) {
  const info = stmt.gbInsert.run(ownerId, authorId, content, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function getGuestbookEntry(id) {
  return stmt.gbGet.get(id) || null;
}

function deleteGuestbook(id) {
  stmt.gbDelete.run(id);
}

// ── 다이어리 ──────────────────────────────────────────────────────
// level: 'owner' | 'ilcheon' | 'other' — 보는 사람 기준 공개 범위(SPEC v3 §B).
function diaryListFor(ownerId, level, limit) {
  if (level === 'owner') return stmt.diaryListOwner.all(ownerId, limit);
  if (level === 'ilcheon') return stmt.diaryListIlcheon.all(ownerId, limit);
  return stmt.diaryListPublic.all(ownerId, limit);
}

function diaryGet(id) {
  return stmt.diaryGet.get(id) || null;
}

function diaryAdd(ownerId, title, content, diaryDate, visibility) {
  const vis = visibility === 'ilcheon' || visibility === 'private' ? visibility : 'public';
  const info = stmt.diaryInsert.run(ownerId, title, content, diaryDate, vis, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function diaryDelete(id) {
  stmt.diaryDelete.run(id);
}

function diaryRecentFor(ownerId, level, n) {
  if (level === 'owner') return stmt.diaryRecentOwner.all(ownerId, n);
  if (level === 'ilcheon') return stmt.diaryRecentIlcheon.all(ownerId, n);
  return stmt.diaryRecentPublic.all(ownerId, n);
}

// ── 사진첩 ────────────────────────────────────────────────────────
function photoList(ownerId, limit) {
  return stmt.photoList.all(ownerId, limit);
}

function photoGet(id) {
  return stmt.photoGet.get(id) || null;
}

function photoGetByFilename(filename) {
  return stmt.photoGetByFilename.get(filename) || null;
}

function photoAdd(ownerId, title, filename, contentType, size) {
  const info = stmt.photoInsert.run(ownerId, title, filename, contentType, size, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function photoDelete(id) {
  stmt.photoDelete.run(id);
}

function photoRecent(ownerId, n) {
  return stmt.photoRecent.all(ownerId, n);
}

// ── 게시판 ────────────────────────────────────────────────────────
function boardList(ownerId, limit) {
  return stmt.boardList.all(ownerId, limit);
}

function boardGet(id) {
  return stmt.boardGet.get(id) || null;
}

function boardAdd(ownerId, title, content) {
  const info = stmt.boardInsert.run(ownerId, title, content, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function boardDelete(id) {
  stmt.boardDelete.run(id);
}

function boardRecent(ownerId, n) {
  return stmt.boardRecent.all(ownerId, n);
}

// ── 일촌 (SPEC v3 §A) ─────────────────────────────────────────────
// 두 사용자 사이의 일촌 연결(순서 무관, user_low < user_high 로 정규화해 저장).
function getIlchonPair(aId, bId) {
  return stmt.ilchonPair.get(aId, bId, bId, aId) || null;
}

// myId 기준 「내가 상대를 부르는 이름」과 「상대가 나를 부르는 이름」.
function ilchonNamesFor(pair, myId) {
  if (!pair) return null;
  return myId === pair.user_low
    ? { myName: pair.low_name, theirName: pair.high_name }
    : { myName: pair.high_name, theirName: pair.low_name };
}

function listIlchons(userId) {
  return stmt.ilchonList.all(userId, userId, userId);
}

// 두 사이(어느 방향이든)의 대기 중 신청. 없으면 null.
function getPendingRequestBetween(aId, bId) {
  return stmt.ilchonRequestPendingBetween.get(aId, bId, bId, aId) || null;
}

function listPendingRequestsFor(userId) {
  return stmt.ilchonRequestPendingTo.all(userId);
}

function countPendingRequests(userId) {
  return stmt.ilchonRequestCountTo.get(userId).n;
}

function getIlchonRequest(id) {
  return stmt.ilchonRequestGet.get(id) || null;
}

function addIlchonRequest(fromId, toId, message, fromName, toName) {
  const info = stmt.ilchonRequestInsert.run(
    fromId, toId, message, fromName, toName, new Date().toISOString()
  );
  return Number(info.lastInsertRowid);
}

// 수락: 신청한 사람에게만 허용. 트랜잭션 + UNIQUE 제약으로 동시 수락해도
// 일촌은 한 건만 생긴다(INSERT OR IGNORE).
function acceptIlchonRequest(id, userId) {
  const request = stmt.ilchonRequestGet.get(id);
  if (!request) return { ok: false, reason: 'notfound' };
  if (request.status !== 'pending') return { ok: false, reason: 'notfound' };
  if (request.to_id !== userId) return { ok: false, reason: 'nopermission' };

  const low = Math.min(request.from_id, request.to_id);
  const high = Math.max(request.from_id, request.to_id);
  const lowName = request.from_id === low ? request.from_name : request.to_name;
  const highName = request.from_id === low ? request.to_name : request.from_name;

  db.exec('BEGIN IMMEDIATE');
  try {
    stmt.ilchonInsert.run(low, high, lowName, highName, new Date().toISOString());
    stmt.ilchonRequestSetStatus.run('accepted', id);
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* 이미 되돌려진 경우 */ }
    throw err;
  }
  return { ok: true };
}

// 거절: 신청을 받은 사람에게만 허용. 대기 중이 아니면 false.
function rejectIlchonRequest(id, userId) {
  const info = stmt.ilchonRequestDelete.run(id, userId);
  return Number(info.changes) > 0;
}

// 일촌 시드(SPEC v3 §A): 일촌·신청 자료가 전혀 없을 때만 한 번 넣는다.
// 민준↔소연 일촌, 지호→민준 대기 신청.
function seedIlchon() {
  const pairs = db.prepare('SELECT COUNT(*) AS n FROM ilchon').get().n;
  const requests = db.prepare('SELECT COUNT(*) AS n FROM ilchon_request').get().n;
  if (pairs > 0 || requests > 0) return;

  const minjun = stmt.userByName.get('minjun');
  const soyeon = stmt.userByName.get('soyeon');
  const jiho = stmt.userByName.get('jiho');
  if (!minjun || !soyeon || !jiho) return;

  const low = Math.min(minjun.id, soyeon.id);
  const high = Math.max(minjun.id, soyeon.id);
  const minjunIsLow = minjun.id === low;
  stmt.ilchonInsert.run(
    low, high,
    minjunIsLow ? '단짝' : '듬직이',
    minjunIsLow ? '듬직이' : '단짝',
    '2026-12-10T00:00:00.000Z'
  );
  stmt.ilchonRequestInsert.run(
    jiho.id, minjun.id, '일촌 해요!', '형님', '막내', '2026-12-20T00:00:00.000Z'
  );
}

module.exports = {
  init,
  ping,
  getUserByUsername,
  getAuthByName,
  getUserById,
  createUser,
  recordVisit,
  visitStats,
  guestbookPage,
  guestbookRecent,
  addGuestbook,
  getGuestbookEntry,
  deleteGuestbook,
  diaryListFor,
  diaryGet,
  diaryAdd,
  diaryDelete,
  diaryRecentFor,
  photoList,
  photoGet,
  photoGetByFilename,
  photoAdd,
  photoDelete,
  photoRecent,
  boardList,
  boardGet,
  boardAdd,
  boardDelete,
  boardRecent,
  getIlchonPair,
  ilchonNamesFor,
  listIlchons,
  getPendingRequestBetween,
  listPendingRequestsFor,
  countPendingRequests,
  getIlchonRequest,
  addIlchonRequest,
  acceptIlchonRequest,
  rejectIlchonRequest,
};