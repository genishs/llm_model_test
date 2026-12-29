const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parts(date) {
  const result = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== 'literal') result[part.type] = part.value;
  }
  return result;
}

export function koreaDateKey(date = new Date()) {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function formatDate(date) {
  const value = parts(date);
  return `${value.year}.${value.month}.${value.day}`;
}

export function formatDateTime(date) {
  const value = parts(date);
  return `${value.year}.${value.month}.${value.day} ${value.hour}:${value.minute}`;
}
