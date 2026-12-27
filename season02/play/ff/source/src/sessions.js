'use strict';
const crypto = require('node:crypto');
const { getDb } = require('./db');
const { SESSION_COOKIE } = require('./config');

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  getDb()
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(hashToken(token), userId, new Date(now).toISOString(), new Date(now + SESSION_TTL_MS).toISOString());
  return token;
}

function destroySession(token) {
  if (!token) return;
  getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

function getSessionUser(token) {
  if (!token) return null;
  const row = getDb()
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.id, u.username, u.nickname, u.mood, u.mood_note, u.profile_text, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`
    )
    .get(hashToken(token));
  if (!row) return null;
  if (Date.parse(row.expires_at) < Date.now()) {
    destroySession(token);
    return null;
  }
  return { id: row.id, username: row.username, nickname: row.nickname, mood: row.mood, moodNote: row.mood_note, profileText: row.profile_text, createdAt: row.created_at };
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function readSessionToken(req) {
  return parseCookies(req)[SESSION_COOKIE] || null;
}

function sessionCookieHeaders(token, maxAgeSeconds) {
  const attrs = [
    `${SESSION_COOKIE}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
  ];
  if (maxAgeSeconds !== undefined) attrs.push(`Max-Age=${maxAgeSeconds}`);
  return ['Set-Cookie', attrs.join('; ')];
}

module.exports = { createSession, destroySession, getSessionUser, readSessionToken, sessionCookieHeaders };
