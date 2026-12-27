'use strict';

const crypto = require('crypto');
const db = require('./db');

const COOKIE_NAME = 'miniworld_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7일

function newToken() {
  return crypto.randomBytes(32).toString('hex'); // 256비트
}

// 새 세션 발급. 기존 token 이 주어지면 폐기 후 재발급(세션 고정 공격 방지).
function createSession(userId, oldToken) {
  const d = db.get();
  if (oldToken) {
    d.prepare('DELETE FROM sessions WHERE token = ?').run(oldToken);
  }
  const token = newToken();
  d.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)')
    .run(token, userId, Date.now());
  return token;
}

// 쿠키에서 세션 -> user row (없으면 null)
function getUser(req) {
  const token = getToken(req);
  if (!token) return null;
  const d = db.get();
  const sess = d.prepare(
    'SELECT s.user_id, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'
  ).get(token);
  if (!sess) return null;
  return sess;
}

function destroySession(token) {
  if (!token) return;
  db.get().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function getToken(req) {
  const cookie = parseCookies(req.headers.cookie || '');
  return cookie[COOKIE_NAME] || null;
}

function setCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}`
  );
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function parseCookies(str) {
  const out = {};
  for (const part of str.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

module.exports = {
  COOKIE_NAME, createSession, getUser, destroySession,
  getToken, setCookie, clearCookie
};
