'use strict';

const crypto = require('crypto');

const COOKIE = 'hompy_session';

function issueToken() {
  return crypto.randomBytes(24).toString('hex'); // 192 bits
}

function getToken(cookieHeader) {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const p of parts) {
    const [k, ...v] = p.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

function setSessionToken(db, id) {
  // Rotate: invalidate old tokens for this user, create a fresh one.
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  const token = issueToken();
  db.prepare('INSERT INTO sessions (token, id, created) VALUES (?,?,?)').run(
    token, id, Date.now()
  );
  return token;
}

function loadUserId(db, token) {
  if (!token) return null;
  const row = db.prepare('SELECT id FROM sessions WHERE token = ?').get(token);
  return row ? row.id : null;
}

function destroySession(db, token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

module.exports = { COOKIE, issueToken, getToken, setSessionToken, loadUserId, destroySession };
