'use strict';

const crypto = require('node:crypto');

// 사용자별 솔트 + scrypt(느린 해시). 원문·빠른 해시는 저장하지 않는다.
const SCRYPT_KEYLEN = 64;
const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_PASSWORD = 'timing-equalizer-password';
const DUMMY_HASH = crypto.scryptSync(DUMMY_PASSWORD, DUMMY_SALT, SCRYPT_KEYLEN);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return { hash, salt };
}

// 상수 시간 비교
function verifyPassword(password, hashHex, saltHex) {
  const candidate = crypto.scryptSync(password, saltHex, SCRYPT_KEYLEN);
  const expected = Buffer.from(hashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

// 아이디가 없을 때도 같은 비용의 해시를 계산해 응답 시간 차이를 없앤다.
function verifyPasswordDummy(password) {
  const candidate = crypto.scryptSync(password, DUMMY_SALT, SCRYPT_KEYLEN);
  crypto.timingSafeEqual(candidate, DUMMY_HASH);
  return false;
}

// ── 세션(서버 메모리) ────────────────────────────────────────────
// 세션 값은 서버가 발급한 무작위 128비트 값. 로그인 성공 때마다 새로 발급한다.
const sessions = new Map(); // sid -> { userId, username, nickname, createdAt }

function createSession(user) {
  const sid = crypto.randomBytes(16).toString('hex');
  sessions.set(sid, {
    userId: user.id,
    username: user.username,
    nickname: user.nickname,
    createdAt: new Date().toISOString(),
  });
  return sid;
}

function getSession(sid) {
  if (!sid || typeof sid !== 'string' || !/^[0-9a-f]{32}$/.test(sid)) return null;
  return sessions.get(sid) || null;
}

function destroySession(sid) {
  if (sid) sessions.delete(sid);
}

module.exports = {
  hashPassword,
  verifyPassword,
  verifyPasswordDummy,
  createSession,
  getSession,
  destroySession,
};