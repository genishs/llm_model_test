'use strict';
const crypto = require('node:crypto');

// --- HTML escaping (escape all user-controlled text before output) ---
function escapeHtml(s) {
  if (s === undefined || s === null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- Korea (Asia/Seoul) time helpers ---
const koreaFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function koreaParts(d = new Date()) {
  const m = {};
  for (const p of koreaFmt.formatToParts(d)) m[p.type] = p.value;
  // Some engines emit hour "24" at midnight; normalise to "00".
  if (m.hour === '24') m.hour = '00';
  return m;
}

// "YYYY.MM.DD"
function koreaDate(d) {
  const p = koreaParts(d);
  return `${p.year}.${p.month}.${p.day}`;
}

// "YYYY.MM.DD HH:mm"
function koreaDateTime(d) {
  const p = koreaParts(d);
  return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`;
}

// "YYYY-MM-DD" (for visitor de-dupe key)
function koreaDateKey(d = new Date()) {
  const p = koreaParts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

// ISO-8601 UTC string for storage
function nowIso() {
  return new Date().toISOString();
}

// --- Random tokens (sessions, salts) ---
function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex'); // 256-bit
}

// --- Number with thousand separators ---
function withCommas(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// --- Validation ---
const ID_RE = /^[a-z0-9_]{4,16}$/;
const PW_RE = /^(?=.*[a-zA-Z])(?=.*\d).{8,}$/;
const NICK_RE = /^.{2,10}$/u;

function validId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}
function validPassword(pw) {
  return typeof pw === 'string' && PW_RE.test(pw);
}
function validNickname(nick) {
  return typeof nick === 'string' && NICK_RE.test(nick.trim());
}

// Trim a string field to a max length; returns trimmed value.
function clip(s, max) {
  return typeof s === 'string' ? s.slice(0, max) : '';
}

module.exports = {
  escapeHtml,
  koreaParts,
  koreaDate,
  koreaDateTime,
  koreaDateKey,
  nowIso,
  randomToken,
  withCommas,
  validId,
  validPassword,
  validNickname,
  clip,
};
