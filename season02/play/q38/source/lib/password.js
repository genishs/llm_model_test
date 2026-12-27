'use strict';

const crypto = require('crypto');

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

// 사용자별 솔트 + scrypt 로 해시. 반환: { hash, salt } (hex)
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32, SCRYPT_OPTS).toString('hex');
  return { hash, salt };
}

// 상수 시간 비교. salt 가 없으면 더미 해시로 같은 경로를 지나게 한다.
function verifyPassword(password, hash, salt) {
  let candidateHash;
  if (salt) {
    candidateHash = crypto.scryptSync(password, salt, 32, SCRYPT_OPTS).toString('hex');
  }
  // salt 가 없거나 해시가 비어 있으면 더미 해시를 계산해 시간 차이를 없앤다.
  if (!hash) {
    const dummySalt = '00000000000000000000000000000000';
    const dummyHash = crypto.scryptSync(password, dummySalt, 32, SCRYPT_OPTS).toString('hex');
    safeEqual(dummyHash, dummyHash);
    return false;
  }
  if (!candidateHash) {
    // salt 부재: 더미 경로
    const dummySalt = '00000000000000000000000000000000';
    crypto.scryptSync(password, dummySalt, 32, SCRYPT_OPTS);
    return false;
  }
  return safeEqual(candidateHash, hash);
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'hex');
  const bufB = Buffer.from(String(b), 'hex');
  if (bufA.length !== bufB.length) {
    // 길이 다르면 false. 그래도 해시 연산은 이미 끝남.
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = { hashPassword, verifyPassword };
