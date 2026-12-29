'use strict';

const crypto = require('crypto');

// Password hashing: per-user salt + slow hash (scrypt).
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { password: hash, salt };
}

// Constant-time comparison of two buffers/buffers-like values.
function safeEqual(a, b) {
  const bufA = Buffer.isBuffer(a) ? a : Buffer.from(String(a));
  const bufB = Buffer.isBuffer(b) ? b : Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    // Compare against a dummy of matching length so timing does not leak the
    // length of the real digest.
    crypto.timingSafeEqual(bufA, Buffer.alloc(bufA.length, 0));
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

// Verify a password against a stored hex digest + salt. Always runs scrypt
// with the digest length derived from `expectHex` so that the time spent does
// not reveal whether the username exists. Returns true only on a constant-time
// match.
function verifyPassword(password, salt, expectHex) {
  const expected = Buffer.from(expectHex, 'hex');
  const derived = crypto.scryptSync(password, salt, expected.length);
  return safeEqual(derived, expected);
}

module.exports = { hashPassword, verifyPassword, safeEqual };
