'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { getDb } = require('./db');
const { UPLOADS_DIR } = require('./config');
const { validatePhotoTitle, detectImageType, MAX_PHOTO_BYTES } = require('./validate');
const { kstDateLabel, kstDateTime } = require('./time');

const LIST_LIMIT = 30;

function listPhotos(hompyUserId) {
  const rows = getDb()
    .prepare('SELECT id, filename, ext, title, created_at FROM photos WHERE hompy_user_id = ? ORDER BY id DESC LIMIT ?')
    .all(hompyUserId, LIST_LIMIT);
  return rows.map(photoView);
}

function photoView(r) {
  return {
    id: r.id,
    title: r.title,
    ext: r.ext,
    url: `/uploads/${encodeURIComponent(r.filename)}`,
    uploadedAt: kstDateLabel(r.created_at),
    createdAt: kstDateTime(r.created_at),
  };
}

function getPhoto(hompyUserId, photoId) {
  const r = getDb()
    .prepare('SELECT id, filename, ext, title, created_at FROM photos WHERE hompy_user_id = ? AND id = ?')
    .get(hompyUserId, photoId);
  return r ? photoView(r) : null;
}

function createPhoto(hompyUserId, { title, data }) {
  const check = validatePhotoTitle(title);
  if (!check.ok) return { ok: false, error: check.error };
  const buf = Buffer.isBuffer(data) ? data : Buffer.alloc(0);
  if (buf.length === 0) return { ok: false, error: '사진 파일을 선택해 주세요' };
  if (buf.length > MAX_PHOTO_BYTES) return { ok: false, error: '사진은 200KB 이하여야 합니다' };
  const ext = detectImageType(buf);
  if (!ext) return { ok: false, error: 'PNG·JPEG 형식만 올릴 수 있습니다' };
  const filename = `${crypto.randomUUID()}.${ext}`;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  try {
    const info = getDb()
      .prepare('INSERT INTO photos (hompy_user_id, filename, ext, title, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(hompyUserId, filename, ext, check.value, buf.length, new Date().toISOString());
    return { ok: true, id: Number(info.lastInsertRowid) };
  } catch (err) {
    fs.unlink(path.join(UPLOADS_DIR, filename), () => {});
    throw err;
  }
}

function deletePhoto(hompyUserId, photoId) {
  const r = getDb().prepare('SELECT id, filename FROM photos WHERE hompy_user_id = ? AND id = ?').get(hompyUserId, photoId);
  if (!r) return { ok: false, error: '사진을 찾을 수 없습니다' };
  getDb().prepare('DELETE FROM photos WHERE hompy_user_id = ? AND id = ?').run(hompyUserId, photoId);
  fs.unlink(path.join(UPLOADS_DIR, r.filename), () => {});
  return { ok: true };
}

function recentPhotos(hompyUserId, limit) {
  const rows = getDb()
    .prepare('SELECT id, title, created_at FROM photos WHERE hompy_user_id = ? ORDER BY id DESC LIMIT ?')
    .all(hompyUserId, limit);
  return rows.map((r) => ({ id: r.id, title: r.title, uploadedAt: kstDateLabel(r.created_at) }));
}

module.exports = { listPhotos, getPhoto, createPhoto, deletePhoto, recentPhotos };
