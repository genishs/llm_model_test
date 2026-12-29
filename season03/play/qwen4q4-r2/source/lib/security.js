'use strict';

const crypto = require('node:crypto');

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };
const KEYLEN = 64;

// 아이디가 없을 때도 같은 비용의 연산을 거쳐 응답 시간 차이를 막는다.
const DUMMY_SALT = crypto.randomBytes(16);
const DUMMY_HASH = crypto.scryptSync('timing-equalizer-dummy', DUMMY_SALT, KEYLEN, SCRYPT_OPTS);
const DUMMY_COMPARE = crypto.scryptSync('timing-equalizer-dummy2', DUMMY_SALT, KEYLEN, SCRYPT_OPTS);

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, KEYLEN, SCRYPT_OPTS);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

function verifyPassword(password, saltHex, hashHex) {
  const calc = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), KEYLEN, SCRYPT_OPTS);
  const expected = Buffer.from(hashHex, 'hex');
  return calc.length === expected.length && crypto.timingSafeEqual(calc, expected);
}

// user 가 없어도 동일 시간의 연산을 수행한 뒤 false.
function verifyLoginPassword(password, user) {
  if (!user) {
    crypto.scryptSync(String(password), DUMMY_SALT, KEYLEN, SCRYPT_OPTS);
    crypto.timingSafeEqual(DUMMY_HASH, DUMMY_COMPARE);
    return false;
  }
  return verifyPassword(password, user.salt, user.password_hash);
}

// 세션 토큰: 서버가 발급하는 256비트 무작위 값. DB에는 해시만 저장한다.
function newSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function sessionTokenHash(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function parseCookies(header) {
  const out = Object.create(null);
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (name) out[name] = decodeURIComponent(value);
  }
  return out;
}

module.exports = {
  hashPassword,
  verifyPassword,
  verifyLoginPassword,
  newSessionToken,
  sessionTokenHash,
  parseCookies,
};