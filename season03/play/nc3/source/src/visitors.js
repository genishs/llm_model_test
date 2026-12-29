const FNS = require("./format");

function countVisit(db, homeId, userId) {
  const owner = db.prepare("SELECT * FROM users WHERE id = ?").get(homeId);
  if (!owner) return { total: 0, today: 0 };

  if (Number(userId) === Number(homeId)) {
    return { total: owner.total_count, today: owner.today_count };
  }

  const now = FNS.atSeoul();
  const date = FNS.dateKey(now);
  const todayRow = db.prepare("SELECT * FROM users WHERE id = ?").get(homeId);
  if (todayRow.today_date !== date) {
    db.prepare("UPDATE users SET today_date = ?, today_count = 0 WHERE id = ?").run(date, homeId);
  }

  const info = db
    .prepare("INSERT OR IGNORE INTO visits (home_id, user_id, visit_date, created_at) VALUES (?, ?, ?, ?)")
    .run(homeId, userId, date, Date.now());
  if (info.changes === 1) {
    db.prepare("UPDATE users SET total_count = total_count + 1, today_count = today_count + 1 WHERE id = ?").run(homeId);
  }

  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(homeId);
  return { total: u.total_count, today: u.today_count };
}

module.exports = { countVisit };
