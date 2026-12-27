'use strict';
const { getDb } = require('./db');
const { kstDate } = require('./time');

function recordVisit(hompyUserId, hompyOwnerId, visitorKey) {
  if (hompyUserId === hompyOwnerId && visitorKey && visitorKey === `user:${hompyOwnerId}`) return false;
  const date = kstDate();
  const db = getDb();
  try {
    db.prepare('INSERT INTO visits (hompy_user_id, visitor_key, visit_date) VALUES (?, ?, ?)').run(
      hompyUserId,
      String(visitorKey),
      date
    );
  } catch (err) {
    if (String(err && err.message).includes('UNIQUE')) return false;
    throw err;
  }
  db.prepare('UPDATE users SET total_visits = total_visits + 1, today_visits = today_visits + 1, today_date = ? WHERE id = ?').run(date, hompyUserId);
  return true;
}

module.exports = { recordVisit };
