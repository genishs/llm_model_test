const crypto = require('node:crypto');

const sessions = new Map();

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function comparePasswords(storedHash, password, salt) {
  const hash = hashPassword(password, salt);
  const buf1 = Buffer.from(storedHash, 'hex');
  const buf2 = Buffer.from(hash, 'hex');
  if (buf1.length !== buf2.length) {
    crypto.timingSafeEqual(buf2, buf2);
    return false;
  }
  return crypto.timingSafeEqual(buf1, buf2);
}

function generateSessionId() {
  return crypto.randomBytes(32).toString('hex');
}

function createSession(userId) {
  const sessionId = generateSessionId();
  sessions.set(sessionId, { userId, createdAt: Date.now() });
  return sessionId;
}

function getSession(sessionId) {
  return sessions.get(sessionId);
}

function destroySession(sessionId) {
  sessions.delete(sessionId);
}

module.exports = {
  hashPassword,
  generateSalt,
  comparePasswords,
  generateSessionId,
  createSession,
  getSession,
  destroySession
};
