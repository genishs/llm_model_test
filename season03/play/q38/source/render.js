'use strict';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nl2brEsc(s) {
  return esc(s).replace(/\n/g, '<br>');
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('ko-KR');
}

// ISO 문자열 -> 한국 시간 (Asia/Seoul) 기준
function seoulDateParts(iso) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { y: get('year'), m: get('month'), d: get('day') };
}

function seoulTime(iso) {
  const { y, m, d } = seoulDateParts(iso);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${y}.${m}.${d} ${get('hour')}:${get('minute')}`;
}

function seoulDate(iso) {
  const { y, m, d } = seoulDateParts(iso);
  return `${y}.${m}.${d}`;
}

function todayKeyKst() {
  const { y, m, d } = seoulDateParts(new Date().toISOString());
  return `${y}-${m}-${d}`;
}

module.exports = { esc, nl2brEsc, fmtNum, seoulTime, seoulDate, todayKeyKst };
