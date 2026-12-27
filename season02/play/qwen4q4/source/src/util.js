'use strict';

const config = require('./config');

// ── HTML 이스케이프: 모든 사용자 입력은 이 함수를 거쳐 글자 그대로 표시된다 ──
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

function comma(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// ── 시각: 저장은 UTC(ISO), 화면은 한국 시간(Asia/Seoul, UTC+9 고정) ──
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function kstTodayKey(date = new Date()) {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10); // YYYY-MM-DD
}

function formatKst(iso, withTime = true) {
  const d = new Date(Date.parse(iso) + KST_OFFSET_MS);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  if (!withTime) return `${y}.${m}.${day}`;
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${day} ${hh}:${mm}`;
}

// ── HTTP 도우미 ──────────────────────────────────────────────────
function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(html);
}

function sendText(res, status, text) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

function redirect(res, location, status = 303) {
  res.writeHead(status, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = Object.create(null);
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getSessionCookie(req) {
  return parseCookies(req)[config.sessionCookie] || null;
}

function setSessionCookie(res, sid) {
  res.setHeader('Set-Cookie', `${config.sessionCookie}=${sid}; HttpOnly; SameSite=Lax; Path=/`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${config.sessionCookie}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

const MAX_BODY_BYTES = 64 * 1024;

// 본문을 Buffer로 읽고 크기 제한을 둔다. 초과 시 413.
// 초과해도 소켓을 끊지 않는다: 끊으면 413 응답이 클라이언트까지 가지 못한다.
function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let done = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > maxBytes) {
        done = true;
        reject(Object.assign(new Error('payload too large'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (done) return;
      done = true;
      reject(err);
    });
  });
}

// 폼(application/x-www-form-urlencoded) 본문을 읽고 크기 제한을 둔다.
function readForm(req) {
  return readBody(req).then((buf) => {
    try {
      return new URLSearchParams(buf.toString('utf8'));
    } catch {
      throw new Error('bad body');
    }
  });
}

// ── 입력 검증 (SPEC §8) ─────────────────────────────────────────
const USERNAME_RE = /^[a-z0-9_]{4,16}$/;

function validateUsername(username) {
  return USERNAME_RE.test(username);
}

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

function validateNickname(nickname) {
  const t = String(nickname || '').trim();
  return t.length >= 2 && t.length <= 10;
}

module.exports = {
  escapeHtml,
  comma,
  kstTodayKey,
  formatKst,
  sendHtml,
  sendText,
  redirect,
  getSessionCookie,
  setSessionCookie,
  clearSessionCookie,
  readBody,
  readForm,
  validateUsername,
  validatePassword,
  validateNickname,
};