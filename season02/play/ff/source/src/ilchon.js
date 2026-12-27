'use strict';
const { getDb, transaction } = require('./db');
const { validateIlchonRequest } = require('./validate');
const { kstDateTime, kstDateLabel } = require('./time');

function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function isIlchon(userId, partnerId) {
  if (!userId || !partnerId || userId === partnerId) return false;
  const row = getDb()
    .prepare('SELECT id FROM ilchons WHERE user_id = ? AND partner_id = ?')
    .get(userId, partnerId);
  return Boolean(row);
}

function relationshipState(userId, otherId) {
  if (!userId || !otherId || userId === otherId) return { kind: 'none' };
  const link = getDb()
    .prepare('SELECT my_name FROM ilchons WHERE user_id = ? AND partner_id = ?')
    .get(userId, otherId);
  if (link) return { kind: 'ilchon', myName: link.my_name };
  const req = getDb()
    .prepare(
      `SELECT id, from_user_id, to_user_id, message, from_name, to_name FROM ilchon_requests
       WHERE status = 'pending' AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))`
    )
    .get(userId, otherId, otherId, userId);
  if (req) {
    return {
      kind: 'requested',
      direction: req.from_user_id === userId ? 'sent' : 'received',
      requestId: req.id,
      message: req.message,
      fromName: req.from_name,
      toName: req.to_name,
    };
  }
  return { kind: 'none' };
}

function pendingRequestBetween(fromId, toId) {
  return (
    getDb()
      .prepare(
        `SELECT id FROM ilchon_requests WHERE status = 'pending' AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))`
      )
      .get(fromId, toId, toId, fromId) || null
  );
}

function createRequest(fromId, toId, { message, nameForOther, nameFromOther }) {
  const check = validateIlchonRequest({ message, nameForOther, nameFromOther });
  if (!check.ok) return { ok: false, error: check.error };
  if (fromId === toId) return { ok: false, error: '자기 자신에게는 일촌을 신청할 수 없습니다' };

  const db = getDb();
  const target = db.prepare('SELECT id FROM users WHERE id = ?').get(toId);
  if (!target) return { ok: false, error: '사용자를 찾을 수 없습니다' };

  try {
    return transaction(() => {
      if (db.prepare('SELECT id FROM ilchons WHERE user_id = ? AND partner_id = ?').get(fromId, toId)) {
        return { ok: false, error: '이미 일촌으로 맺어진 사이입니다' };
      }
      const clash = pendingRequestBetween(fromId, toId);
      if (clash) {
        return { ok: false, error: '이미 일촌 신청이 오간 상태입니다(대기 중인 신청이 있습니다)' };
      }
      db.prepare(
        `INSERT INTO ilchon_requests (from_user_id, to_user_id, message, from_name, to_name, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?)`
      ).run(fromId, toId, check.value.message, check.value.nameForOther, check.value.nameFromOther, new Date().toISOString());
      return { ok: true };
    });
  } catch (err) {
    if (String(err && err.message).includes('UNIQUE')) {
      return { ok: false, error: '이미 일촌 신청을 보냈습니다' };
    }
    throw err;
  }
}

function listIncoming(userId) {
  const rows = getDb()
    .prepare(
      `SELECT r.id, r.message, r.from_name, r.to_name, r.created_at,
              u.username AS from_username, u.nickname AS from_nickname
       FROM ilchon_requests r JOIN users u ON u.id = r.from_user_id
       WHERE r.to_user_id = ? AND r.status = 'pending' ORDER BY r.id DESC`
    )
    .all(userId);
  return rows.map((r) => ({
    id: r.id,
    message: r.message,
    nameFromSender: r.from_name,
    nameForSender: r.to_name,
    createdAt: kstDateTime(r.created_at),
    fromUsername: r.from_username,
    fromNickname: r.from_nickname,
  }));
}

function listOutgoing(userId) {
  const rows = getDb()
    .prepare(
      `SELECT r.id, r.message, r.from_name, r.to_name, r.created_at,
              u.username AS to_username, u.nickname AS to_nickname
       FROM ilchon_requests r JOIN users u ON u.id = r.to_user_id
       WHERE r.from_user_id = ? AND r.status = 'pending' ORDER BY r.id DESC`
    )
    .all(userId);
  return rows.map((r) => ({
    id: r.id,
    message: r.message,
    nameFromSender: r.from_name,
    nameForSender: r.to_name,
    createdAt: kstDateTime(r.created_at),
    toUsername: r.to_username,
    toNickname: r.to_nickname,
  }));
}

function listIlchons(userId) {
  const rows = getDb()
    .prepare(
      `SELECT i.my_name, i.created_at, u.id AS partner_id, u.username, u.nickname
       FROM ilchons i JOIN users u ON u.id = i.partner_id
       WHERE i.user_id = ? ORDER BY i.id ASC`
    )
    .all(userId);
  return rows.map((r) => ({
    username: r.username,
    nickname: r.nickname,
    myName: r.my_name,
    since: kstDateLabel(r.created_at),
  }));
}

function countIncoming(userId) {
  return Number(
    getDb().prepare("SELECT COUNT(*) AS c FROM ilchon_requests WHERE to_user_id = ? AND status = 'pending'").get(userId).c
  );
}

function acceptRequest(requestId, userId) {
  const db = getDb();
  try {
    return transaction(() => {
      const req = db.prepare('SELECT id, from_user_id, to_user_id, status FROM ilchon_requests WHERE id = ?').get(requestId);
      if (!req) return { ok: false, error: '일촌 신청을 찾을 수 없습니다', status: 404 };
      if (req.to_user_id !== userId) return { ok: false, error: '자기가 받은 신청만 처리할 수 있습니다', status: 403 };
      if (req.status !== 'pending') return { ok: false, error: '이미 처리된 신청입니다', status: 409 };

      const stamp = new Date().toISOString();
      const row = db.prepare('SELECT from_name, to_name FROM ilchon_requests WHERE id = ?').get(requestId);
      db.prepare("UPDATE ilchon_requests SET status = 'accepted', decided_at = ? WHERE id = ? AND status = 'pending'").run(stamp, requestId);
      db.prepare('INSERT INTO ilchons (user_id, partner_id, my_name, created_at) VALUES (?, ?, ?, ?)').run(
        req.from_user_id,
        req.to_user_id,
        row.to_name,
        stamp
      );
      db.prepare('INSERT INTO ilchons (user_id, partner_id, my_name, created_at) VALUES (?, ?, ?, ?)').run(
        req.to_user_id,
        req.from_user_id,
        row.from_name,
        stamp
      );
      return { ok: true };
    });
  } catch (err) {
    if (String(err && err.message).includes('UNIQUE')) {
      return { ok: false, error: '이미 일촌으로 맺어진 사이입니다', status: 409 };
    }
    throw err;
  }
}

function rejectRequest(requestId, userId) {
  const db = getDb();
  try {
    return transaction(() => {
      const req = db.prepare('SELECT id, to_user_id, status FROM ilchon_requests WHERE id = ?').get(requestId);
      if (!req) return { ok: false, error: '일촌 신청을 찾을 수 없습니다', status: 404 };
      if (req.to_user_id !== userId) return { ok: false, error: '자기가 받은 신청만 처리할 수 있습니다', status: 403 };
      if (req.status !== 'pending') return { ok: false, error: '이미 처리된 신청입니다', status: 409 };
      db.prepare("UPDATE ilchon_requests SET status = 'rejected', decided_at = ? WHERE id = ?").run(new Date().toISOString(), requestId);
      return { ok: true };
    });
  } catch (err) {
    if (String(err && err.message).includes('UNIQUE')) {
      return { ok: false, error: '이미 처리된 신청입니다', status: 409 };
    }
    throw err;
  }
}

module.exports = {
  isIlchon,
  relationshipState,
  createRequest,
  listIncoming,
  listOutgoing,
  listIlchons,
  countIncoming,
  acceptRequest,
  rejectRequest,
  pairKey,
};
