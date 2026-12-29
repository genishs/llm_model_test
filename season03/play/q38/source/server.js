'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { createDb, seedIfEmpty, seedIlchonIfMissing, q } = require('./db');
const auth = require('./auth');
const pages = require('./pages');
const hompyRender = require('./hompy');
const { todayKeyKst, esc, seoulDate } = require('./render');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PHOTO_DIR = path.join(DATA_DIR, 'photos');
fs.mkdirSync(PHOTO_DIR, { recursive: true });

const db = createDb(DATA_DIR);
seedIfEmpty(db, seedInsertUser);
seedIlchonIfMissing(db);

const MOODS = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];

// ---- 로그인 보호: 같은 아이디 5번 연속 실패 시 5분 잠금, 같은 IP 1분에 20번 초과 429 ----
const loginFails = new Map(); // username -> { count, lockedUntil }
const ipLoginAttempts = new Map(); // ip -> [timestamps]
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const LOGIN_MAX_FAILS = 5;
const IP_LOGIN_LIMIT = 20;
const IP_WINDOW_MS = 60 * 1000;

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (xf) return String(xf).split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function checkLoginLock(username, ip) {
  // IP 제한
  const now = Date.now();
  const arr = ipLoginAttempts.get(ip) || [];
  const recent = arr.filter((t) => now - t < IP_WINDOW_MS);
  if (recent.length >= IP_LOGIN_LIMIT) {
    ipLoginAttempts.set(ip, recent);
    return { locked: true, code: 429, msg: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도하세요' };
  }
  recent.push(now);
  ipLoginAttempts.set(ip, recent);
  // 아이디 잠금
  const rec = loginFails.get(username);
  if (rec && rec.lockedUntil && now < rec.lockedUntil) {
    const remain = Math.ceil((rec.lockedUntil - now) / 1000);
    return { locked: true, code: 429, msg: `로그인 시도가 너무 많습니다. ${remain}초 후 다시 시도하세요` };
  }
  return { locked: false };
}

function recordLoginFail(username) {
  const rec = loginFails.get(username) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= LOGIN_MAX_FAILS) {
    rec.lockedUntil = Date.now() + LOGIN_LOCK_MS;
    rec.count = 0;
  }
  loginFails.set(username, rec);
}

function recordLoginSuccess(username) {
  loginFails.delete(username);
}

function seedInsertUser(username, nickname, mood, moodText, profileText, total) {
  const salt = auth.makeSalt();
  const hash = auth.hashPassword('pass1234!', salt);
  const id = q.insertUser(db, {
    username, nickname, salt, hash, mood, moodText, profileText,
    homeTitle: `${nickname}님의 미니홈피`, total,
  });
  return { id };
}

const GUEST_PER_PAGE = 10;

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function sessionUser(req) {
  const sid = parseCookies(req.headers.cookie).sid;
  const s = auth.getSession(sid);
  if (!s) return null;
  return q.userById(db, s.userId) || null;
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function readBodyBuffer(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function json(res, status, obj, cookies) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (cookies) headers['Set-Cookie'] = cookies;
  res.writeHead(status, headers);
  res.end(JSON.stringify(obj));
}

function html(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}

function sessionCookie(sid, clear) {
  const base = `sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 7 * 24 * 3600}`;
  return base;
}

// ---- 요청 처리 ----

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === 'POST /api/login') {
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const username = String(data.username || '').trim();
    const password = String(data.password || '');
    if (!username || !password) return json(res, 400, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
    const lock = checkLoginLock(username, clientIp(req));
    if (lock.locked) return json(res, lock.code, { error: lock.msg });
    const record = q.userByUsername(db, username);
    const ok = auth.verifyPassword(password, record || null);
    if (!ok || !record) {
      recordLoginFail(username);
      return json(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
    }
    recordLoginSuccess(username);
    const oldSid = parseCookies(req.headers.cookie).sid;
    auth.destroySession(oldSid);
    const sid = auth.createSession(record.id);
    return json(res, 200, { ok: true }, [sessionCookie(sid)]);
  }

  if (route === 'POST /api/logout') {
    const sid = parseCookies(req.headers.cookie).sid;
    auth.destroySession(sid);
    return json(res, 200, { ok: true }, [sessionCookie('', true)]);
  }

  if (route === 'POST /api/signup') {
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const username = String(data.username || '').trim();
    const password = String(data.password || '');
    const password2 = String(data.password2 || '');
    const nickname = String(data.nickname || '').trim();
    if (!/^[a-z0-9_]{4,16}$/.test(username))
      return json(res, 400, { error: '아이디는 소문자·숫자·밑줄 4~16자로 입력하세요' });
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
      return json(res, 400, { error: '비밀번호는 8자 이상, 영문과 숫자를 각각 포함하세요' });
    if (password !== password2) return json(res, 400, { error: '비밀번호가 일치하지 않습니다' });
    const nickLen = [...nickname].length;
    if (!nickname || /\s/.test(nickname) || nickLen < 2 || nickLen > 10)
      return json(res, 400, { error: '닉네임은 2~10자로 입력하세요' });
    if (q.userByUsername(db, username)) return json(res, 409, { error: '이미 사용 중인 아이디입니다' });
    const salt = auth.makeSalt();
    const hash = auth.hashPassword(password, salt);
    const id = q.insertUser(db, {
      username, nickname, salt, hash, mood: '평온', moodText: '', profileText: '안녕하세요!',
      homeTitle: `${nickname}님의 미니홈피`, total: 0,
    });
    const sid = auth.createSession(id);
    return json(res, 200, { ok: true }, [sessionCookie(sid)]);
  }

  const user = sessionUser(req);

  if (route === 'POST /api/guestbook/add') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const owner = q.userByUsername(db, String(data.owner_username || ''));
    if (!owner) return json(res, 404, { error: '홈피를 찾을 수 없습니다' });
    const body = String(data.body || '');
    if (body.trim() === '') return json(res, 400, { error: '내용을 입력하세요' });
    if ([...body].length > 500) return json(res, 400, { error: '500자를 넘길 수 없습니다' });
    q.addGuest(db, owner.id, user.id, body);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/guestbook/delete') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const gid = Number(data.guest_id);
    if (!Number.isInteger(gid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const g = q.guestGet(db, gid);
    if (!g) return json(res, 404, { error: '글을 찾을 수 없습니다' });
    const owner = q.userById(db, g.owner_id);
    if (user.id !== g.author_id && user.id !== owner.id)
      return json(res, 403, { error: '삭제할 수 없습니다' });
    q.deleteGuest(db, gid);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/diary/add') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const owner = q.userByUsername(db, String(data.owner_username || ''));
    if (!owner) return json(res, 404, { error: '홈피를 찾을 수 없습니다' });
    if (user.id !== owner.id) return json(res, 403, { error: '작성할 수 없습니다' });
    const title = String(data.title || '').trim();
    const body = String(data.body || '');
    const tLen = [...title].length;
    if (tLen < 1 || tLen > 50) return json(res, 400, { error: '제목은 1~50자로 입력하세요' });
    const bLen = [...body].length;
    if (bLen < 1 || bLen > 5000) return json(res, 400, { error: '본문은 1~5000자로 입력하세요' });
    let diaryDate = String(data.diary_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(diaryDate)) {
      diaryDate = todayKeyKst();
    }
    const visibility = ['전체', '일촌', '비공개'].includes(String(data.visibility || '')) ? String(data.visibility) : '전체';
    q.addDiary(db, owner.id, title, body, diaryDate, visibility);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/diary/delete') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const did = Number(data.diary_id);
    if (!Number.isInteger(did)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const d = q.diaryGet(db, did);
    if (!d) return json(res, 404, { error: '글을 찾을 수 없습니다' });
    if (user.id !== d.owner_id) return json(res, 403, { error: '삭제할 수 없습니다' });
    q.deleteDiary(db, did);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/photo/upload') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req, 512 * 1024)) || '{}');
    } catch (e) {
      if (String(e.message || '').includes('too large')) return json(res, 400, { error: '파일 크기가 너무 큽니다 (200KB 이하)' });
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const owner = q.userByUsername(db, String(data.owner_username || ''));
    if (!owner) return json(res, 404, { error: '홈피를 찾을 수 없습니다' });
    if (user.id !== owner.id) return json(res, 403, { error: '올릴 수 없습니다' });
    const title = String(data.title || '').trim();
    const titleLen = [...title].length;
    if (titleLen < 1 || titleLen > 30) return json(res, 400, { error: '제목은 1~30자로 입력하세요' });
    const b64 = String(data.data || '');
    if (!b64) return json(res, 400, { error: '파일을 선택하세요' });
    let buf;
    try {
      buf = Buffer.from(b64, 'base64');
    } catch {
      return json(res, 400, { error: '파일을 읽을 수 없습니다' });
    }
    if (buf.length === 0) return json(res, 400, { error: '파일을 선택하세요' });
    if (buf.length > 204800) return json(res, 400, { error: '200KB 이하의 사진만 올릴 수 있습니다' });
    let mime;
    if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      mime = 'image/png';
    } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      mime = 'image/jpeg';
    } else {
      return json(res, 400, { error: 'PNG 또는 JPEG 파일만 올릴 수 있습니다' });
    }
    const fileName = `${owner.username}_${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${mime === 'image/png' ? 'png' : 'jpg'}`;
    fs.writeFileSync(path.join(PHOTO_DIR, fileName), buf);
    q.addPhoto(db, owner.id, title, fileName, mime, buf.length);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/photo/delete') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const pid = Number(data.photo_id);
    if (!Number.isInteger(pid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const ph = q.photoGet(db, pid);
    if (!ph) return json(res, 404, { error: '사진을 찾을 수 없습니다' });
    if (user.id !== ph.owner_id) return json(res, 403, { error: '삭제할 수 없습니다' });
    q.deletePhotoComments(db, pid);
    q.deletePhoto(db, pid);
    try {
      fs.unlinkSync(path.join(PHOTO_DIR, ph.file_name));
    } catch {}
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/board/add') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 아닙니다' });
    }
    const owner = q.userByUsername(db, String(data.owner_username || ''));
    if (!owner) return json(res, 404, { error: '홈피를 찾을 수 없습니다' });
    if (user.id !== owner.id) return json(res, 403, { error: '작성할 수 없습니다' });
    const title = String(data.title || '').trim();
    const body = String(data.body || '');
    const tLen = [...title].length;
    if (tLen < 1 || tLen > 50) return json(res, 400, { error: '제목은 1~50자로 입력하세요' });
    const bLen = [...body].length;
    if (bLen < 1 || bLen > 3000) return json(res, 400, { error: '본문은 1~3000자로 입력하세요' });
    q.addBoard(db, owner.id, title, body);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/board/delete') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const bid = Number(data.board_id);
    if (!Number.isInteger(bid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const b = q.boardGet(db, bid);
    if (!b) return json(res, 404, { error: '글을 찾을 수 없습니다' });
    if (user.id !== b.owner_id) return json(res, 403, { error: '삭제할 수 없습니다' });
    q.deleteBoard(db, bid);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/photo/comment/add') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const pid = Number(data.photo_id);
    if (!Number.isInteger(pid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const ph = q.photoGet(db, pid);
    if (!ph) return json(res, 404, { error: '사진을 찾을 수 없습니다' });
    const body = String(data.body || '');
    if (body.trim() === '') return json(res, 400, { error: '내용을 입력하세요' });
    const bLen = [...body].length;
    if (bLen > 100) return json(res, 400, { error: '댓글은 1~100자로 입력하세요' });
    q.addPhotoComment(db, pid, ph.owner_id, user.id, body);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/photo/comment/delete') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try {
      data = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return json(res, 400, { error: '요청이 올바르지 않습니다' });
    }
    const cid = Number(data.comment_id);
    if (!Number.isInteger(cid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const pc = q.photoCommentGet(db, cid);
    if (!pc) return json(res, 404, { error: '댓글을 찾을 수 없습니다' });
    const owner = q.userById(db, pc.owner_id);
    if (user.id !== pc.author_id && user.id !== owner.id)
      return json(res, 403, { error: '삭제할 수 없습니다' });
    q.deletePhotoComment(db, cid);
    return json(res, 200, { ok: true });
  }

  // ---- v3: 일촌 ----
  if (route === 'POST /api/ilchon/apply') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try { data = JSON.parse((await readBody(req)) || '{}'); } catch { return json(res, 400, { error: '요청이 올바르지 않습니다' }); }
    const target = q.userByUsername(db, String(data.to_username || ''));
    if (!target) return json(res, 404, { error: '홈피를 찾을 수 없습니다' });
    if (target.id === user.id) return json(res, 400, { error: '자기 자신에게 신청할 수 없습니다' });
    if (q.isIlchon(db, user.id, target.id)) return json(res, 400, { error: '이미 일촌입니다' });
    if (q.pendingRequestBetween(db, user.id, target.id)) return json(res, 400, { error: '이미 신청이 오간 상태입니다' });
    const message = String(data.message || '');
    const fromCall = String(data.from_call || '').trim();
    const toCall = String(data.to_call || '').trim();
    if ([...fromCall].length < 1 || [...fromCall].length > 10) return json(res, 400, { error: '내가 상대를 부를 이름은 1~10자로 입력하세요' });
    if ([...toCall].length < 1 || [...toCall].length > 10) return json(res, 400, { error: '상대가 나를 부를 이름은 1~10자로 입력하세요' });
    if ([...message].length > 100) return json(res, 400, { error: '메시지는 100자 이하로 입력하세요' });
    try {
      q.insertIlchonRequest(db, { fromId: user.id, toId: target.id, message, fromCall, toCall });
    } catch (e) {
      return json(res, 409, { error: '이미 신청이 오간 상태입니다' });
    }
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/ilchon/accept') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try { data = JSON.parse((await readBody(req)) || '{}'); } catch { return json(res, 400, { error: '요청이 올바르지 않습니다' }); }
    const rid = Number(data.request_id);
    if (!Number.isInteger(rid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const r = q.ilchonRequestGet(db, rid);
    if (!r) return json(res, 404, { error: '신청을 찾을 수 없습니다' });
    if (r.status !== 'pending') return json(res, 400, { error: '이미 처리된 신청입니다' });
    if (r.to_id !== user.id) return json(res, 403, { error: '본인의 신청만 처리할 수 있습니다' });
    const result = q.ilchonAccept(db, rid, r.from_id, r.to_id, r.from_call, r.to_call);
    if (!result.ok) return json(res, 400, { error: '이미 처리된 신청입니다' });
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/ilchon/reject') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try { data = JSON.parse((await readBody(req)) || '{}'); } catch { return json(res, 400, { error: '요청이 올바르지 않습니다' }); }
    const rid = Number(data.request_id);
    if (!Number.isInteger(rid)) return json(res, 400, { error: '요청이 올바르지 않습니다' });
    const r = q.ilchonRequestGet(db, rid);
    if (!r) return json(res, 404, { error: '신청을 찾을 수 없습니다' });
    if (r.status !== 'pending') return json(res, 400, { error: '이미 처리된 신청입니다' });
    if (r.to_id !== user.id) return json(res, 403, { error: '본인의 신청만 처리할 수 있습니다' });
    q.ilchonReject(db, rid);
    return json(res, 200, { ok: true });
  }

  // ---- v3: 프로필 수정 ----
  if (route === 'POST /api/profile/update') {
    if (!user) return json(res, 401, { error: '로그인이 필요합니다' });
    let data;
    try { data = JSON.parse((await readBody(req)) || '{}'); } catch { return json(res, 400, { error: '요청이 올바르지 않습니다' }); }
    const targetUsername = String(data.username || '');
    const target = q.userByUsername(db, targetUsername);
    if (!target) return json(res, 404, { error: '홈피를 찾을 수 없습니다' });
    if (target.id !== user.id) return json(res, 403, { error: '본인의 프로필만 수정할 수 있습니다' });
    const homeTitle = String(data.home_title || '').trim();
    const mood = String(data.mood || '');
    const profileText = String(data.profile_text || '');
    if ([...homeTitle].length < 1 || [...homeTitle].length > 20) return json(res, 400, { error: '홈피 제목은 1~20자로 입력하세요' });
    if (!MOODS.includes(mood)) return json(res, 400, { error: '기분을 목록에서 선택하세요' });
    if ([...profileText].length > 200) return json(res, 400, { error: '프로필 글은 200자 이하로 입력하세요' });
    q.updateProfile(db, user.id, homeTitle, mood, profileText);
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: '없는 요청입니다' });
}

function handlePage(req, res, url, user) {
  const p = url.pathname;
  if (p === '/' || p === '/index.html') {
    const pub = user ? q.publicUser(db, user.id) : null;
    const pendingCount = user ? q.ilchonCountReceived(db, user.id) : 0;
    return html(res, 200, pages.mainPage({ user: pub, pendingIlchonCount: pendingCount }));
  }
  if (p === '/signup') return html(res, 200, pages.signupPage({}));
  if (p === '/ilchon') {
    if (!user) {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }
    const me = q.userByUsername(db, user.username) || q.userById(db, user.id);
    const friends = q.ilchonFriends(db, user.id);
    const received = q.ilchonRequestsReceived(db, user.id);
    const sent = q.ilchonRequestsSent(db, user.id);
    return html(res, 200, pages.ilchonPage({ me, friends, received, sent }));
  }
  const pm = p.match(/^\/photo\/([a-z0-9_]+\d+_[a-f0-9]{16}\.(png|jpg))$/);
  if (pm) {
    const fp = path.join(PHOTO_DIR, pm[1]);
    if (!fp.startsWith(PHOTO_DIR + path.sep)) return html(res, 403, '권한이 없습니다');
    try {
      const buf = fs.readFileSync(fp);
      const ct = pm[2] === 'png' ? 'image/png' : 'image/jpeg';
      res.writeHead(200, { 'Content-Type': ct, 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=86400' });
      res.end(req.method === 'HEAD' ? undefined : buf);
      return;
    } catch {
      return html(res, 404, '파일을 찾을 수 없습니다');
    }
  }
  if (p === '/healthz') {
    try {
      db.prepare('SELECT 1 AS ok').get();
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('ok');
      return;
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('db error');
      return;
    }
  }
  if (p === '/hompy/wave') {
    if (!user) {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }
    const friends = q.ilchonFriends(db, user.id);
    if (!friends.length) return json(res, 200, { ok: false, error: '일촌이 없어서 갈 곳이 없어요' });
    const pick = friends[Math.floor(Math.random() * friends.length)];
    return json(res, 200, { ok: true, username: pick.username });
  }
  const m = p.match(/^\/hompy\/([a-z0-9_]{1,16})\/?$/);
  if (m) {
    if (!user) {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }
    const owner = q.userByUsername(db, m[1]);
    if (!owner) return html(res, 404, `<h1>홈피를 찾을 수 없습니다</h1><p><a href="/">메인으로</a></p>`);

    // 방문 기록: 주인 본인 제외, 같은 사람 같은 날 1회
    if (user.id !== owner.id) {
      q.addVisit(db, user.id, owner.id, todayKeyKst());
    }
    const today = q.todayCount(db, owner.id, todayKeyKst());
    const total = (q.userById(db, owner.id) || owner).total_visits;

    const tabParam = url.searchParams.get('tab');
    const tab = hompyRender.TABS.some((t) => t.id === tabParam) ? tabParam : 'home';
    let page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const { rows, total: gTotal, page: gPage } = q.guestList(db, owner.id, page, GUEST_PER_PAGE);
    const recent = q.recentGuests(db, owner.id);

    const viewParam = url.searchParams.get('view');
    const diaryId = parseInt(url.searchParams.get('diary') || '0', 10) || null;
    const photoId = parseInt(url.searchParams.get('photo') || '0', 10) || null;
    const boardId = parseInt(url.searchParams.get('board') || '0', 10) || null;

    let diaryRows = [], diaryDetail = null;
    let photoRows = [], photoDetail = null, photoComments = [];
    let boardRows = [], boardDetail = null;

    // v3 공개 범위 검사
    const viewerIsOwner = user.id === owner.id;
    const viewerIsFriend = !viewerIsOwner && q.isIlchon(db, owner.id, user.id);
    const canSeeFriends = viewerIsOwner || viewerIsFriend;
    if (tab === 'diary') {
      diaryRows = q.diaryList(db, owner.id).filter((d) => d.visibility === '전체' || (d.visibility === '일촌' && canSeeFriends));
      if (diaryId) {
        const d = q.diaryGet(db, diaryId);
        if (d && d.owner_id === owner.id) {
          if (d.visibility === '전체' || (d.visibility === '일촌' && canSeeFriends)) {
            diaryDetail = d;
          } else {
            // 존재 자체를 숨김 — 404
            return html(res, 404, `<h1>글을 찾을 수 없습니다</h1><p><a href="/hompy/${esc(owner.username)}?tab=diary">다이어리로</a></p>`);
          }
        }
      }
    }
    if (tab === 'photo') {
      if (photoId) {
        const ph = q.photoGet(db, photoId);
        if (ph && ph.owner_id === owner.id) {
          photoDetail = ph;
          photoComments = q.photoComments(db, photoId);
        }
      } else {
        photoRows = q.photoList(db, owner.id);
      }
    }
    if (tab === 'board') {
      if (boardId) {
        const b = q.boardGet(db, boardId);
        if (b && b.owner_id === owner.id) boardDetail = b;
      } else {
        boardRows = q.boardList(db, owner.id);
      }
    }

    const recentDiaries = q.recentDiaries(db, owner.id).filter((d) => d.visibility === '전체' || (d.visibility === '일촌' && canSeeFriends));
    const ownerFriends = viewerIsFriend ? q.ilchonFriends(db, owner.id) : [];
    const myFriends = viewerIsOwner ? q.ilchonFriends(db, user.id) : [];
    const myCall = viewerIsFriend ? q.ilchonCall(db, owner.id, user.id) : null;
    return html(
      res,
      200,
      hompyRender.hompyPage({
        owner, viewer: user, tab, today, total,
        guestRows: rows, guestTotal: gTotal, guestPage: gPage, guestPerPage: GUEST_PER_PAGE,
        recentGuests: recent,
        recentDiaries,
        recentPhotos: q.recentPhotos(db, owner.id),
        recentBoards: q.recentBoards(db, owner.id),
        diaryRows, diaryDetail,
        photoRows, photoDetail, photoComments,
        boardRows, boardDetail,
        ilchonFriends: myFriends.length ? myFriends : ownerFriends,
        ilchonMyCall: myCall,
        isOwner: viewerIsOwner,
        canSeeFriends,
      })
    );
  }
  return html(res, 404, `<h1>404</h1><p><a href="/">메인으로</a></p>`);
}

const server = http.createServer(async (req, res) => {
  const start = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let status = 0;
  const origEnd = res.end.bind(res);
  res.end = (...args) => {
    if (!status) status = res.statusCode;
    origEnd(...args);
  };
  res.on('finish', () => {
    const ms = Date.now() - start;
    // 쿠키·본문은 남기지 않음
    console.log(`${new Date().toISOString()} ${req.method} ${url.pathname} ${status} ${ms}ms`);
  });
  try {
    // CSRF: 상태 변경 요청(POST·PUT·PATCH·DELETE)의 Origin 이 이 사이트가 아니면 403
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      if (origin) {
        try {
          const o = new URL(origin);
          const hostHeader = req.headers.host || 'localhost';
          if (o.hostname !== hostHeader && o.hostname !== 'localhost' && !(hostHeader.startsWith('localhost') && o.hostname === '127.0.0.1')) {
            return json(res, 403, { error: '허용되지 않는 출처입니다' });
          }
        } catch {
          return json(res, 403, { error: '허용되지 않는 출처입니다' });
        }
      }
    }
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      handlePage(req, res, url, sessionUser(req));
    } else {
      json(res, 405, { error: '허용되지 않는 요청입니다' });
    }
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: '서버 오류가 발생했습니다' });
    else res.end();
    console.error('ERROR', e.stack);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`짭이월드 서버 시작: http://0.0.0.0:${PORT} (DATA_DIR=${DATA_DIR})`);
});
