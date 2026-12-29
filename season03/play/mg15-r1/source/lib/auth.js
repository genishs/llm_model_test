'use strict';
const crypto = require('node:crypto');
const { SESSION_MAX_AGE } = require('./config');

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };
const DUMMY_SALT = Buffer.alloc(16, 0).toString('hex');
const DUMMY_HASH = crypto.scryptSync('dummy-password-0', DUMMY_SALT, 64, SCRYPT_OPTS);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT_OPTS).toString('hex');
  return { salt, hash };
}
function verifyPassword(password, salt, expectedHash) {
  const computed = crypto.scryptSync(password, salt, 64, SCRYPT_OPTS);
  let expected;
  try { expected = Buffer.from(expectedHash, 'hex'); } catch { expected = Buffer.alloc(64); }
  if (expected.length !== computed.length) {
    // Still do a comparison against dummy to keep timing uniform-ish.
    crypto.timingSafeEqual(computed, DUMMY_HASH);
    return false;
  }
  return crypto.timingSafeEqual(computed, expected);
}
function verifyAgainstDummy(password) {
  const computed = crypto.scryptSync(password, DUMMY_SALT, 64, SCRYPT_OPTS);
  crypto.timingSafeEqual(computed, DUMMY_HASH);
  return false;
}
function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE * 1000).toISOString();
  db.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, now.toISOString(), expiresAt);
  return token;
}
function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE id = ?').run(token);
}
function getSessionUser(db, token) {
  if (!token) return null;
  const row = db.prepare('SELECT s.id AS session_id, s.expires_at, u.id, u.username, u.nickname, u.mood, u.mood_text, u.profile_text, u.title, u.created_at, u.total, u.today, u.today_date FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(token);
    return null;
  }
  return row;
}
function sessionCookie(token) {
  return `session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE}`;
}
function clearSessionCookie() {
  return 'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
}
module.exports = { hashPassword, verifyPassword, verifyAgainstDummy, createSession, destroySession, getSessionUser, sessionCookie, clearSessionCookie };
