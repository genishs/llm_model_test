'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { db, PHOTOS_DIR } = require('./db');
const { getUserById } = require('./auth');

const GUESTBOOK_PAGE = 10;
const PHOTO_MAX_BYTES = 204800; // 200KB

// --- Visitor counters ---
// Records a visit by a logged-in guest. Called only for non-owners and only
// after the caller confirms the visitor is not the owner. Increments the
// hompy's cumulative total the first time a given visitor-day is seen.
function recordVisit(hompyId, visitorId, visitDate) {
  const info = db
    .prepare('INSERT OR IGNORE INTO visitors (hompy_id, visitor_user_id, visit_date) VALUES (?,?,?)')
    .run(hompyId, visitorId, visitDate);
  if (info.changes > 0) {
    db.prepare('UPDATE users SET total_visitors = total_visitors + 1 WHERE id = ?').run(hompyId);
  }
}

function getStats(hompyId, todayKey) {
  const today = db
    .prepare('SELECT COUNT(DISTINCT visitor_user_id) AS c FROM visitors WHERE hompy_id = ? AND visit_date = ?')
    .get(hompyId, todayKey).c;
  const total = getUserById(hompyId)?.total_visitors ?? 0;
  return { today, total };
}

// --- Guestbook ---
function writeGuestbook(hompyId, writerId, content) {
  const text = String(content ?? '');
  if (text.length === 0 || text.trim().length === 0) {
    return { error: '방명록 내용을 입력해 주세요' };
  }
  if (text.length > 500) {
    return { error: '방명록은 500자 이내에서 작성해 주세요' };
  }
  db.prepare('INSERT INTO guestbook (hompy_id, writer_id, content, created_at) VALUES (?,?,?,?)')
    .run(hompyId, writerId, text, new Date().toISOString());
  return { ok: true };
}

function listGuestbook(hompyId, page) {
  const total = db.prepare('SELECT COUNT(*) AS c FROM guestbook WHERE hompy_id = ?').get(hompyId).c;
  const totalPages = Math.max(1, Math.ceil(total / GUESTBOOK_PAGE));
  const p = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const offset = (p - 1) * GUESTBOOK_PAGE;
  const items = db
    .prepare(
      `SELECT g.*, u.nickname AS writer_nick
         FROM guestbook g JOIN users u ON u.id = g.writer_id
        WHERE g.hompy_id = ? ORDER BY g.id DESC LIMIT ? OFFSET ?`
    )
    .all(hompyId, GUESTBOOK_PAGE, offset);
  // Newest entry has number = total; counting backwards.
  items.forEach((it, i) => {
    it.rank = total - (offset + i);
    it.canDelete = false; // filled by caller with requester context
  });
  return { items, total, page: p, totalPages, pageSize: GUESTBOOK_PAGE };
}

// Returns { found, allowed } for a delete attempt by requesterId.
function deleteGuestbook(gid, requesterId) {
  const row = db.prepare('SELECT writer_id, hompy_id FROM guestbook WHERE id = ?').get(gid);
  if (!row) return { found: false };
  if (row.writer_id !== requesterId && row.hompy_id !== requesterId) {
    return { found: true, allowed: false };
  }
  db.prepare('DELETE FROM guestbook WHERE id = ?').run(gid);
  return { found: true, allowed: true };
}

// Recent guestbook entries across all hompies (for the home tab's 방명록 pane).
function recentGuestbookAcross(limit = 3) {
  return db
    .prepare(
      `SELECT g.id, g.hompy_id, g.content, g.created_at, u.nickname AS writer_nick
         FROM guestbook g JOIN users u ON u.id = g.writer_id
        ORDER BY g.id DESC LIMIT ?`
    )
    .all(limit);
}

// ------------------------------------------------------------------ diary
function diaryTitleError(title) {
  const t = String(title ?? '').trim();
  if (t.length < 1) return '제목을 입력해 주세요';
  if (t.length > 50) return '제목은 50자 이내로 작성해 주세요';
  return null;
}
function diaryContentError(content) {
  const c = String(content ?? '');
  if (c.length < 1) return '내용을 입력해 주세요';
  if (c.length > 5000) return '내용은 5000자 이내로 작성해 주세요';
  return null;
}
function normalizeVisibility(v) {
  return v === '친구' || v === '나만' ? v : '전체';
}
function writeDiary(hompyId, writerId, day, title, content, visibility = '전체') {
  const te = diaryTitleError(title);
  if (te) return { error: te };
  const ce = diaryContentError(content);
  if (ce) return { error: ce };
  const now = new Date().toISOString();
  const info = db.prepare(
    `INSERT INTO diary (hompy_id, writer_id, day, title, content, created_at, visibility)
     VALUES (?,?,?,?,?,?,?)`
  ).run(hompyId, writerId, String(day), String(title).trim(), String(content), now, normalizeVisibility(visibility));
  return { ok: true, id: info.lastInsertRowid };
}
function listDiary(hompyId, limit = 20) {
  return db.prepare(
    `SELECT id, day, title, content, created_at FROM diary
       WHERE hompy_id = ? ORDER BY day DESC, id DESC LIMIT ?`
  ).all(hompyId, limit);
}
function deleteDiary(diaryId, requesterId) {
  const row = db.prepare('SELECT writer_id, hompy_id FROM diary WHERE id = ?').get(diaryId);
  if (!row) return { found: false };
  if (row.writer_id !== requesterId && row.hompy_id !== requesterId) {
    return { found: true, allowed: false };
  }
  db.prepare('DELETE FROM diary WHERE id = ?').run(diaryId);
  return { found: true, allowed: true };
}

// ------------------------------------------------------------------- board
function boardTitleError(title) {
  const t = String(title ?? '').trim();
  if (t.length < 1) return '제목을 입력해 주세요';
  if (t.length > 50) return '제목은 50자 이내로 작성해 주세요';
  return null;
}
function boardContentError(content) {
  const c = String(content ?? '');
  if (c.length < 1) return '내용을 입력해 주세요';
  if (c.length > 3000) return '내용은 3000자 이내로 작성해 주세요';
  return null;
}
function writeBoard(hompyId, writerId, title, content) {
  const te = boardTitleError(title);
  if (te) return { error: te };
  const ce = boardContentError(content);
  if (ce) return { error: ce };
  const info = db.prepare(
    `INSERT INTO board (hompy_id, writer_id, title, content, created_at) VALUES (?,?,?,?,?)`
  ).run(hompyId, writerId, String(title).trim(), String(content), new Date().toISOString());
  return { ok: true, id: info.lastInsertRowid };
}
function listBoard(hompyId, limit = 20) {
  return db.prepare(
    `SELECT id, title, created_at FROM board WHERE hompy_id = ? ORDER BY id DESC LIMIT ?`
  ).all(hompyId, limit);
}
function getBoard(hompyId, postId) {
  return db.prepare(
    `SELECT b.*, u.nickname AS writer_nick FROM board b JOIN users u ON u.id = b.writer_id
      WHERE b.id = ? AND b.hompy_id = ?`
  ).get(Number(postId), hompyId);
}
function deleteBoard(postId, requesterId) {
  const row = db.prepare('SELECT writer_id, hompy_id FROM board WHERE id = ?').get(postId);
  if (!row) return { found: false };
  if (row.writer_id !== requesterId && row.hompy_id !== requesterId) {
    return { found: true, allowed: false };
  }
  db.prepare('DELETE FROM board WHERE id = ?').run(postId);
  return { found: true, allowed: true };
}

// -------------------------------------------------------------------- photo
// Server-side validation of raw image bytes: PNG/JPEG magic only, size cap.
function validateImageBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return { ok: false, error: '그림 파일을 올려 주세요' };
  if (buf.length > PHOTO_MAX_BYTES) return { ok: false, error: '사진은 200KB 이하로 올려 주세요' };
  if (buf.length >= 8 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
      buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A) {
    return { ok: true, mime: 'image/png', ext: 'png' };
  }
  if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    return { ok: true, mime: 'image/jpeg', ext: 'jpg' };
  }
  return { ok: false, error: 'PNG 또는 JPEG 사진만 올릴 수 있습니다' };
}

function insertPhoto(hompyId, writerId, title, mime, filename, createdAt) {
  const info = db.prepare(
    `INSERT INTO photo (hompy_id, writer_id, title, mime, filename, created_at) VALUES (?,?,?,?,?,?)`
  ).run(hompyId, writerId, String(title).trim(), mime, filename, createdAt);
  return info.lastInsertRowid;
}
function listPhotos(hompyId, limit = 30) {
  return db.prepare(
    `SELECT p.*, (SELECT COUNT(*) FROM photo_comment c WHERE c.photo_id = p.id) AS comment_count
       FROM photo p WHERE p.hompy_id = ? ORDER BY p.id DESC LIMIT ?`
  ).all(hompyId, limit);
}
function getPhoto(photoId) {
  return db.prepare('SELECT * FROM photo WHERE id = ?').get(Number(photoId));
}
function getPhotoForHompy(hompyId, photoId) {
  return db.prepare('SELECT * FROM photo WHERE id = ? AND hompy_id = ?').get(Number(photoId), hompyId);
}
function listComments(photoId) {
  return db.prepare(
    `SELECT c.*, u.nickname AS writer_nick FROM photo_comment c JOIN users u ON u.id = c.writer_id
      WHERE c.photo_id = ? ORDER BY c.id ASC`
  ).all(photoId);
}
function countComments(photoId) {
  return db.prepare('SELECT COUNT(*) AS c FROM photo_comment WHERE photo_id = ?').get(photoId).c;
}

// Delete a photo (owner only) together with its file and comments.
function deletePhoto(photoId, requesterId) {
  const row = db.prepare('SELECT hompy_id, filename FROM photo WHERE id = ?').get(photoId);
  if (!row) return { found: false };
  if (row.hompy_id !== requesterId) return { found: true, allowed: false };
  db.prepare('DELETE FROM photo_comment WHERE photo_id = ?').run(photoId);
  db.prepare('DELETE FROM photo WHERE id = ?').run(photoId);
  const file = path.join(PHOTOS_DIR, row.filename);
  try { fs.unlinkSync(file); } catch (_) { /* file may already be gone */ }
  return { found: true, allowed: true };
}

// ------------------------------------------------------------ photo comments
function commentError(content) {
  const c = String(content ?? '');
  if (c.trim().length === 0) return '댓글을 입력해 주세요';
  if (c.length > 100) return '댓글은 100자 이내로 작성해 주세요';
  return null;
}
function writeComment(photoId, hompyId, writerId, content) {
  const e = commentError(content);
  if (e) return { error: e };
  const row = db.prepare('SELECT id FROM photo WHERE id = ? AND hompy_id = ?').get(Number(photoId), hompyId);
  if (!row) return { error: '사진이 없어요' };
  const info = db.prepare(
    `INSERT INTO photo_comment (photo_id, hompy_id, writer_id, content, created_at) VALUES (?,?,?,?,?)`
  ).run(Number(photoId), hompyId, writerId, String(content), new Date().toISOString());
  return { ok: true, id: info.lastInsertRowid };
}
function deleteComment(commentId, requesterId) {
  const row = db.prepare(
    `SELECT c.*, p.hompy_id AS photo_hompy FROM photo_comment c JOIN photo p ON p.id = c.photo_id
      WHERE c.id = ?`
  ).get(commentId);
  if (!row) return { found: false };
  if (row.writer_id !== requesterId && row.photo_hompy !== requesterId) {
    return { found: true, allowed: false, photoId: row.photo_id };
  }
  db.prepare('DELETE FROM photo_comment WHERE id = ?').run(commentId);
  return { found: true, allowed: true, photoId: row.photo_id };
}

// ------------------------------------------------------------------ diary
function recentDiary(hompyId, limit = 3) {
  return db
    .prepare('SELECT id, title, day FROM diary WHERE hompy_id = ? ORDER BY day DESC, id DESC LIMIT ?')
    .all(hompyId, limit);
}

// ---------------------------------------------------------------- photo
function photoTitleError(title) {
  const t = String(title ?? '').trim();
  if (t.length < 1) return '제목을 입력해 주세요';
  if (t.length > 30) return '제목은 30자 이내로 작성해 주세요';
  return null;
}
function recentPhoto(hompyId, limit = 3) {
  return db.prepare('SELECT id, title, created_at FROM photo WHERE hompy_id = ? ORDER BY id DESC LIMIT ?').all(hompyId, limit);
}
function getPhotoDetail(hompyId, photoId) {
  const photo = db.prepare('SELECT id, title, created_at FROM photo WHERE id = ? AND hompy_id = ?').get(Number(photoId), hompyId);
  if (!photo) return null;
  const comments = db
    .prepare(
      `SELECT c.id, c.writer_id, u.nickname AS writer_nick, c.content, c.created_at FROM photo_comment c
         JOIN users u ON u.id = c.writer_id WHERE c.photo_id = ? ORDER BY c.id ASC`
    )
    .all(photoId);
  return { photo, comments };
}
function setPhotoFilename(photoId, filename) {
  db.prepare('UPDATE photo SET filename = ? WHERE id = ?').run(filename, Number(photoId));
}

// ---------------------------------------------------------------- board
function recentBoard(hompyId, limit = 3) {
  return db.prepare('SELECT id, title, created_at FROM board WHERE hompy_id = ? ORDER BY id DESC LIMIT ?').all(hompyId, limit);
}

// =========================================================== v3 friendship / visibility / profile
const MOODS = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];

function isFriend(a, b) {
  if (a === b) return false;
  return !!db.prepare(
    'SELECT 1 FROM friendship WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?) LIMIT 1'
  ).get(a, b, b, a);
}

function hasPendingRequest(fromId, toId) {
  return !!db.prepare(
    'SELECT 1 FROM friend_request WHERE from_id = ? AND to_id = ? LIMIT 1'
  ).get(fromId, toId);
}

function createFriendRequest(fromId, toId, message, fromName, toName) {
  if (fromId === toId) return { error: '본인에게는 일촌 신청을 할 수 없어요' };
  if (!getUserById(fromId)) return { error: '신청을 보낼 사람이 없어요' };
  if (!getUserById(toId)) return { error: '相相이 없어요' };
  const fn = String(fromName ?? '').trim();
  const tn = String(toName ?? '').trim();
  if (fn.length < 1) return { error: '相相이 나를 부를 이름을 입력해 주세요' };
  if (fn.length > 10) return { error: '이름은 10자 이내로 작성해 주세요' };
  if (tn.length < 1) return { error: '상대 이름도 입력해 주세요' };
  if (tn.length > 10) return { error: '상대 이름은 10자 이내로 작성해 주세요' };
  const msg = String(message ?? '').trim();
  if (msg.length > 100) return { error: '메시지는 100자 이내로 작성해 주세요' };
  if (hasPendingRequest(fromId, toId)) return { error: '이미 신청이 오간 사람이 있어요' };
  const info = db.prepare(
    `INSERT INTO friend_request (from_id, to_id, message, from_name, to_name, created_at)
     VALUES (?,?,?,?,?,?)`
  ).run(fromId, toId, msg, fn, tn, Date.now());
  return { ok: true, id: info.lastInsertRowid };
}

function acceptFriendRequest(fromId, toId, fromName, toName) {
  if (isFriend(fromId, toId)) return { error: '이미 일촌이에요' };
  const req = db.prepare(
    'SELECT from_name, to_name FROM friend_request WHERE from_id = ? AND to_id = ?'
  ).get(fromId, toId);
  if (!req) return { error: '신청이 없어요' };
  const fn = String(fromName ?? '').trim() || req.from_name || '';
  const tn = String(toName ?? '').trim() || req.to_name || '';
  db.exec('BEGIN');
  try {
    const fr = db.prepare(
      `INSERT INTO friendship (user_a, user_b, name_a, name_b, created_at) VALUES (?,?,?,?,?)`
    ).run(fromId, toId, fn, tn, new Date().toISOString());
    db.prepare('DELETE FROM friend_request WHERE from_id = ? AND to_id = ?').run(fromId, toId);
    db.exec('COMMIT');
    return { ok: true, friendshipId: fr.lastInsertRowid };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function rejectFriendRequest(fromId, toId) {
  const req = db.prepare('SELECT 1 FROM friend_request WHERE from_id = ? AND to_id = ?').get(fromId, toId);
  if (!req) return { found: false };
  db.prepare('DELETE FROM friend_request WHERE from_id = ? AND to_id = ?').run(fromId, toId);
  return { found: true };
}

function receivedRequests(userId) {
  return db.prepare(
    `SELECT r.id, r.from_id, r.message, r.from_name, r.to_name, r.created_at, u.nickname AS from_nick
       FROM friend_request r JOIN users u ON u.id = r.from_id
      WHERE r.to_id = ? ORDER BY r.created_at DESC`
  ).all(userId);
}

function friendsOf(userId) {
  const rows = db.prepare(
    `SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS friend_id,
            CASE WHEN user_a = ? THEN name_a ELSE name_b END AS name
       FROM friendship WHERE user_a = ? OR user_b = ?`
  ).all(userId, userId, userId, userId);
  return rows.map((r) => {
    const u = db.prepare('SELECT nickname FROM users WHERE id = ?').get(r.friend_id);
    return { friend_id: r.friend_id, friend_nick: u?.nickname ?? r.friend_id, name: r.name };
  });
}

function friendOptions(ownerId, excludeId) {
  return friendsOf(ownerId).filter((f) => f.friend_id !== excludeId);
}

function nameOf(owner, friendId) {
  const f = db.prepare(
    `SELECT CASE WHEN user_a = ? THEN name_a ELSE name_b END AS name
       FROM friendship
      WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)`
  ).get(owner, owner, friendId, friendId, owner);
  return f?.name || '';
}

function friendStatus(viewerId, ownerId) {
  if (viewerId === ownerId) return { state: 'owner' };
  if (isFriend(viewerId, ownerId)) return { state: 'friends', name: nameOf(ownerId, viewerId) };
  if (hasPendingRequest(viewerId, ownerId)) return { state: 'pending', name: nameOf(ownerId, viewerId) };
  return { state: 'none', name: nameOf(ownerId, viewerId) };
}

function canSeeDiary(viewerId, ownerId, visibility) {
  if (viewerId === ownerId) return true;
  if (visibility === '전체') return true;
  if (visibility === '친구') return isFriend(viewerId, ownerId);
  return false;
}

function visibleDiary(owner, viewer, limit = 20) {
  const ownerSeen = viewer === owner;
  const isFriendSeen = !ownerSeen && isFriend(viewer, owner);
  return db
    .prepare(
      `SELECT id, hompy_id, day, title, content, created_at, visibility FROM diary
        WHERE hompy_id = ? ORDER BY day DESC, id DESC LIMIT ?`
    )
    .all(owner, limit)
    .filter((d) => {
      if (ownerSeen) return true;
      if (d.visibility === '전체') return true;
      if (d.visibility === '친구' && isFriendSeen) return true;
      return false;
    });
}

function getDiary(ownerId, diaryId) {
  return db.prepare(
    `SELECT id, hompy_id, day, title, content, created_at, visibility
       FROM diary WHERE id = ? AND hompy_id = ?`
  ).get(Number(diaryId), ownerId);
}

function profileTitleError(title) {
  const t = String(title ?? '').trim();
  if (t.length < 1) return '프로필 제목을 입력해 주세요';
  if (t.length > 20) return '제목은 20자 이내로 작성해 주세요';
  return null;
}
function profileMoodError(mood) {
  return MOODS.includes(String(mood ?? '')) ? null : '기분을 선택해 주세요';
}
function updateProfile(userId, title, mood, profileText) {
  const te = profileTitleError(title);
  if (te) return { error: te };
  const me = profileMoodError(mood);
  if (me) return { error: me };
  const pt = String(profileText ?? '');
  if (pt.length > 200) return { error: '소개는 200자 이내로 작성해 주세요' };
  db.prepare('UPDATE users SET profile_title = ?, mood = ?, mood_text = ? WHERE id = ?')
    .run(String(title).trim(), mood, pt, userId);
  return { ok: true };
}

module.exports = {
  GUESTBOOK_PAGE,
  PHOTO_MAX_BYTES,
  recordVisit,
  getStats,
  writeGuestbook,
  listGuestbook,
  deleteGuestbook,
  recentGuestbookAcross,
  recentDiary,
  recentPhoto,
  recentBoard,
  getPhotoDetail,
  setPhotoFilename,
  photoTitleError,
  validateImageBuffer,
  insertPhoto,
  listPhotos,
  getPhoto,
  getPhotoForHompy,
  listComments,
  countComments,
  deletePhoto,
  writeComment,
  deleteComment,
  diaryTitleError,
  diaryContentError,
  writeDiary,
  listDiary,
  deleteDiary,
  boardTitleError,
  boardContentError,
  writeBoard,
  listBoard,
  getBoard,
  deleteBoard,
  MOODS,
  isFriend,
  hasPendingRequest,
  createFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  receivedRequests,
  friendsOf,
  friendOptions,
  nameOf,
  friendStatus,
  canSeeDiary,
  visibleDiary,
  getDiary,
  normalizeVisibility,
  profileTitleError,
  profileMoodError,
  updateProfile,
};
