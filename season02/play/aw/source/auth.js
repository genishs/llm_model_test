const crypto = require('crypto');

const SALT_LENGTH = 32;
const HASH_LENGTH = 64;
const SESSION_LENGTH = 32;

function generateSalt() {
  return crypto.randomBytes(SALT_LENGTH).toString('hex');
}

function generateSessionId() {
  return crypto.randomBytes(SESSION_LENGTH).toString('hex');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, HASH_LENGTH).toString('hex');
}

function verifyPassword(password, salt, hash) {
  const computedHash = hashPassword(password, salt);
  return timingSafeEqual(computedHash, hash);
}

function timingSafeEqual(a, b) {
  if (typeof a === 'string') a = Buffer.from(a, 'hex');
  if (typeof b === 'string') b = Buffer.from(b, 'hex');
  
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function createSession(userId, res) {
  const sessionId = generateSessionId();
  const expires = new Date();
  expires.setHours(expires.getHours() + 24);
  
  res.setHeader('Set-Cookie', [
    `session_id=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Expires=${expires.toUTCString()}`,
    `user_id=${userId}; HttpOnly; SameSite=Lax; Path=/; Expires=${expires.toUTCString()}`
  ]);
  
  return sessionId;
}

function getSessionId(req) {
  const cookies = req.headers.cookie;
  if (!cookies) return null;
  
  const cookieObj = {};
  cookies.split(';').forEach(cookie => {
    const parts = cookie.split('=').map(s => s.trim());
    if (parts.length === 2) {
      cookieObj[parts[0]] = parts[1];
    }
  });
  
  return cookieObj.session_id || null;
}

function getUserId(req) {
  const cookies = req.headers.cookie;
  if (!cookies) return null;
  
  const cookieObj = {};
  cookies.split(';').forEach(cookie => {
    const parts = cookie.split('=').map(s => s.trim());
    if (parts.length === 2) {
      cookieObj[parts[0]] = parts[1];
    }
  });
  
  return cookieObj.user_id || null;
}

function clearSession(res) {
  res.setHeader('Set-Cookie', [
    'session_id=; HttpOnly; SameSite=Lax; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0',
    'user_id=; HttpOnly; SameSite=Lax; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0'
  ]);
}

module.exports = {
  generateSalt,
  generateSessionId,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionId,
  getUserId,
  clearSession
};
