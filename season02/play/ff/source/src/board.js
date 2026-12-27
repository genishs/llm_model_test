'use strict';
const { getDb } = require('./db');
const { validateBoard } = require('./validate');
const { kstDateTime } = require('./time');

const LIST_LIMIT = 20;

function listBoard(hompyUserId) {
  const rows = getDb()
    .prepare('SELECT id, title, body, created_at FROM board WHERE hompy_user_id = ? ORDER BY id DESC LIMIT ?')
    .all(hompyUserId, LIST_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    createdAt: kstDateTime(r.created_at),
  }));
}

function getBoardPost(hompyUserId, postId) {
  const r = getDb()
    .prepare('SELECT id, title, body, created_at FROM board WHERE hompy_user_id = ? AND id = ?')
    .get(hompyUserId, postId);
  if (!r) return null;
  return { id: r.id, title: r.title, body: r.body, createdAt: kstDateTime(r.created_at) };
}

function createBoardPost(hompyUserId, { title, body }) {
  const check = validateBoard({ title, body });
  if (!check.ok) return { ok: false, error: check.error };
  const info = getDb()
    .prepare('INSERT INTO board (hompy_user_id, title, body, created_at) VALUES (?, ?, ?, ?)')
    .run(hompyUserId, check.value.title, check.value.body, new Date().toISOString());
  return { ok: true, id: Number(info.lastInsertRowid) };
}

function deleteBoardPost(hompyUserId, postId) {
  const info = getDb().prepare('DELETE FROM board WHERE hompy_user_id = ? AND id = ?').run(hompyUserId, postId);
  if (Number(info.changes) === 0) return { ok: false, error: '게시판 글을 찾을 수 없습니다' };
  return { ok: true };
}

function recentBoard(hompyUserId, limit) {
  const rows = getDb()
    .prepare('SELECT id, title, created_at FROM board WHERE hompy_user_id = ? ORDER BY id DESC LIMIT ?')
    .all(hompyUserId, limit);
  return rows.map((r) => ({ id: r.id, title: r.title, createdAt: kstDateTime(r.created_at) }));
}

module.exports = { listBoard, getBoardPost, createBoardPost, deleteBoardPost, recentBoard };
