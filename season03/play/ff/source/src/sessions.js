'use strict';

const crypto = require('node:crypto');
const config = require('./config');
const { getDb } = require('./db');

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function createSession(userId) {
  const token = newToken();
  const expires = Date.now() + config.sessionTtlMs;
  getDb().prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  return { token, expires };
}

function getSession(token) {
  if (typeof token !== 'string' || token.length < 32) return null;
  const row = getDb().prepare('SELECT token, user_id, expires_at FROM sessions WHERE token = ?').get(token);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    destroySession(token);
    return null;
  }
  return { userId: row.user_id, token };
}

function destroySession(token) {
  if (typeof token !== 'string' || !token) return;
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function sessionCookie(token, maxAgeSeconds) {
  const parts = [
    `${config.cookieName}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
  ];
  if (maxAgeSeconds !== undefined) parts.push(`Max-Age=${maxAgeSeconds}`);
  else parts.push('Max-Age=' + Math.floor(config.sessionTtlMs / 1000));
  return parts.join('; ');
}

function clearSessionCookie() {
  return `${config.cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

function currentUserFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const session = getSession(cookies[config.cookieName]);
  if (!session) return null;
  const user = getDb()
    .prepare('SELECT id, username, nickname, mood, mood_note, profile_text, hompy_title, total_visits, created_at FROM users WHERE id = ?')
    .get(session.userId);
  if (!user) return null;
  return { ...user, sessionToken: session.token };
}

module.exports = { createSession, getSession, destroySession, sessionCookie, clearSessionCookie, parseCookies, currentUserFromRequest };
