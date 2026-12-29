const crypto = require('crypto');

function generateSessionId() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, hash, salt) {
  const computed = hashPassword(password, salt);
  return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(hash, 'hex'));
}

function createSessionCookie(sessionId) {
  return `session=${sessionId}; HttpOnly; SameSite=Lax; Path=/`;
}

function logoutCookie() {
  return `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

module.exports = {
  generateSessionId,
  hashPassword,
  verifyPassword,
  createSessionCookie,
  logoutCookie
};
