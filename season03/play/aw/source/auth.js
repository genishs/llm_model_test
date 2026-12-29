const crypto = require('crypto');

function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function comparePasswords(inputPassword, storedHash, salt) {
  const inputHash = crypto.pbkdf2Sync(inputPassword, salt, 100000, 32, 'sha256').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(inputHash, 'hex'), Buffer.from(storedHash, 'hex'));
}

function createSession(db, userId) {
  const token = generateSessionToken();
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, createdAt, expiresAt);
  return token;
}

function validateSession(db, token) {
  const now = new Date().toISOString();
  const session = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ? AND expires_at >= ?').get(token, now);
  if (!session) return null;
  return session.user_id;
}

function destroySession(db, token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function getKoreaDate() {
  const now = new Date();
  const seoulOffset = 9 * 60;
  const koreaTime = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + seoulOffset * 60000);
  const y = koreaTime.getFullYear();
  const m = String(koreaTime.getMonth() + 1).padStart(2, '0');
  const d = String(koreaTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getKoreaDateTime() {
  const now = new Date();
  const seoulOffset = 9 * 60;
  const koreaTime = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + seoulOffset * 60000);
  const y = koreaTime.getFullYear();
  const m = String(koreaTime.getMonth() + 1).padStart(2, '0');
  const d = String(koreaTime.getDate()).padStart(2, '0');
  const hh = String(koreaTime.getHours()).padStart(2, '0');
  const mm = String(koreaTime.getMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm}`;
}

module.exports = { generateSessionToken, comparePasswords, createSession, validateSession, destroySession, getKoreaDate, getKoreaDateTime };
