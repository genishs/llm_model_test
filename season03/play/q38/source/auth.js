'use strict';
const crypto = require('node:crypto');

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

function hashPassword(password, saltHex) {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 32, SCRYPT_PARAMS).toString('hex');
}

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

// 아이디가 없어도 같은 경로(더미 해시 계산 + 상수시간 비교)를 거쳐 시간 차를 없앤다.
const DUMMY_SALT = '00'.repeat(16);

function verifyPassword(password, record) {
  if (record && record.password_salt && record.password_hash) {
    const candidate = hashPassword(password, record.password_salt);
    return safeEqualHex(candidate, record.password_hash);
  }
  hashPassword(password, DUMMY_SALT);
  return safeEqualHex('0'.repeat(64), '1'.repeat(64));
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

const sessions = new Map();

function newSessionId() {
  return crypto.randomBytes(32).toString('hex');
}

function createSession(userId) {
  const sid = newSessionId();
  sessions.set(sid, { userId, createdAt: Date.now() });
  return sid;
}

function destroySession(sid) {
  if (sid) sessions.delete(sid);
}

function getSession(sid) {
  if (!sid) return null;
  return sessions.get(sid) || null;
}

module.exports = { hashPassword, makeSalt, verifyPassword, createSession, destroySession, getSession };
