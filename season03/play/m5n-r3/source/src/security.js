import crypto from 'node:crypto';

const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const keyLength = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, keyLength, scryptOptions).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  try {
    const actual = crypto.scryptSync(password, salt, keyLength, scryptOptions);
    const expected = Buffer.from(expectedHash, 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function createSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export const dummyCredentials = {
  salt: '0123456789abcdef0123456789abcdef',
  hash: crypto.scryptSync('dummy-password', '0123456789abcdef0123456789abcdef', keyLength, scryptOptions).toString('hex'),
};
