'use strict';
const { db } = require('./db');
const { randomToken, nowIso } = require('./util');
const { verifyPassword, verifyPasswordMissing } = require('./hash');

const COOKIE = 'sid';

function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

// --- Signup / login / logout ---
function signup({ id, password, nickname }) {
  const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (exists) return { error: '이미 사용 중인 아이디입니다' };
  const { salt, hash } = require('./hash').makePassword(password);
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  try {
    db.prepare(
      `INSERT INTO users
         (id, nickname, password_hash, password_salt, profile_title, mood, mood_text, profile_text, created_at, total_visitors, signup_seq)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    ).run(id, nickname, hash, salt, `${nickname}님의 미니홈피`, '평온', '', '안녕하세요!', nowIso(), 0, count + 1);
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
      return { error: '이미 사용 중인 아이디입니다' };
    }
    throw e;
  }
  return { ok: true, user: getUserById(id) };
}

// Login: constant-time verify for both existing and missing ids.
// On success, creates a brand-new session token (fixation defence) and
// returns cookie metadata. Never reveals whether the id exists.
function login(id, password) {
  const user = getUserById(id);
  let ok;
  if (user) {
    ok = verifyPassword(password, user.password_salt, user.password_hash);
  } else {
    ok = verifyPasswordMissing(password);
  }
  if (!ok) return { error: '아이디 또는 비밀번호가 올바르지 않습니다' };

  // user may have been null in the missing branch; re-fetch (exists, verified).
  const row = getUserById(id);
  const res = createSession(row.id);
  return { ok: true, user: row, cookie: res.cookie };
}

function createSession(userId) {
  const token = randomToken(32);
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)')
    .run(token, userId, nowIso());
  return {
    token,
    cookie: { name: COOKIE, value: token, maxAge: 60 * 60 * 24 * 14, httpOnly: true, sameSite: 'Lax', path: '/' },
  };
}

// Invalidate every session for a user (logout), returns cookie to clear.
function destroyUserSessions(userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  return { name: COOKIE, value: '', maxAge: 0, path: '/' };
}

// Resolve the currently logged-in user from a Cookie header.
function currentUser(cookieHeader) {
  const token = parseCookie(cookieHeader)[COOKIE];
  if (!token) return null;
  const row = db.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
  ).get(token);
  if (!row) return null;
  // Touch session activity implicitly by leaving it; no extra query.
  return row;
}

function parseCookie(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k && !(k in out)) out[k] = decodeURIComponent(v);
  }
  return out;
}

function serialize(cookie) {
  if (!cookie) return '';
  const parts = [`${cookie.name}=${cookie.value}`];
  if (cookie.maxAge !== undefined) parts.push(`Max-Age=${cookie.maxAge}`);
  parts.push('HttpOnly');
  parts.push('SameSite=Lax');
  parts.push('Path=' + (cookie.path || '/'));
  return parts.join('; ');
}

module.exports = {
  COOKIE,
  getUserById,
  signup,
  login,
  createSession,
  destroyUserSessions,
  currentUser,
  parseCookie,
  serialize,
};
