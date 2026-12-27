'use strict';
const { TIMEZONE } = require('./config');

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dateTimeFormatter = new Intl.DateTimeFormat('ko-KR', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function kstDate(iso = new Date()) {
  return formatter.format(iso instanceof Date ? iso : new Date(iso));
}

function kstDateTime(iso) {
  const d = iso instanceof Date ? iso : new Date(iso);
  const parts = dateTimeFormatter.formatToParts(d).reduce((acc, p) => ((acc[p.type] = p.value), acc), {});
  return `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
}

function kstDateLabel(value) {
  const dateStr = typeof value === 'string' ? value : kstDate(value instanceof Date ? value : new Date());
  const [y, m, d] = dateStr.split('-');
  return `${y}.${m}.${d}`;
}

module.exports = { kstDate, kstDateTime, kstDateLabel };
