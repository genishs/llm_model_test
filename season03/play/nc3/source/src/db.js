const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const DatabaseSync = require("node:sqlite").DatabaseSync;
const FNS = require("./format");

const DB_NAME = "home.db";

FNS.dbFile = DB_NAME;

function hashPassword(password, saltHex) {
  return crypto.scryptSync(password, saltHex, 64).toString("hex");
}

function seed(db) {
  const count = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
  if (count > 0) return;

  const now = Date.now();
  const daysAgo = 10;
  const base = new Date(now - daysAgo * 86400000);
  const base2 = new Date(now - 3 * 86400000);

  const stmt = db.prepare(
    "INSERT INTO users (login_id, nickname, bio, mood, mood_text, pass_salt, pass_hash, joined_at, total_count, today_date, today_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const insertUser = (loginId, nick, mood, moodText, total, joinedAt) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const passHash = hashPassword("pass1234!", salt);
    stmt.run(
      loginId, nick, "안녕하세요!", mood, moodText,
      salt, passHash, joinedAt,
      total, "", 0
    );
    return db.prepare("SELECT last_insert_rowid() AS id").get().id;
  };

  const joinedAt = Date.parse("2024-03-01T09:00:00Z");
  const u1 = insertUser("minjun", "민준", "행복", "오늘도 좋은 하루", 100, joinedAt);
  const u2 = insertUser("soyeon", "소연", "설렘", "주말이 기다려져", 50, joinedAt);
  const u3 = insertUser("jiho", "지호", "졸림", "커피 한 잔 더", 30, joinedAt);

  const g1 = base.getTime() + 14 * 3600000 + 23 * 60000;
  const g2 = base2.getTime() + 21 * 3600000 + 7 * 60000;
  const gstmt = db.prepare(
    "INSERT INTO guestbook (home_id, author_id, content, created_at) VALUES (?, ?, ?, ?)"
  );
  gstmt.run(1, u2, "민준아 생일 축하해!", g1);
  gstmt.run(1, u2, "오늘 같이 점심 먹자", g2);
}

function initDB(dataDir) {
  const dir = path.resolve(dataDir || "./data");
  fs.mkdirSync(dir, { recursive: true });
  const dbFile = path.join(dir, DB_NAME);
  const db = new DatabaseSync(dbFile);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(
    "CREATE TABLE IF NOT EXISTS users (" +
    "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "  login_id TEXT NOT NULL UNIQUE," +
    "  nickname TEXT NOT NULL," +
    "  bio TEXT NOT NULL DEFAULT ''," +
    "  mood TEXT NOT NULL," +
    "  mood_text TEXT NOT NULL," +
    "  pass_salt TEXT NOT NULL," +
    "  pass_hash TEXT NOT NULL," +
    "  joined_at INTEGER NOT NULL," +
    "  total_count INTEGER NOT NULL DEFAULT 0," +
    "  today_date TEXT NOT NULL DEFAULT ''," +
    "  today_count INTEGER NOT NULL DEFAULT 0" +
    ")"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS guestbook (" +
    "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "  home_id INTEGER NOT NULL," +
    "  author_id INTEGER NOT NULL," +
    "  content TEXT NOT NULL," +
    "  created_at INTEGER NOT NULL" +
    ")"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS sessions (" +
    "  token_hash TEXT PRIMARY KEY," +
    "  user_id INTEGER NOT NULL," +
    "  created_at INTEGER NOT NULL," +
    "  expires_at INTEGER NOT NULL" +
    ")"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS visits (" +
    "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "  home_id INTEGER NOT NULL," +
    "  user_id INTEGER NOT NULL," +
    "  visit_date TEXT NOT NULL," +
    "  created_at INTEGER NOT NULL" +
    ")"
  );
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_visits_dedup ON visits(home_id, user_id, visit_date)"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS diary (" +
      "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
      "  home_id INTEGER NOT NULL," +
      "  date TEXT NOT NULL," +
      "  title TEXT NOT NULL," +
      "  body TEXT NOT NULL," +
      "  created_at INTEGER NOT NULL" +
      ")"
  );
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_diary_home ON diary(home_id, date DESC, id DESC)"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS board (" +
      "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
      "  home_id INTEGER NOT NULL," +
      "  title TEXT NOT NULL," +
      "  body TEXT NOT NULL," +
      "  created_at INTEGER NOT NULL" +
      ")"
  );
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_board_home ON board(home_id, id DESC)"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS photo (" +
      "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
      "  home_id INTEGER NOT NULL," +
      "  title TEXT NOT NULL," +
      "  mime TEXT NOT NULL," +
      "  data BLOB NOT NULL," +
      "  size INTEGER NOT NULL," +
      "  created_at INTEGER NOT NULL" +
      ")"
  );
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_photo_home ON photo(home_id, id DESC)"
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS comment (" +
      "  id INTEGER PRIMARY KEY AUTOINCREMENT," +
      "  photo_id INTEGER NOT NULL," +
      "  author_id INTEGER NOT NULL," +
      "  content TEXT NOT NULL," +
      "  created_at INTEGER NOT NULL" +
      ")"
  );
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_comment_photo ON comment(photo_id, id ASC)"
  );
  seed(db);
  return { db, dbFile };
}

function closeDB(db) {
  try { db.close(); } catch (e) {}
}

module.exports = { initDB, closeDB, hashPassword, DB_NAME };
