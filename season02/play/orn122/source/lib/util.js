'use strict';

const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// Server timezone may be anything; force everything to Korea wall-clock time.
function toKorea(date) {
  const d = date instanceof Date ? date : new Date(date);
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  return new Date(utc + 9 * 3600000);
}

// "YYYY.MM.DD HH:mm" in Korea time.
function formatDateTime(date) {
  const k = toKorea(date);
  return (
    `${k.getFullYear()}.${pad2(k.getMonth() + 1)}.${pad2(k.getDate())} ` +
    `${pad2(k.getHours())}:${pad2(k.getMinutes())}`
  );
}

// "YYYY.MM.DD" in Korea time.
function formatDate(date) {
  const k = toKorea(date);
  return `${k.getFullYear()}.${pad2(k.getMonth() + 1)}.${pad2(k.getDate())}`;
}

// Korea calendar date string "YYYY-MM-DD" used as a partition key for visits.
function koreaDateKey(date) {
  const k = toKorea(date);
  return `${k.getFullYear()}-${pad2(k.getMonth() + 1)}-${pad2(k.getDate())}`;
}

function todayKoreaDateKey() {
  return koreaDateKey(new Date());
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(raw);
    } catch {
      out[key] = raw;
    }
  }
  return out;
}

function countCodePoints(str) {
  return [...String(str)].length;
}

module.exports = {
  escapeHtml,
  formatDateTime,
  formatDate,
  koreaDateKey,
  todayKoreaDateKey,
  parseCookies,
  countCodePoints,
};
