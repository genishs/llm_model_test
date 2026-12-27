'use strict';

const crypto = require('crypto');

const SCRYPT_PARAMS = { cost: 16384, blockSize: 8, keylen: 64 }; // N=2^14
const SALT_LEN = 16;
const SESSION_TOKEN_BYTES = 24; // 192비트 (128 이상 요구)
const COMMON_FAIL = '아이디 또는 비밀번호가 올바르지 않습니다';

function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_LEN).toString('hex');
  const hash = crypto.scryptSync(password, salt, SCRYPT_PARAMS.keylen, SCRYPT_PARAMS).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, hash, salt) {
  const candidate = crypto.scryptSync(password, salt, SCRYPT_PARAMS.keylen).toString('hex');
  const a = Buffer.from(candidate);
  const b = Buffer.from(hash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function newSessionToken() {
  return crypto.randomBytes(SESSION_TOKEN_BYTES).toString('hex');
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function resolveUser(db, userId) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

// 로그인: 없는 아이디일 때도 동일한 해시 계산+비교를 거쳐 응답 시간 차리를 숨긴다.
function login(db, userId, password) {
  const user = resolveUser(db, userId);
  let hash;
  let salt;
  if (!user) {
    const fallback = hashPassword('x'); // 상수 시간 확보를 위한 더미 연산
    hash = fallback.hash; salt = fallback.salt;
  } else {
    hash = user.password_hash; salt = user.salt;
  }
  const ok = verifyPassword(password, hash, salt);
  if (!ok) return null;
  return user;
}

module.exports = {
  hashPassword, verifyPassword, login, newSessionToken,
  parseCookies, resolveUser, COMMON_FAIL,
  SESSION_COOKIE: 'minijworld_session',
};
