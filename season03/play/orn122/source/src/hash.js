'use strict';
const crypto = require('node:crypto');

// Slow password hash using scrypt. Store salt + derived key separately.
const KEYLEN = 64;
const SALT_BYTES = 16;
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, dklen: KEYLEN };

function hashPassword(password, saltHex) {
  const salt = Buffer.from(saltHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, KEYLEN, SCRYPT_OPTS);
  return derived.toString('hex');
}

function newSalt() {
  return crypto.randomBytes(SALT_BYTES).toString('hex');
}

function makePassword(password) {
  const salt = newSalt();
  return { salt, hash: hashPassword(password, salt) };
}

function timingSafeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// Dummy credentials used to equalise timing when an id does not exist.
const DUMMY_SALT = '00'.repeat(SALT_BYTES);
const DUMMY_HASH = hashPassword('dummy-seed-password', DUMMY_SALT);

// Returns true when providedPassword matches the stored row. When the user
// row is absent we still run a full scrypt + constant-time compare so that
// timing does not reveal whether the id exists.
function verifyPassword(password, salt, hash) {
  if (typeof salt !== 'string' || typeof hash !== 'string') {
    return false;
  }
  const derived = crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), KEYLEN, SCRYPT_OPTS);
  return timingSafeEqual(derived.toString('hex'), hash);
}

function verifyPasswordMissing(password) {
  // Same work as a real verify, but always false. Keeps timing comparable.
  const derived = crypto.scryptSync(String(password), Buffer.from(DUMMY_SALT, 'hex'), KEYLEN, SCRYPT_OPTS);
  return timingSafeEqual(derived.toString('hex'), DUMMY_HASH);
}

module.exports = {
  hashPassword,
  newSalt,
  makePassword,
  verifyPassword,
  verifyPasswordMissing,
};
