'use strict';

const crypto = require('node:crypto');
const config = require('./config');

const USERNAME_RE = /^[a-z0-9_]{4,16}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

function hashPassword(password, salt) {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, useSalt, config.scryptKeylen);
  return { hash: derived.toString('hex'), salt: useSalt };
}

function verifyPassword(password, storedHash, salt) {
  let candidate;
  try {
    candidate = crypto.scryptSync(password || '', salt, config.scryptKeylen);
  } catch {
    candidate = Buffer.alloc(config.scryptKeylen);
  }
  let stored;
  try {
    stored = Buffer.from(storedHash, 'hex');
  } catch {
    stored = Buffer.alloc(config.scryptKeylen);
  }
  if (stored.length !== candidate.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, stored);
}

function validateSignup({ username, password, passwordConfirm, nickname }) {
  const errors = [];
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    errors.push('아이디는 소문자·숫자·밑줄로 4~16자여야 합니다');
  }
  if (typeof password !== 'string' || !PASSWORD_RE.test(password)) {
    errors.push('비밀번호는 8자 이상이며 영문과 숫자를 각각 1자 이상 포함해야 합니다');
  }
  if (password !== passwordConfirm) {
    errors.push('비밀번호 확인이 일치하지 않습니다');
  }
  const nick = typeof nickname === 'string' ? nickname.trim() : '';
  if (nick.length < 2 || nick.length > 10) {
    errors.push('닉네임은 2~10자여야 합니다');
  }
  return errors;
}

module.exports = { hashPassword, verifyPassword, validateSignup, USERNAME_RE, PASSWORD_RE };
