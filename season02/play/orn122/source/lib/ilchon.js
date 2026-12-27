'use strict';

const db = require('./db');
const util = require('./util');

function isFriend(d, a, b) {
  if (!a || !b) return false;
  return !!d.prepare('SELECT 1 FROM ilchon WHERE hompy_id = ? AND friend_id = ?').get(a, b);
}

function hasPending(d, a, b) {
  if (!a || !b) return false;
  return !!d
    .prepare(
      'SELECT 1 FROM ilchon_request WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)'
    )
    .get(a, b, b, a);
}

function getReceivedRequests(d, userId) {
  return d
    .prepare(
      'SELECT id, from_id, from_name, to_name, message, created_at FROM ilchon_request WHERE to_id = ? ORDER BY id DESC'
    )
    .all(userId);
}

function getReceivedRequestCount(d, userId) {
  return d.prepare('SELECT COUNT(*) AS c FROM ilchon_request WHERE to_id = ?').get(userId).c;
}

function getIlchonList(d, userId) {
  return d
    .prepare(
      'SELECT friend_id, friend_name, my_name, created_at FROM ilchon WHERE hompy_id = ? ORDER BY created_at ASC, id ASC'
    )
    .all(userId);
}

function apply(d, fromId, toId, message, fromName, toName) {
  if (fromId === toId) return { error: '자기 자신에게는 일촌 신청을 할 수 없습니다.' };
  if (isFriend(d, fromId, toId)) return { error: '이미 일촌입니다.' };
  if (hasPending(d, fromId, toId)) return { error: '이미 신청이 오간 사람은 다시 신청할 수 없습니다.' };

  const msg = String(message == null ? '' : message).slice(0, 100);
  const f = String(fromName || '').trim();
  const t = String(toName || '').trim();
  if (f.length < 1) return { error: '상대를 부를 일촌명을 입력하세요.' };
  if (f.length > 10) return { error: '일촌명은 10자 이내로 입력하세요.' };
  if (t.length < 1) return { error: '자신을 부를 일촌명을 입력하세요.' };
  if (t.length > 10) return { error: '일촌명은 10자 이내로 입력하세요.' };

  const info = d
    .prepare(
      'INSERT OR IGNORE INTO ilchon_request (from_id, to_id, message, from_name, to_name, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(fromId, toId, msg, f, t, util.formatDateTime(new Date()));
  if (info.changes === 0) return { error: '이미 신청이 오간 사람은 다시 신청할 수 없습니다.' };
  return { id: Number(info.lastInsertRowid) };
}

function accept(d, requestId, viewerId) {
  const req = d.prepare('SELECT * FROM ilchon_request WHERE id = ?').get(requestId);
  if (!req) return { error: '없는 일촌 신청입니다.' };
  if (req.to_id !== viewerId) return { error: '다른 사람의 신청을 처리할 수 없습니다.' };

  const created = util.formatDateTime(new Date());
  d.prepare(
    'INSERT OR IGNORE INTO ilchon (hompy_id, friend_id, friend_name, my_name, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(req.to_id, req.from_id, req.from_name, req.to_name, created);
  d.prepare(
    'INSERT OR IGNORE INTO ilchon (hompy_id, friend_id, friend_name, my_name, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(req.from_id, req.to_id, req.to_name, req.from_name, created);
  d.prepare('DELETE FROM ilchon_request WHERE id = ?').run(requestId);
  return { ok: true };
}

function reject(d, requestId, viewerId) {
  const req = d.prepare('SELECT * FROM ilchon_request WHERE id = ?').get(requestId);
  if (!req) return { error: '없는 일촌 신청입니다.' };
  if (req.to_id !== viewerId) return { error: '다른 사람의 신청을 처리할 수 없습니다.' };
  d.prepare('DELETE FROM ilchon_request WHERE id = ?').run(requestId);
  return { ok: true };
}

module.exports = {
  isFriend,
  hasPending,
  getReceivedRequests,
  getReceivedRequestCount,
  getIlchonList,
  apply,
  accept,
  reject,
};
