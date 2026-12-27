'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./db');
const util = require('./util');
const config = require('./config');
const upload = require('./upload');

const ID_RE = /^[a-z0-9_]{4,16}$/;
function isHompyId(s) { return ID_RE.test(String(s || '')); }

const DIARY_TITLE_MAX = 50;
const DIARY_BODY_MAX = 5000;
const BOARD_TITLE_MAX = 50;
const BOARD_BODY_MAX = 3000;
const PHOTO_TITLE_MAX = 30;
const PHOTO_MAX_BYTES = 204800;

const uploadsDir = () => path.join(path.dirname(config.DB_PATH), 'uploads');

// --- helpers ---------------------------------------------------------------

function count(s) { return util.countCodePoints(s); }

function isOwner(viewerId, hompyId) {
  return !!viewerId && viewerId === hompyId;
}

function resolveHompy(hompyId) {
  return db.getDb().prepare('SELECT id FROM users WHERE id = ?').get(hompyId);
}

function isFriend(a, b) {
  if (!a || !b) return false;
  return !!db.getDb().prepare('SELECT 1 FROM ilchon WHERE hompy_id = ? AND friend_id = ?').get(a, b);
}

function canViewDiary(viewerId, hompyId, visibility) {
  if (viewerId === hompyId) return true;
  if (visibility === '전체') return true;
  if (visibility === '일촌') return isFriend(viewerId, hompyId);
  return false;
}

// --- diary -----------------------------------------------------------------

function writeDiary(hompyId, input) {
  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  let postDate = String(input.date || '').trim();
  if (!/^\d{4}\.\d{2}\.\d{2}$/.test(postDate)) postDate = util.formatDate(new Date());
  if (count(title) < 1 || count(title) > DIARY_TITLE_MAX) return { error: '제목은 1~50자여야 합니다.' };
  if (count(body) < 1 || count(body) > DIARY_BODY_MAX) return { error: '본문은 1~5,000자여야 합니다.' };
  const visibility = input.visibility === '일촌' || input.visibility === '비공개' ? input.visibility : '전체';
  const d = db.getDb();
  const id = d.prepare(
    'INSERT INTO diary (hompy_id, title, body, post_date, created_at, visibility) VALUES (?, ?, ?, ?, datetime("now"), ?)'
  ).run(hompyId, title, body, postDate, visibility).lastInsertRowid;
  return { id };
}

function listDiary(hompyId, viewerId, limit) {
  const d = db.getDb();
  const isOwner = viewerId === hompyId;
  if (isOwner) {
    return d.prepare('SELECT id, title, body, post_date, visibility FROM diary WHERE hompy_id = ? ORDER BY post_date DESC, id DESC LIMIT ?').all(hompyId, limit || 20);
  }
  const friendFlag = isFriend(viewerId, hompyId) ? 1 : 0;
  return d
    .prepare('SELECT id, title, body, post_date, visibility FROM diary WHERE hompy_id = ? AND (visibility = ? OR (visibility = ? AND ? = 1)) ORDER BY post_date DESC, id DESC LIMIT ?')
    .all(hompyId, '전체', '일촌', friendFlag, limit || 20);
}

function getDiary(hompyId, diaryId) {
  return db.getDb().prepare('SELECT id, title, body, post_date, created_at, visibility FROM diary WHERE hompy_id = ? AND id = ?').get(hompyId, diaryId);
}

function deleteDiary(hompyId, diaryId, viewerId) {
  if (!isOwner(viewerId, hompyId)) return false;
  const row = db.getDb().prepare('SELECT id FROM diary WHERE id = ? AND hompy_id = ?').get(diaryId, hompyId);
  if (!row) return false;
  db.getDb().prepare('DELETE FROM diary WHERE id = ?').run(diaryId);
  return true;
}

// --- photos ----------------------------------------------------------------

function writePhoto(hompyId, input) {
  const title = String(input.title || '').trim();
  if (count(title) < 1 || count(title) > PHOTO_TITLE_MAX) return { error: '제목은 1~30자여야 합니다.' };
  const buf = input.buffer;
  if (!Buffer.isBuffer(buf) || buf.length === 0) return { error: '사진을 선택해 주세요.' };
  if (buf.length > PHOTO_MAX_BYTES) return { error: '파일은 200KB를 넘을 수 없습니다.' };
  const detected = upload.detectImage(buf);
  if (!detected) return { error: 'PNG 또는 JPEG 파일만 올릴 수 있습니다.' };
  const d = db.getDb();
  const ext = detected === 'image/png' ? '.png' : '.jpg';
  const filename = crypto.randomBytes(16).toString('hex') + ext;
  fs.mkdirSync(uploadsDir(), { recursive: true });
  fs.writeFileSync(path.join(uploadsDir(), filename), buf);
  const id = d.prepare(
    'INSERT INTO photos (hompy_id, title, filename, content_type, file_size, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(hompyId, title, filename, detected, buf.length, util.formatDateTime(new Date())).lastInsertRowid;
  return { id };
}

function listPhotos(hompyId, limit) {
  return db.getDb()
    .prepare('SELECT id, title, filename, created_at FROM photos WHERE hompy_id = ? ORDER BY id DESC LIMIT ?')
    .all(hompyId, limit || 30);
}

function getPhoto(hompyId, photoId) {
  return db.getDb().prepare('SELECT * FROM photos WHERE hompy_id = ? AND id = ?').get(hompyId, photoId);
}

function photoFilePath(row) {
  if (!row || !row.filename) return null;
  const name = path.basename(row.filename);
  if (name !== row.filename) return null;
  if (!/^[0-9a-f]{32}\.(png|jpg)$/.test(name)) return null;
  return path.join(uploadsDir(), name);
}

function deletePhoto(hompyId, photoId, viewerId) {
  if (!isOwner(viewerId, hompyId)) return false;
  const row = db.getDb().prepare('SELECT filename FROM photos WHERE id = ? AND hompy_id = ?').get(photoId, hompyId);
  if (!row) return false;
  db.getDb().prepare('DELETE FROM photos WHERE id = ?').run(photoId);
  const fp = photoFilePath(row);
  if (fp && fs.existsSync(fp)) {
    try { fs.unlinkSync(fp); } catch (_) { /* ignore */ }
  }
  return true;
}

// --- board -----------------------------------------------------------------

function writeBoard(hompyId, input) {
  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  if (count(title) < 1 || count(title) > BOARD_TITLE_MAX) return { error: '제목은 1~50자여야 합니다.' };
  if (count(body) < 1 || count(body) > BOARD_BODY_MAX) return { error: '본문은 1~3,000자여야 합니다.' };
  const d = db.getDb();
  const id = d.prepare(
    'INSERT INTO board (hompy_id, title, body, created_at) VALUES (?, ?, ?, ?)'
  ).run(hompyId, title, body, util.formatDateTime(new Date())).lastInsertRowid;
  return { id };
}

function listBoard(hompyId, limit) {
  return db.getDb()
    .prepare('SELECT id, title, created_at FROM board WHERE hompy_id = ? ORDER BY id DESC LIMIT ?')
    .all(hompyId, limit || 20);
}

function getBoard(hompyId, postId) {
  return db.getDb().prepare('SELECT id, title, body, created_at FROM board WHERE hompy_id = ? AND id = ?').get(hompyId, postId);
}

function deleteBoard(hompyId, postId, viewerId) {
  if (!isOwner(viewerId, hompyId)) return false;
  const row = db.getDb().prepare('SELECT id FROM board WHERE id = ? AND hompy_id = ?').get(postId, hompyId);
  if (!row) return false;
  db.getDb().prepare('DELETE FROM board WHERE id = ?').run(postId);
  return true;
}

// --- home recent posts -----------------------------------------------------

function recent(hompyId, viewerId) {
  const d = db.getDb();
  const diary = listDiary(hompyId, viewerId, 3);
  const photo = d.prepare('SELECT id, title, created_at FROM photos WHERE hompy_id = ? ORDER BY id DESC LIMIT 3').all(hompyId);
  const board = d.prepare('SELECT id, title, created_at FROM board WHERE hompy_id = ? ORDER BY id DESC LIMIT 3').all(hompyId);
  return { diary, photo, board };
}

module.exports = {
  isHompyId,
  isOwner,
  isFriend, canViewDiary,
  writeDiary, listDiary, getDiary, deleteDiary,
  writePhoto, listPhotos, getPhoto, photoFilePath, deletePhoto,
  writeBoard, listBoard, getBoard, deleteBoard,
  recent,
};
