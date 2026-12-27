'use strict';

const crypto = require('node:crypto');

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };
const KEYLEN = 64;
const SALT_BYTES = 16;

function makeSalt() {
  return crypto.randomBytes(SALT_BYTES).toString('hex');
}

function hashPassword(password, saltHex) {
  return crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), KEYLEN, SCRYPT_OPTIONS);
}

// Returns { salt, hash } ready to store, computing the hash with the new salt.
function newPassword(password) {
  const salt = makeSalt();
  const hash = hashPassword(password, salt).toString('hex');
  return { salt, hash };
}

// Constant-time verification. Buffers are fixed length (KEYLEN) so timingSafeEqual is safe.
function verifyPassword(password, saltHex, hashHex) {
  const provided = hashPassword(password, saltHex);
  const expected = Buffer.from(hashHex, 'hex');
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

// Generate a server-side session id (>=128 bits of entropy).
function newSessionId() {
  return crypto.randomBytes(32).toString('hex');
}

// Perform login with constant-time behaviour whether or not the id exists.
// Returns the user id on success, otherwise null.
function attemptLogin(db, id, password) {
  const normalized = String(id || '').trim();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(normalized);

  let saltHex;
  let expectedHex;
  if (user) {
    saltHex = user.password_salt;
    expectedHex = user.password_hash;
  } else {
    // Do real work so response timing does not reveal whether the id exists.
    saltHex = makeSalt();
    expectedHex = hashPassword('', saltHex).toString('hex');
  }

  const ok = user && verifyPassword(String(password || ''), saltHex, expectedHex);
  return ok ? user.id : null;
}

module.exports = {
  newPassword,
  verifyPassword,
  newSessionId,
  attemptLogin,
};
