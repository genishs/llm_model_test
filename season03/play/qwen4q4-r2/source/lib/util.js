'use strict';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function kst(date = new Date()) {
  return new Date(date.getTime() + KST_OFFSET_MS);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// 한국 시간 기준 YYYY.MM.DD
function formatKstDate(date) {
  const k = kst(date);
  return `${k.getUTCFullYear()}.${pad2(k.getUTCMonth() + 1)}.${pad2(k.getUTCDate())}`;
}

// 한국 시간 기준 YYYY.MM.DD HH:mm
function formatKstDateTime(date) {
  const k = kst(date);
  return `${formatKstDate(k)} ${pad2(k.getUTCHours())}:${pad2(k.getUTCMinutes())}`;
}

// 한국 시간 기준 날짜 키 (YYYY-MM-DD) — 방문자 TODAY 집계용
function kstDayKey(date) {
  const k = kst(date);
  return `${k.getUTCFullYear()}-${pad2(k.getUTCMonth() + 1)}-${pad2(k.getUTCDate())}`;
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function charCount(str) {
  return Array.from(String(str == null ? '' : str)).length;
}

function truncate(str, max) {
  const chars = Array.from(String(str == null ? '' : str));
  if (chars.length <= max) return chars.join('');
  return chars.slice(0, max).join('') + '…';
}

const USERNAME_RE = /^[a-z0-9_]{4,16}$/;

// 회원가입 입력 검증. 오류 문구(한국어 한 줄) 또는 null.
function validateSignup({ username, password, confirm, nickname }) {
  const u = String(username == null ? '' : username);
  const p = String(password == null ? '' : password);
  const c = String(confirm == null ? '' : confirm);
  const n = String(nickname == null ? '' : nickname).trim();

  if (!USERNAME_RE.test(u)) return '아이디는 소문자·숫자·밑줄만 사용해 4~16자로 정해 주세요';
  if (charCount(p) < 8 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) {
    return '비밀번호는 8자 이상이며 영문과 숫자를 각각 1자 이상 포함해야 합니다';
  }
  if (p !== c) return '비밀번호 확인이 일치하지 않습니다';
  if (charCount(n) < 2 || charCount(n) > 10) return '닉네임은 2~10자로 정해 주세요';
  return null;
}

// 방명록 내용 검증. 오류 문구 또는 null.
function validateGuestBody(raw) {
  const body = String(raw == null ? '' : raw).trim();
  if (body.length === 0) return '방명록 내용을 입력해 주세요';
  if (charCount(body) > 500) return '방명록은 500자 이내로 입력해 주세요';
  return null;
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

// 다이어리 날짜(YYYY-MM-DD) 검증. 오류 문구 또는 null.
function validateDayKey(raw) {
  const day = String(raw == null ? '' : raw).trim();
  if (!DAY_KEY_RE.test(day)) return '날짜 형식이 올바르지 않습니다';
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return '날짜 형식이 올바르지 않습니다';
  }
  return null;
}

function validateTitle(raw, max, label) {
  const title = String(raw == null ? '' : raw).trim();
  if (title.length === 0) return `${label} 제목을 입력해 주세요`;
  if (charCount(title) > max) return `${label} 제목은 ${max}자 이내로 입력해 주세요`;
  return null;
}

function validateBody(raw, max, label) {
  const body = String(raw == null ? '' : raw);
  if (body.trim().length === 0) return `${label} 내용을 입력해 주세요`;
  if (charCount(body.trim()) > max) return `${label} 내용은 ${formatNumber(max)}자 이내로 입력해 주세요`;
  return null;
}

// 다이어리 검증. { day, title, body } → 오류 문구 또는 null.
function validateDiary({ day, title, body }) {
  const dayError = validateDayKey(day);
  if (dayError) return dayError;
  return validateTitle(title, 50, '다이어리') || validateBody(body, 5000, '다이어리');
}

// 게시판 검증. { title, body } → 오류 문구 또는 null.
function validateBoard({ title, body }) {
  return validateTitle(title, 50, '게시판') || validateBody(body, 3000, '게시판');
}

// 사진 제목 검증.
function validatePhotoTitle(raw) {
  return validateTitle(raw, 30, '사진');
}

// 사진 댓글 검증.
function validateCommentBody(raw) {
  const body = String(raw == null ? '' : raw).trim();
  if (body.length === 0) return '댓글 내용을 입력해 주세요';
  if (charCount(body) > 100) return '댓글은 100자 이내로 입력해 주세요';
  return null;
}

// v3 — 오늘의 기분 8종, 다이어리 공개 범위 3종
const MOODS = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
const DIARY_VISIBILITIES = ['전체', '일촌', '비공개'];

// 프로필 수정 검증(v3 §D). { title, mood, profileText } → 오류 문구 또는 null.
function validateProfileEdit({ title, mood, profileText }) {
  const t = String(title == null ? '' : title).trim();
  if (t.length === 0) return '홈피 제목을 입력해 주세요';
  if (charCount(t) > 20) return '홈피 제목은 20자 이내로 입력해 주세요';
  const m = String(mood == null ? '' : mood);
  if (!MOODS.includes(m)) return '기분 목록에 없는 값입니다';
  const p = String(profileText == null ? '' : profileText);
  if (charCount(p) > 200) return '프로필 글은 200자 이내로 입력해 주세요';
  return null;
}

// 일촌 신청 검증(v3 §A). { message, myName, theirName } → 오류 문구 또는 null.
// myName = 내가 상대를 부를 이름, theirName = 상대가 나를 부를 이름 (각 1~10자), message 0~100자.
function validateIlchonApply({ message, myName, theirName }) {
  const my = String(myName == null ? '' : myName).trim();
  const their = String(theirName == null ? '' : theirName).trim();
  if (my.length === 0 || their.length === 0) return '일촌명은 두 개 모두 입력해 주세요';
  if (charCount(my) > 10 || charCount(their) > 10) return '일촌명은 10자 이내로 입력해 주세요';
  const msg = String(message == null ? '' : message).trim();
  if (charCount(msg) > 100) return '일촌 신청 메시지는 100자 이내로 입력해 주세요';
  return null;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

// 파일 앞부분 바이트로 형식을 확인한다. PNG → 'png', JPEG → 'jpg', 그 외 null.
function detectImageKind(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 3) return null;
  if (buf.length >= 8 && PNG_MAGIC.every((b, i) => buf[i] === b)) return 'png';
  if (JPEG_MAGIC.every((b, i) => buf[i] === b)) return 'jpg';
  return null;
}

module.exports = {
  escapeHtml,
  kst,
  formatKstDate,
  formatKstDateTime,
  kstDayKey,
  formatNumber,
  charCount,
  truncate,
  USERNAME_RE,
  validateSignup,
  validateGuestBody,
  validateDayKey,
  validateDiary,
  validateBoard,
  validatePhotoTitle,
  validateCommentBody,
  detectImageKind,
  MOODS,
  DIARY_VISIBILITIES,
  validateProfileEdit,
  validateIlchonApply,
};