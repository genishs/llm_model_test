'use strict';
const { normalizeVisibility } = require('./db');

const USERNAME_RE = /^[a-z0-9_]{4,16}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

function validateSignup({ username, password, passwordConfirm, nickname }) {
  const errors = [];
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    errors.push('아이디는 소문자·숫자·밑줄로 4~16자여야 합니다');
  }
  if (typeof password !== 'string' || !PASSWORD_RE.test(password) || password.length > 72) {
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

function validateGuestbookBody(body) {
  if (typeof body !== 'string' || body.trim().length === 0) {
    return { ok: false, error: '방명록 내용을 입력해 주세요' };
  }
  if (body.length > 500) {
    return { ok: false, error: '방명록은 500자까지 작성할 수 있습니다' };
  }
  return { ok: true, value: body };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateDiary({ date, title, body, visibility }) {
  const d = typeof date === 'string' ? date.trim() : '';
  if (!DATE_RE.test(d)) return { ok: false, error: '날짜 형식이 올바르지 않습니다' };
  const t = typeof title === 'string' ? title.trim() : '';
  if (t.length < 1 || t.length > 50) return { ok: false, error: '제목은 1~50자여야 합니다' };
  const b = typeof body === 'string' ? body : '';
  if (b.trim().length < 1) return { ok: false, error: '본문을 입력해 주세요' };
  if (b.length > 5000) return { ok: false, error: '본문은 5,000자까지 작성할 수 있습니다' };
  const vis = normalizeVisibility(visibility === undefined || visibility === null || visibility === '' ? 'public' : visibility);
  if (!vis) return { ok: false, error: '공개 범위는 전체·일촌·비공개 중 하나여야 합니다' };
  return { ok: true, value: { date: d, title: t, body: b, visibility: vis } };
}

const ILCHON_NAME_MAX = 10;

function validateIlchonName(value, label) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (v.length < 1 || v.length > ILCHON_NAME_MAX) return { ok: false, error: `${label}은(는) 1~${ILCHON_NAME_MAX}자여야 합니다` };
  return { ok: true, value: v };
}

function validateIlchonRequest({ message, nameForOther, nameFromOther }) {
  const msg = typeof message === 'string' ? message.trim() : '';
  if (msg.length > 100) return { ok: false, error: '신청 메시지는 100자까지 적을 수 있습니다' };
  const a = validateIlchonName(nameForOther, '내가 상대를 부를 이름');
  if (!a.ok) return a;
  const b = validateIlchonName(nameFromOther, '상대가 나를 부를 이름');
  if (!b.ok) return b;
  return { ok: true, value: { message: msg, nameForOther: a.value, nameFromOther: b.value } };
}

function validateBoard({ title, body }) {
  const t = typeof title === 'string' ? title.trim() : '';
  if (t.length < 1 || t.length > 50) return { ok: false, error: '제목은 1~50자여야 합니다' };
  const b = typeof body === 'string' ? body : '';
  if (b.trim().length < 1) return { ok: false, error: '본문을 입력해 주세요' };
  if (b.length > 3000) return { ok: false, error: '본문은 3,000자까지 작성할 수 있습니다' };
  return { ok: true, value: { title: t, body: b } };
}

function validatePhotoTitle(title) {
  const t = typeof title === 'string' ? title.trim() : '';
  if (t.length < 1 || t.length > 30) return { ok: false, error: '사진 제목은 1~30자여야 합니다' };
  return { ok: true, value: t };
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);const MAX_PHOTO_BYTES = 204800;

function detectImageType(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_MAGIC)) return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  return null;
}

module.exports = {
  validateSignup,
  validateGuestbookBody,
  validateDiary,
  validateBoard,
  validatePhotoTitle,
  validateIlchonRequest,
  detectImageType,
  MAX_PHOTO_BYTES,
  USERNAME_RE,
  PASSWORD_RE,
};
