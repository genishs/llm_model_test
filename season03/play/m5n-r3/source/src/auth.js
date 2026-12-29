import { createSessionToken } from './security.js';

function presentedToken(req, config) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const pair of header.split(';')) {
    const separator = pair.indexOf('=');
    if (separator < 0) continue;
    if (pair.slice(0, separator).trim() === config.sessionCookie) {
      return pair.slice(separator + 1).trim() || null;
    }
  }
  return null;
}

export function getSessionUser(db, req, config) {
  const token = presentedToken(req, config);
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.nickname, u.mood, u.mood_message, u.profile_text, u.title,
           u.total_visits, u.created_at, s.expires_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const { expires_at, ...user } = row;
  return user;
}

export function destroyPresentedSession(db, req, config) {
  const token = presentedToken(req, config);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function createSession(db, req, res, config, userId) {
  destroyPresentedSession(db, req, config);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
  const token = createSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + config.sessionTtlMs);
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(token, userId, now.toISOString(), expires.toISOString());
  const maxAge = Math.floor(config.sessionTtlMs / 1000);
  res.setHeader('Set-Cookie', `${config.sessionCookie}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`);
}

export function clearSessionCookie(res, config) {
  res.setHeader('Set-Cookie', `${config.sessionCookie}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}
