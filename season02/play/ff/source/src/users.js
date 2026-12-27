'use strict';
const { getDb } = require('./db');
const { hashPassword, verifyPassword, DUMMY_SALT } = require('./auth');
const { validateSignup } = require('./validate');
const { kstDate } = require('./time');

const DUMMY_HASH = require('./auth').hashPassword('control-dummy-password1').hash;
const USER_SELECT = `SELECT id, username, nickname, mood, mood_note, password_hash, password_salt FROM users`;

function findAuthUser(username) {
  return getDb().prepare(`${USER_SELECT} WHERE username = ?`).get(username) || null;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    mood: row.mood,
    moodNote: row.mood_note,
  };
}

function login(username, password) {
  const user = findAuthUser(typeof username === 'string' ? username.trim() : '');
  const salt = user ? user.password_salt : DUMMY_SALT;
  const hash = user ? user.password_hash : DUMMY_HASH;
  const ok = verifyPassword(typeof password === 'string' ? password : '', salt, hash);
  if (!user || !ok) return { ok: false, error: '아이디 또는 비밀번호가 올바르지 않습니다' };
  return { ok: true, user: publicUser(user) };
}

function signup({ username, password, passwordConfirm, nickname }) {
  const errors = validateSignup({ username, password, passwordConfirm, nickname });
  if (errors.length) return { ok: false, error: errors[0] };
  const name = username.trim();
  const nick = nickname.trim();
  if (findAuthUser(name)) return { ok: false, error: '이미 사용 중인 아이디입니다' };
  const { hash, salt } = hashPassword(password);
  let info;
  try {
    info = getDb()
      .prepare(
        `INSERT INTO users (username, password_hash, password_salt, nickname, mood, mood_note, profile_text, total_visits, today_visits, today_date, created_at)
         VALUES (?, ?, ?, ?, '평온', '', '안녕하세요!', 0, 0, '', ?)`
      )
      .run(name, hash, salt, nick, new Date().toISOString());
  } catch (err) {
    if (String(err && err.message).includes('UNIQUE')) return { ok: false, error: '이미 사용 중인 아이디입니다' };
    throw err;
  }
  const row = getDb()
    .prepare('SELECT id, username, nickname, mood, mood_note FROM users WHERE id = ?')
    .get(Number(info.lastInsertRowid));
  return { ok: true, user: publicUser(row) };
}

function getUserByUsername(username) {
  const row = getDb()
    .prepare('SELECT id, username, nickname, mood, mood_note, profile_text, total_visits, today_visits, today_date, created_at FROM users WHERE username = ?')
    .get(username);
  if (!row) return null;
  const today = kstDate();
  const todayVisits = row.today_date === today ? row.today_visits : 0;
  return {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    mood: row.mood,
    moodNote: row.mood_note,
    profileText: row.profile_text,
    totalVisits: row.total_visits,
    todayVisits,
    createdAt: row.created_at,
  };
}

module.exports = { login, signup, getUserByUsername, publicUser };
