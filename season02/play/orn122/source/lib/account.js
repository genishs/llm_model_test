'use strict';

const auth = require('./auth');
const util = require('./util');

const ID_RE = /^[a-z0-9_]{4,16}$/;
const PW_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const NICK_RE = /^[^\s]{2,10}$/;

// Validate and create a new account. On success returns { id }; on failure
// returns { error } with a Korean message. Never throws for bad input.
function signup(db, input) {
  const id = String(input.id || '').trim();
  const password = String(input.password || '');
  const confirm = String(input.password_confirm != null ? input.password_confirm : input.confirm || '');
  const nickname = String(input.nickname || '');

  if (!ID_RE.test(id)) return { error: '아이디는 소문자·숫자·밑줄로 4~16자여야 합니다.' };
  if (!PW_RE.test(password)) return { error: '비밀번호는 8자 이상이며 영문과 숫자를 각 1개 이상 포함해야 합니다.' };
  if (password !== confirm) return { error: '비밀번호 확인이 일치하지 않습니다.' };
  if (!NICK_RE.test(nickname)) return { error: '닉네임은 2~10자(공백 불가)여야 합니다.' };

  const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(id);
  if (exists) return { error: '이미 사용 중인 아이디입니다.' };

  const cred = auth.newPassword(password);
  const now = util.formatDateTime(new Date());
  db.prepare(
    'INSERT INTO users (id, password_hash, password_salt, nickname, title, mood, mood_text, profile_text, created_at, today_visitors, total_visitors) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)'
  ).run(id, cred.hash, cred.salt, nickname, `${nickname}님의 미니홈피`, '평온', '', '안녕하세요!', now);
  return { id };
}

module.exports = { signup, ID_RE, PW_RE, NICK_RE };
