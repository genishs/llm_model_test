'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { getDb } = require('./db');
const config = require('./config');

const SEOUL_TZ = 'Asia/Seoul';

function seoulDateParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: SEOUL_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(date); // YYYY-MM-DD
}

function seoulDateTime(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const datePart = new Intl.DateTimeFormat('en-CA', { timeZone: SEOUL_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const timePart = new Intl.DateTimeFormat('en-GB', { timeZone: SEOUL_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${datePart} ${timePart}`;
}

function seoulDateOnly(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: SEOUL_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function getUserByUsername(username) {
  return getDb()
    .prepare('SELECT id, username, nickname, mood, mood_note, profile_text, hompy_title, total_visits, created_at FROM users WHERE username = ?')
    .get(username);
}

function getCredentialsByUsername(username) {
  return getDb()
    .prepare('SELECT id, username, password_hash, salt FROM users WHERE username = ?')
    .get(username);
}

function getVisitorsToday(userId) {
  const today = seoulDateParts();
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM visits WHERE hompy_user_id = ? AND visit_date = ?').get(userId, today);
  return row ? row.c : 0;
}

function recordVisit(userId, visitorId) {
  if (userId === visitorId) return { recorded: false };
  const today = seoulDateParts();
  const handle = getDb().prepare('INSERT OR IGNORE INTO visits (hompy_user_id, visitor_user_id, visit_date, created_at) VALUES (?, ?, ?, ?)');
  const info = handle.run(userId, visitorId, today, new Date().toISOString());
  if (Number(info.changes) === 0) return { recorded: false };
  getDb().prepare('UPDATE users SET total_visits = total_visits + 1 WHERE id = ?').run(userId);
  return { recorded: true };
}

function listGuestbook(userId, page) {
  const limit = 10;
  const p = Math.max(1, Math.floor(page) || 1);
  const totalRow = getDb().prepare('SELECT COUNT(*) AS c FROM guestbook_entries WHERE hompy_user_id = ?').get(userId);
  const total = totalRow ? totalRow.c : 0;
  const pages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(p, pages);
  const rows = getDb()
    .prepare(
      `SELECT g.id, g.body, g.created_at, g.author_user_id, u.nickname AS author_nickname, u.username AS author_username
       FROM guestbook_entries g JOIN users u ON u.id = g.author_user_id
       WHERE g.hompy_user_id = ? ORDER BY g.id DESC LIMIT ? OFFSET ?`
    )
    .all(userId, limit, (safePage - 1) * limit);
  return { entries: rows, total, page: safePage, pages };
}

function getLatestGuestbookEntry(userId) {
  const row = getDb()
    .prepare(
      `SELECT g.id, g.body, g.created_at, u.nickname AS author_nickname, u.username AS author_username
       FROM guestbook_entries g JOIN users u ON u.id = g.author_user_id
       WHERE g.hompy_user_id = ? ORDER BY g.id DESC LIMIT 1`
    )
    .get(userId);
  return row || null;
}

function createGuestbookEntry(hompyUserId, authorUserId, body) {
  const info = getDb()
    .prepare('INSERT INTO guestbook_entries (hompy_user_id, author_user_id, body, created_at) VALUES (?, ?, ?, ?)')
    .run(hompyUserId, authorUserId, body, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function deleteGuestbookEntry(entryId) {
  const info = getDb().prepare('DELETE FROM guestbook_entries WHERE id = ?').run(entryId);
  return Number(info.changes) > 0;
}

function getGuestbookEntry(entryId) {
  return getDb()
    .prepare('SELECT id, hompy_user_id, author_user_id, body, created_at FROM guestbook_entries WHERE id = ?')
    .get(entryId);
}

const DIARY_SELECT = `SELECT d.id, d.title, d.body, d.entry_date, d.created_at, d.hompy_user_id, d.visibility
  FROM diary_entries d`;

function listDiary(hompyUserId) {
  return getDb()
    .prepare(`${DIARY_SELECT} WHERE d.hompy_user_id = ? ORDER BY d.entry_date DESC, d.id DESC LIMIT ?`)
    .all(hompyUserId, config.diaryListSize);
}

function getDiaryEntry(entryId) {
  return getDb().prepare(`${DIARY_SELECT} WHERE d.id = ?`).get(entryId);
}

function createDiaryEntry(hompyUserId, { title, body, entryDate, visibility }) {
  const info = getDb()
    .prepare('INSERT INTO diary_entries (hompy_user_id, title, body, entry_date, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(hompyUserId, title, body, entryDate, visibility || '전체', new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function deleteDiaryEntry(entryId) {
  const info = getDb().prepare('DELETE FROM diary_entries WHERE id = ?').run(entryId);
  return Number(info.changes) > 0;
}

function listRecentDiary(hompyUserId, limit = config.homeRecentSize) {
  return getDb()
    .prepare(`${DIARY_SELECT} WHERE d.hompy_user_id = ? ORDER BY d.entry_date DESC, d.id DESC LIMIT ?`)
    .all(hompyUserId, limit);
}

const BOARD_SELECT = `SELECT b.id, b.title, b.body, b.created_at, b.hompy_user_id
  FROM board_posts b`;

function listBoard(hompyUserId) {
  return getDb()
    .prepare(`${BOARD_SELECT} WHERE b.hompy_user_id = ? ORDER BY b.id DESC LIMIT ?`)
    .all(hompyUserId, config.boardListSize);
}

function getBoardPost(postId) {
  return getDb().prepare(`${BOARD_SELECT} WHERE b.id = ?`).get(postId);
}

function createBoardPost(hompyUserId, { title, body }) {
  const info = getDb()
    .prepare('INSERT INTO board_posts (hompy_user_id, title, body, created_at) VALUES (?, ?, ?, ?)')
    .run(hompyUserId, title, body, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function deleteBoardPost(postId) {
  const info = getDb().prepare('DELETE FROM board_posts WHERE id = ?').run(postId);
  return Number(info.changes) > 0;
}

function listRecentBoard(hompyUserId, limit = config.homeRecentSize) {
  return getDb().prepare(`${BOARD_SELECT} WHERE b.hompy_user_id = ? ORDER BY b.id DESC LIMIT ?`).all(hompyUserId, limit);
}

const PHOTO_SELECT = `SELECT p.id, p.title, p.file_name, p.mime, p.byte_size, p.created_at, p.hompy_user_id,
  (SELECT COUNT(*) FROM photo_comments c WHERE c.photo_id = p.id) AS comment_count
  FROM photos p`;

function listPhotos(hompyUserId) {
  return getDb().prepare(`${PHOTO_SELECT} WHERE p.hompy_user_id = ? ORDER BY p.id DESC LIMIT ?`).all(hompyUserId, config.photoListSize);
}

function getPhoto(photoId) {
  return getDb().prepare(`${PHOTO_SELECT} WHERE p.id = ?`).get(photoId);
}

function createPhoto(hompyUserId, { title, buffer, mime }) {
  const ext = mime === 'image/png' ? '.png' : '.jpg';
  const fileName = `${crypto.randomBytes(16).toString('hex')}${ext}`;
  fs.mkdirSync(config.photosDir, { recursive: true });
  fs.writeFileSync(path.join(config.photosDir, fileName), buffer);
  const info = getDb()
    .prepare('INSERT INTO photos (hompy_user_id, title, file_name, mime, byte_size, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(hompyUserId, title, fileName, mime, buffer.length, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function deletePhoto(photoId) {
  const photo = getDb().prepare('SELECT id, file_name FROM photos WHERE id = ?').get(photoId);
  if (!photo) return false;
  getDb().prepare('DELETE FROM photos WHERE id = ?').run(photoId);
  const filePath = path.join(config.photosDir, path.basename(photo.file_name));
  fs.rm(filePath, { force: true }, () => {});
  return true;
}

function listRecentPhotos(hompyUserId, limit = config.homeRecentSize) {
  return getDb().prepare(`${PHOTO_SELECT} WHERE p.hompy_user_id = ? ORDER BY p.id DESC LIMIT ?`).all(hompyUserId, limit);
}

function listPhotoComments(photoId) {
  return getDb()
    .prepare(
      `SELECT c.id, c.body, c.created_at, c.author_user_id, u.nickname AS author_nickname, u.username AS author_username
       FROM photo_comments c JOIN users u ON u.id = c.author_user_id
       WHERE c.photo_id = ? ORDER BY c.id ASC`
    )
    .all(photoId);
}

function countPhotoComments(photoId) {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM photo_comments WHERE photo_id = ?').get(photoId);
  return row ? row.c : 0;
}

function createPhotoComment(photoId, authorUserId, body) {
  const info = getDb()
    .prepare('INSERT INTO photo_comments (photo_id, author_user_id, body, created_at) VALUES (?, ?, ?, ?)')
    .run(photoId, authorUserId, body, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function getPhotoComment(commentId) {
  return getDb()
    .prepare('SELECT id, photo_id, author_user_id, body, created_at FROM photo_comments WHERE id = ?')
    .get(commentId);
}

function deletePhotoComment(commentId) {
  const info = getDb().prepare('DELETE FROM photo_comments WHERE id = ?').run(commentId);
  return Number(info.changes) > 0;
}

const VISIBILITIES = new Set(['전체', '일촌', '비공개']);

function isValidVisibility(value) {
  return VISIBILITIES.has(value);
}

function canSeeDiary(entry, viewerId, ilchonWithOwner) {
  if (entry.hompy_user_id === viewerId) return true;
  if (entry.visibility === '전체') return true;
  if (entry.visibility === '일촌') return Boolean(ilchonWithOwner);
  return false;
}

function updateProfile(userId, { hompyTitle, mood, profileText }) {
  const info = getDb()
    .prepare('UPDATE users SET hompy_title = ?, mood = ?, profile_text = ? WHERE id = ?')
    .run(hompyTitle, mood, profileText, userId);
  return Number(info.changes) > 0;
}

function areIlchon(userIdA, userIdB) {
  if (userIdA === userIdB) return false;
  const row = getDb()
    .prepare('SELECT 1 AS x FROM ilchon_relations WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)')
    .get(userIdA, userIdB, userIdB, userIdA);
  return Boolean(row);
}

function getIlchonName(ownerId, otherId) {
  const row = getDb()
    .prepare('SELECT user_a_id, a_calls_b, b_calls_a FROM ilchon_relations WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)')
    .get(ownerId, otherId, otherId, ownerId);
  if (!row) return null;
  return row.user_a_id === ownerId ? row.a_calls_b : row.b_calls_a;
}

function listIlchon(userId) {
  const rows = getDb()
    .prepare(
      `SELECT r.created_at,
              CASE WHEN r.user_a_id = ? THEN r.user_b_id ELSE r.user_a_id END AS other_id,
              CASE WHEN r.user_a_id = ? THEN r.a_calls_b ELSE r.b_calls_a END AS my_name,
              CASE WHEN r.user_a_id = ? THEN r.b_calls_a ELSE r.a_calls_b END AS their_name,
              u.nickname, u.username
       FROM ilchon_relations r JOIN users u ON u.id = CASE WHEN r.user_a_id = ? THEN r.user_b_id ELSE r.user_a_id END
       WHERE r.user_a_id = ? OR r.user_b_id = ?
       ORDER BY r.id ASC`
    )
    .all(userId, userId, userId, userId, userId, userId);
  return rows;
}

function listIncomingRequests(userId) {
  return getDb()
    .prepare(
      `SELECT q.id, q.message, q.from_name, q.to_name, q.created_at, q.from_user_id, u.nickname AS from_nickname, u.username AS from_username
       FROM ilchon_requests q JOIN users u ON u.id = q.from_user_id
       WHERE q.to_user_id = ? ORDER BY q.id DESC`
    )
    .all(userId);
}

function countIncomingRequests(userId) {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM ilchon_requests WHERE to_user_id = ?').get(userId);
  return row ? row.c : 0;
}

function listOutgoingRequestUserIds(userId) {
  return getDb()
    .prepare('SELECT to_user_id AS id FROM ilchon_requests WHERE from_user_id = ?')
    .all(userId)
    .map((r) => r.id);
}

function hasPendingRequestBetween(userA, userB) {
  const row = getDb()
    .prepare('SELECT 1 AS x FROM ilchon_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)')
    .get(userA, userB, userB, userA);
  return Boolean(row);
}

function getRequest(requestId) {
  return getDb()
    .prepare('SELECT id, from_user_id, to_user_id, message, from_name, to_name, created_at FROM ilchon_requests WHERE id = ?')
    .get(requestId);
}

function createIlchonRequest(fromUserId, toUserId, { message, fromName, toName }) {
  const dbHandle = getDb();
  try {
    const info = dbHandle
      .prepare(
        `INSERT INTO ilchon_requests (from_user_id, to_user_id, message, from_name, to_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(fromUserId, toUserId, message, fromName, toName, new Date().toISOString());
    return { ok: true, id: Number(info.lastInsertRowid) };
  } catch (err) {
    if (err && /UNIQUE constraint failed/i.test(String(err.message))) return { ok: false, error: '이미 일촌 신청을 주고받았습니다' };
    throw err;
  }
}

function deleteRequest(requestId) {
  const info = getDb().prepare('DELETE FROM ilchon_requests WHERE id = ?').run(requestId);
  return Number(info.changes) > 0;
}

function acceptRequest(requestId) {
  const dbHandle = getDb();
  const request = getRequest(requestId);
  if (!request) return { ok: false, error: '신청이 없습니다' };
  try {
    dbHandle.exec('BEGIN IMMEDIATE');
    const live = dbHandle
      .prepare('SELECT id, from_user_id, to_user_id, from_name, to_name FROM ilchon_requests WHERE id = ?')
      .get(requestId);
    if (!live) {
      dbHandle.exec('ROLLBACK');
      return { ok: false, error: '신청이 없습니다' };
    }
    const a = live.from_user_id;
    const b = live.to_user_id;
    const exists = dbHandle
      .prepare('SELECT 1 AS x FROM ilchon_relations WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)')
      .get(a, b, b, a);
    if (exists) {
      dbHandle.prepare('DELETE FROM ilchon_requests WHERE id = ?').run(requestId);
      dbHandle.exec('COMMIT');
      return { ok: true, already: true };
    }
    dbHandle
      .prepare('INSERT INTO ilchon_relations (user_a_id, user_b_id, a_calls_b, b_calls_a, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(a, b, live.from_name, live.to_name, new Date().toISOString());
    dbHandle.prepare('DELETE FROM ilchon_requests WHERE id = ?').run(requestId);
    dbHandle.exec('COMMIT');
    return { ok: true };
  } catch (err) {
    try {
      dbHandle.exec('ROLLBACK');
    } catch {}
    if (err && /UNIQUE constraint failed/i.test(String(err.message))) return { ok: true, already: true };
    throw err;
  }
}

function randomIlchonOf(ownerId, excludeUserId) {
  const rows = listIlchon(ownerId).filter((r) => r.other_id !== excludeUserId);
  if (!rows.length) return null;
  const picked = rows[Math.floor(Math.random() * rows.length)];
  return picked;
}

module.exports = {
  seoulDateParts,
  seoulDateTime,
  seoulDateOnly,
  getUserByUsername,
  getCredentialsByUsername,
  getVisitorsToday,
  recordVisit,
  listGuestbook,
  getLatestGuestbookEntry,
  createGuestbookEntry,
  deleteGuestbookEntry,
  getGuestbookEntry,
  listDiary,
  getDiaryEntry,
  createDiaryEntry,
  deleteDiaryEntry,
  listRecentDiary,
  listBoard,
  getBoardPost,
  createBoardPost,
  deleteBoardPost,
  listRecentBoard,
  listPhotos,
  getPhoto,
  createPhoto,
  deletePhoto,
  listRecentPhotos,
  listPhotoComments,
  countPhotoComments,
  createPhotoComment,
  getPhotoComment,
  deletePhotoComment,
  isValidVisibility,
  canSeeDiary,
  updateProfile,
  areIlchon,
  getIlchonName,
  listIlchon,
  listIncomingRequests,
  countIncomingRequests,
  listOutgoingRequestUserIds,
  hasPendingRequestBetween,
  getRequest,
  createIlchonRequest,
  deleteRequest,
  acceptRequest,
  randomIlchonOf,
};
