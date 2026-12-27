'use strict';
const { getDb } = require('./db');
const { validateDiary } = require('./validate');
const { kstDateTime, kstDateLabel } = require('./time');

const LIST_LIMIT = 20;

const VISIBILITY_LABEL = { public: '전체', friends: '일촌', private: '비공개' };

function visibilityOf(row) {
  const v = row.visibility || 'public';
  return v === 'friends' || v === 'private' ? v : 'public';
}

function canSee(visibility, isOwner, isFriend) {
  if (isOwner) return true;
  if (visibility === 'public') return true;
  if (visibility === 'friends') return isFriend;
  return false;
}

function listDiary(hompyUserId, viewerId, isFriend) {
  const isOwner = Boolean(viewerId && viewerId === hompyUserId);
  const rows = getDb()
    .prepare(
      'SELECT id, entry_date, title, body, created_at, visibility FROM diary WHERE hompy_user_id = ? ORDER BY entry_date DESC, id DESC LIMIT ?'
    )
    .all(hompyUserId, LIST_LIMIT);
  return rows
    .filter((r) => canSee(visibilityOf(r), isOwner, isFriend))
    .map((r) => ({
      id: r.id,
      entryDate: kstDateLabel(r.entry_date),
      title: r.title,
      body: r.body,
      createdAt: kstDateTime(r.created_at),
      visibility: visibilityOf(r),
      visibilityLabel: VISIBILITY_LABEL[visibilityOf(r)],
    }));
}

function getDiaryEntry(hompyUserId, entryId, viewerId, isFriend) {
  const r = getDb()
    .prepare('SELECT id, entry_date, title, body, created_at, visibility FROM diary WHERE hompy_user_id = ? AND id = ?')
    .get(hompyUserId, entryId);
  if (!r) return null;
  const isOwner = Boolean(viewerId && viewerId === hompyUserId);
  if (!canSee(visibilityOf(r), isOwner, isFriend)) return { denied: true, visibility: visibilityOf(r) };
  return {
    id: r.id,
    entryDate: kstDateLabel(r.entry_date),
    title: r.title,
    body: r.body,
    createdAt: kstDateTime(r.created_at),
    visibility: visibilityOf(r),
    visibilityLabel: VISIBILITY_LABEL[visibilityOf(r)],
  };
}

function createDiary(hompyUserId, { date, title, body, visibility }) {
  const check = validateDiary({ date, title, body, visibility });
  if (!check.ok) return { ok: false, error: check.error };
  const info = getDb()
    .prepare('INSERT INTO diary (hompy_user_id, entry_date, title, body, created_at, visibility) VALUES (?, ?, ?, ?, ?, ?)')
    .run(hompyUserId, check.value.date, check.value.title, check.value.body, new Date().toISOString(), check.value.visibility);
  return { ok: true, id: Number(info.lastInsertRowid) };
}

function deleteDiary(hompyUserId, entryId) {
  const info = getDb().prepare('DELETE FROM diary WHERE hompy_user_id = ? AND id = ?').run(hompyUserId, entryId);
  if (Number(info.changes) === 0) return { ok: false, error: '다이어리 글을 찾을 수 없습니다' };
  return { ok: true };
}

function recentDiary(hompyUserId, limit, viewerId, isFriend) {
  const isOwner = Boolean(viewerId && viewerId === hompyUserId);
  const rows = getDb()
    .prepare(
      'SELECT id, entry_date, title, visibility FROM diary WHERE hompy_user_id = ? ORDER BY entry_date DESC, id DESC LIMIT 200'
    )
    .all(hompyUserId);
  const out = [];
  for (const r of rows) {
    if (!canSee(visibilityOf(r), isOwner, isFriend)) continue;
    out.push({ id: r.id, title: r.title, date: kstDateLabel(r.entry_date) });
    if (out.length >= limit) break;
  }
  return out;
}

module.exports = { listDiary, getDiaryEntry, createDiary, deleteDiary, recentDiary, VISIBILITY_LABEL };
