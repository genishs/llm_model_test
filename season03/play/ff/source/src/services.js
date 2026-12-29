'use strict';

const { getDb } = require('./db');
const { hashPassword, verifyPassword, validateSignup } = require('./auth');
const { createSession, destroySession } = require('./sessions');
const { getUserByUsername, getCredentialsByUsername } = require('./store');

const GENERIC_LOGIN_ERROR = '아이디 또는 비밀번호가 올바르지 않습니다';
const DUMMY_HASH_PAIR = hashPassword('dummy-password-for-timing');

function signup({ username, password, passwordConfirm, nickname }) {
  const errors = validateSignup({ username, password, passwordConfirm, nickname });
  if (errors.length) return { ok: false, error: errors[0] };
  const exists = getDb().prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) return { ok: false, error: '이미 사용 중인 아이디입니다' };
  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO users (username, nickname, password_hash, salt, mood, mood_note, profile_text, hompy_title, total_visits, created_at)
       VALUES (?, ?, ?, ?, '평온', '', '안녕하세요!', ?, 0, ?)`
    )
    .run(username, nickname.trim(), hash, salt, `${nickname.trim()}님의 미니홈피`, now);
  const created = getUserByUsername(username);
  const session = createSession(created.id);
  return { ok: true, user: created, session: { token: session.token, expires: session.expires } };
}

function login({ username, password }) {
  const candidateName = typeof username === 'string' ? username.trim() : '';
  const cred = candidateName ? getCredentialsByUsername(candidateName) : null;
  const storedHash = cred ? cred.password_hash : DUMMY_HASH_PAIR.hash;
  const storedSalt = cred ? cred.salt : DUMMY_HASH_PAIR.salt;
  const valid = verifyPassword(password || '', storedHash, storedSalt);
  if (!cred || !valid) {
    return { ok: false, error: GENERIC_LOGIN_ERROR };
  }
  const session = createSession(cred.id);
  return { ok: true, user: getUserByUsername(cred.username), session: { token: session.token, expires: session.expires } };
}

function logout(token) {
  destroySession(token);
  return { ok: true };
}

module.exports = { signup, login, logout, GENERIC_LOGIN_ERROR };
