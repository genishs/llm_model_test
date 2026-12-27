'use strict';
const { getDb } = require('./db');
const { validateGuestbookBody } = require('./validate');
const { kstDateTime } = require('./time');

const PAGE_SIZE = 10;

function listGuestbook(hompyUserId, page) {
  const db = getDb();
  const total = Number(db.prepare('SELECT COUNT(*) AS c FROM guestbook WHERE hompy_user_id = ?').get(hompyUserId).c);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const p = Math.min(Math.max(1, Number(page) || 1), pages);
  const rows = db
    .prepare(
      `SELECT g.id, g.body, g.created_at, g.author_user_id, u.username AS author_username, u.nickname AS author_nickname
       FROM guestbook g JOIN users u ON u.id = g.author_user_id
       WHERE g.hompy_user_id = ? ORDER BY g.id DESC LIMIT ? OFFSET ?`
    )
    .all(hompyUserId, PAGE_SIZE, (p - 1) * PAGE_SIZE);
  return {
    total,
    page: p,
    pages,
    pageSize: PAGE_SIZE,
    entries: rows.map((r) => ({
      id: r.id,
      number: total - (p - 1) * PAGE_SIZE - rows.indexOf(r),
      body: r.body,
      createdAt: kstDateTime(r.created_at),
      authorUserId: r.author_user_id,
      authorUsername: r.author_username,
      authorNickname: r.author_nickname,
    })),
  };
}

function createGuestbookEntry(hompyUserId, authorUserId, body) {
  const check = validateGuestbookBody(body);
  if (!check.ok) return { ok: false, error: check.error };
  const info = getDb()
    .prepare('INSERT INTO guestbook (hompy_user_id, author_user_id, body, created_at) VALUES (?, ?, ?, ?)')
    .run(hompyUserId, authorUserId, check.value, new Date().toISOString());
  return { ok: true, id: Number(info.lastInsertRowid) };
}

function deleteGuestbookEntry(entryId, requesterUserId, hompyOwnerId) {
  const row = getDb().prepare('SELECT id, hompy_user_id, author_user_id FROM guestbook WHERE id = ?').get(entryId);
  if (!row) return { ok: false, error: '방명록 글을 찾을 수 없습니다' };
  if (row.author_user_id !== requesterUserId && row.hompy_user_id !== hompyOwnerId) {
    return { ok: false, error: '삭제할 권한이 없습니다' };
  }
  getDb().prepare('DELETE FROM guestbook WHERE id = ?').run(entryId);
  return { ok: true };
}

function recentGuestbook(hompyUserId, limit) {
  const rows = getDb()
    .prepare(
      `SELECT g.id, g.body, g.created_at, u.nickname AS author_nickname, u.username AS author_username
       FROM guestbook g JOIN users u ON u.id = g.author_user_id
       WHERE g.hompy_user_id = ? ORDER BY g.id DESC LIMIT ?`
    )
    .all(hompyUserId, limit);
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    createdAt: kstDateTime(r.created_at),
    authorNickname: r.author_nickname,
    authorUsername: r.author_username,
  }));
}

module.exports = { listGuestbook, createGuestbookEntry, deleteGuestbookEntry, recentGuestbook, PAGE_SIZE };
