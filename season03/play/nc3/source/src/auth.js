const crypto = require("node:crypto");
const FNS = require("./format");

const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;
const SESSION_COOKIE = "sid";
const DUMMY_PASSWORD = "dummy";
const DUMMY_HASH = crypto.scryptSync(DUMMY_PASSWORD, "dummy-salt", 64).toString("hex");

function verifyPassword(password, salt, expectedHex) {
  if (!salt || !expectedHex) return false;
  try {
    const h = crypto.scryptSync(String(password), String(salt), 64);
    const exp = Buffer.from(String(expectedHex), "hex");
    if (exp.length !== h.length) return false;
    return crypto.timingSafeEqual(h, exp);
  } catch (e) {
    return false;
  }
}

function passwordMatches(password, salt, expectedHex) {
  if (!verifyPassword(password, salt, expectedHex)) {
    verifyPassword(DUMMY_PASSWORD, salt, DUMMY_HASH);
    return false;
  }
  return true;
}

function findUserByLoginId(db, loginId) {
  return db.prepare("SELECT * FROM users WHERE login_id = ?").get(String(loginId || "").trim());
}

function getUserById(db, id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

function createSession(db, userId, token) {
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, now, now + SESSION_TTL_MS);
  return { token, tokenHash, expiresAt: now + SESSION_TTL_MS };
}

function getSession(db, token) {
  if (!token) return null;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const row = db.prepare("SELECT * FROM sessions WHERE token_hash = ?").get(tokenHash);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return row;
}

function destroySession(db, token) {
  if (!token) return;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try { out[key] = decodeURIComponent(value); } catch (e) { out[key] = value; }
  }
  return out;
}

function signup(db, input) {
  const loginId = String(input.loginId || "").trim().toLowerCase();
  const nickname = String(input.nickname || "").trim();
  const bio = String(input.bio || "").trim();
  const mood = String(input.mood || "").trim();
  const moodText = String(input.moodText || "").trim();
  const error = validate(loginId, nickname, bio, mood, moodText, String(input.password || ""));
  if (error) return { ok: false, error };

  const exists = findUserByLoginId(db, loginId);
  if (exists) return { ok: false, error: "이미 사용 중인 아이디예요." };

  const salt = crypto.randomBytes(16).toString("hex");
  const passHash = hashPassword(String(input.password), salt);
  const joinedAt = Date.now();
  const info = db
    .prepare(
      "INSERT INTO users (login_id, nickname, bio, mood, mood_text, pass_salt, pass_hash, joined_at, total_count, today_date, today_count) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '', 0)"
    )
    .run(
      loginId, nickname, bio, mood, moodText, salt, passHash, joinedAt
    );
  const id = Number(info.lastInsertRowid);
  return { ok: true, userId: id };
}

function login(db, loginId, password) {
  const id = String(loginId || "").trim();
  const row = findUserByLoginId(db, id);
  const h = crypto.scryptSync(String(password), "dummy-salt", 64);
  crypto.timingSafeEqual(h, Buffer.from(DUMMY_HASH, "hex"));
  if (!row || !passwordMatches(String(password), row.pass_salt, row.pass_hash)) {
    return { ok: false, error: "아이디 또는 비밀번호가 올바르지 않습니다." };
  }
  return { ok: true, userId: row.id };
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString("hex");
}

function newSessionToken() {
  return crypto.randomBytes(16).toString("hex");
}

function validate(loginId, nickname, bio, mood, moodText, password) {
  if (!/^[a-z0-9_]{4,16}$/.test(loginId)) return "아이디는 소문자·숫자·_ 4~16자로 입력해 주세요.";
  if (!/^[\u3131-\uD7A3]{2,10}$/.test(nickname)) return "닉네임은 한글 2~10자로 입력해 주세요.";
  if (!bio) return "소개를 입력해 주세요.";
  if (bio.length > 100) return "소개는 100자 이하로 입력해 주세요.";
  if (!mood) return "기분을 선택해 주세요.";
  if (moodText.length > 100) return "기분 일기는 100자 이하로 입력해 주세요.";
  if (password.length < 8) return "비밀번호는 8자 이상으로 입력해 주세요.";
  if (!/[a-zA-Z]/.test(password)) return "비밀번호는 영문과 숫자를 모두 포함해 주세요.";
  if (!/[0-9]/.test(password)) return "비밀번호는 영문과 숫자를 모두 포함해 주세요.";
  return "";
}

module.exports = {
  SESSION_TTL_MS,
  SESSION_COOKIE,
  DUMMY_HASH,
  verifyPassword,
  passwordMatches,
  newSessionToken,
  findUserByLoginId,
  getUserById,
  createSession,
  getSession,
  destroySession,
  parseCookies,
  signup,
  login,
  hashPassword,
  validate,
};
