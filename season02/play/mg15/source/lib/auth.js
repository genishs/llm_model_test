const crypto = require('node:crypto');
const KEYLEN = 64;
function hashPassword(password, salt) { return crypto.scryptSync(password, salt, KEYLEN).toString('hex'); }
function makeCredentials(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
}
const DUMMY_SALT = '0'.repeat(32);
const DUMMY_HASH = Buffer.from(hashPassword('dummy-password-1', DUMMY_SALT), 'hex');
function verifyPassword(password, salt, hashHex) {
  let expected;
  try { expected = Buffer.from(hashHex, 'hex'); } catch { expected = Buffer.alloc(KEYLEN); }
  const actual = crypto.scryptSync(password, salt || DUMMY_SALT, KEYLEN);
  if (actual.length !== expected.length) { crypto.timingSafeEqual(actual, Buffer.alloc(KEYLEN)); return false; }
  return crypto.timingSafeEqual(actual, expected);
}
function verifyWithDummy(password) { const actual = crypto.scryptSync(password, DUMMY_SALT, KEYLEN); crypto.timingSafeEqual(actual, DUMMY_HASH); return false; }
function newSessionToken() { return crypto.randomBytes(32).toString('hex'); }
function hashToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
function parseCookies(req) {
  const out = {}; const h = req.headers.cookie || '';
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
function sessionCookie(token) { return `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}`; }
function clearCookie() { return 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'; }
function getSessionUser(db, req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const row = db.prepare('SELECT user_id FROM sessions WHERE token_hash = ?').get(hashToken(token));
  if (!row) return null;
  const user = db.prepare('SELECT id, username, nickname, mood, mood_text, profile_text, title, created_at, today_count, total_count FROM users WHERE id = ?').get(row.user_id);
  return user || null;
}
function createSession(db, userId) {
  const token = newSessionToken();
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)').run(hashToken(token), userId, new Date().toISOString());
  return token;
}
function destroySession(req) {
  const token = parseCookies(req).sid;
  if (token) return hashToken(token);
  return null;
}
module.exports = { hashPassword, makeCredentials, verifyPassword, verifyWithDummy, newSessionToken, hashToken, parseCookies, sessionCookie, clearCookie, getSessionUser, createSession, destroySession };
