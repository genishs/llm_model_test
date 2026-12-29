'use strict';

// Escape a value for safe inclusion in HTML text/attributes.
function escape(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Format a Unix ms timestamp as Korea-local time.
function koFormat(ms, withTime) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  });
  let parts = fmt.formatToParts(ms);
  let y, m, d, h, mi;
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
    else if (p.type === 'hour') h = p.value;
    else if (p.type === 'minute') mi = p.value;
  }
  const date = `${y}.${m}.${d}`;
  if (withTime) return `${date} ${h}:${mi}`;
  return date;
}

// The Korea-local day as an integer (YYYYMMDD), used as a visit key.
function koDayKey(ms) {
  const d = new Date(ms);
  const tz = 'Asia/Seoul';
  const s = d.toLocaleString('en-US', { timeZone: tz, hour12: false });
  const [date, time] = s.split(', ');
  const [y, m, d2] = date.split('/');
  return `${y}${m}${d2}`;
}

function number(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

module.exports = { escape, koFormat, koDayKey, number };
