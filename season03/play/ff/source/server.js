'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Buffer } = require('node:buffer');

const config = require('./src/config');
const { getDb, closeDb } = require('./src/db');
const { healthcheck } = require('./src/health');
const services = require('./src/services');
const sessions = require('./src/sessions');
const store = require('./src/store');
const pages = require('./src/pages');
const uploads = require('./src/uploads');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const TAB_KEYS = new Set(['home', 'profile', 'diary', 'photo', 'guestbook', 'board']);
const USERNAME_PATTERN = '[a-z0-9_]{4,16}';
const STATE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function send(res, status, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': buf.length, ...headers });
  res.end(buf);
}

function sendHtml(res, status, html, headers = {}) {
  const buf = Buffer.from(html);
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length, ...headers });
  res.end(buf);
}

function sendJson(res, status, obj, headers = {}) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', ...headers });
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, { Location: location, ...extraHeaders });
  res.end();
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseForm(raw, contentType) {
  if (typeof raw !== 'string') return {};
  if ((contentType || '').includes('application/json')) {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(raw);
  const out = {};
  for (const [k, v] of params) out[k] = v;
  return out;
}

function serveStatic(req, res, urlPath) {
  const rel = urlPath.replace(/^\/assets\//, '');
  if (!rel || rel.includes('..') || rel.startsWith('/')) return send(res, 404, 'Not found');
  const filePath = path.join(PUBLIC_DIR, 'assets', rel);
  if (!filePath.startsWith(path.join(PUBLIC_DIR, 'assets'))) return send(res, 404, 'Not found');
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': data.length });
    res.end(data);
  });
}

function wantsJson(req, url) {
  const accept = req.headers.accept || '';
  if (accept.includes('application/json')) return true;
  if ((req.headers['x-requested-with'] || '') === 'fetch') return true;
  return url.searchParams.get('format') === 'json';
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname.startsWith('/assets/')) return serveStatic(req, res, pathname);

  const viewer = sessions.currentUserFromRequest(req);

  const photoFileMatch = pathname.match(/^\/photo-file\/(\d+)$/);
  if (photoFileMatch && req.method === 'GET') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const photo = store.getPhoto(Number(photoFileMatch[1]));
    if (!photo) return send(res, 404, 'Not found');
    const filePath = path.join(config.photosDir, path.basename(photo.file_name));
    if (!filePath.startsWith(config.photosDir)) return send(res, 404, 'Not found');
    fs.readFile(filePath, (err, data) => {
      if (err) return send(res, 404, 'Not found');
      res.writeHead(200, { 'Content-Type': photo.mime, 'Content-Length': data.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' });
      res.end(data);
    });
    return undefined;
  }

  if (pathname === '/healthz') {
    try {
      const info = healthcheck();
      return sendJson(res, 200, { status: 'ok', users: info.users });
    } catch {
      return sendJson(res, 500, { status: 'error' });
    }
  }

  if (pathname === '/' && req.method === 'GET') {
    return sendHtml(res, 200, pages.renderMain({ user: viewer, notice: url.searchParams.get('notice') || null }));
  }

  if (pathname === '/signup') {
    if (req.method === 'GET') return sendHtml(res, 200, pages.renderSignup({}));
    if (req.method === 'POST') {
      const raw = await readBody(req);
      const form = parseForm(raw, req.headers['content-type']);
      const result = services.signup({
        username: typeof form.username === 'string' ? form.username.trim() : '',
        password: typeof form.password === 'string' ? form.password : '',
        passwordConfirm: typeof form.passwordConfirm === 'string' ? form.passwordConfirm : '',
        nickname: typeof form.nickname === 'string' ? form.nickname : '',
      });
      if (!result.ok) {
        if (wantsJson(req, url)) return sendJson(res, 400, { error: result.error });
        return sendHtml(res, 400, pages.renderSignup({ error: result.error, values: form }));
      }
      const cookie = sessions.sessionCookie(result.session.token);
      if (wantsJson(req, url)) return sendJson(res, 200, { ok: true, username: result.user.username }, { 'Set-Cookie': cookie });
      return redirect(res, '/', { 'Set-Cookie': cookie });
    }
    return send(res, 405, 'Method not allowed');
  }

  if (pathname === '/login' && req.method === 'POST') {
    const raw = await readBody(req);
    const form = parseForm(raw, req.headers['content-type']);
    const result = services.login({
      username: typeof form.username === 'string' ? form.username : '',
      password: typeof form.password === 'string' ? form.password : '',
    });
    if (!result.ok) {
      if (wantsJson(req, url)) return sendJson(res, 401, { error: result.error });
      return sendHtml(res, 401, pages.renderMain({ user: null, notice: result.error }), { 'Set-Cookie': sessions.clearSessionCookie() });
    }
    const cookie = sessions.sessionCookie(result.session.token);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true, username: result.user.username }, { 'Set-Cookie': cookie });
    const next = typeof form.next === 'string' && form.next.startsWith('/hompy/') ? form.next : '/';
    return redirect(res, next, { 'Set-Cookie': cookie });
  }

  if (pathname === '/logout') {
    if (req.method === 'POST' || req.method === 'GET') {
      if (viewer) sessions.destroySession(viewer.sessionToken);
      if (wantsJson(req, url)) return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessions.clearSessionCookie() });
      return redirect(res, '/', { 'Set-Cookie': sessions.clearSessionCookie() });
    }
    return send(res, 405, 'Method not allowed');
  }

  if (pathname === '/ilchon') {
    if (!viewer) return redirect(res, '/?notice=' + encodeURIComponent('로그인이 필요합니다'));
    if (req.method === 'GET') {
      return sendHtml(
        res,
        200,
        pages.renderIlchonPage({ user: viewer, error: null, notice: url.searchParams.get('notice') || null })
      );
    }
    return send(res, 405, 'Method not allowed');
  }

  const ilchonAcceptMatch = pathname.match(/^\/ilchon\/request\/(\d+)\/accept$/);
  if (ilchonAcceptMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const request = store.getRequest(Number(ilchonAcceptMatch[1]));
    if (!request) return send(res, 404, '신청이 없습니다');
    if (request.to_user_id !== viewer.id) return send(res, 403, '본인이 받은 신청만 처리할 수 있습니다');
    const result = store.acceptRequest(request.id);
    if (!result.ok) return ilchonError(req, res, url, result.error);
    return redirect(res, `/ilchon?notice=${encodeURIComponent(result.already ? '이미 일촌입니다' : '일촌이 되었습니다')}`);
  }

  const ilchonRejectMatch = pathname.match(/^\/ilchon\/request\/(\d+)\/reject$/);
  if (ilchonRejectMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const request = store.getRequest(Number(ilchonRejectMatch[1]));
    if (!request) return send(res, 404, '신청이 없습니다');
    if (request.to_user_id !== viewer.id) return send(res, 403, '본인이 받은 신청만 처리할 수 있습니다');
    store.deleteRequest(request.id);
    return redirect(res, `/ilchon?notice=${encodeURIComponent('신청을 거절했습니다')}`);
  }

  const ilchonPostMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/ilchon$`));
  if (ilchonPostMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const owner = store.getUserByUsername(ilchonPostMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    const form = parseForm(await readBody(req), req.headers['content-type']);
    return handleIlchonRequest(req, res, url, owner, viewer, form);
  }

  const randomMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/random$`));
  if (randomMatch && !STATE_METHODS.has(req.method)) {
    if (!viewer) return redirect(res, '/?notice=' + encodeURIComponent('로그인이 필요합니다'));
    const owner = store.getUserByUsername(randomMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    const picked = store.randomIlchonOf(owner.id, viewer.id);
    if (!picked) {
      if (wantsJson(req, url)) return sendJson(res, 200, { ok: false, message: '갈 곳이 없어요' });
      return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=home&notice=${encodeURIComponent('갈 곳이 없어요')}`);
    }
    if (wantsJson(req, url)) {
      return sendJson(res, 200, { ok: true, username: picked.username, nickname: picked.nickname });
    }
    return redirect(res, `/hompy/${encodeURIComponent(picked.username)}?tab=home`);
  }

  const profileMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/profile$`));
  if (profileMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const owner = store.getUserByUsername(profileMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    if (owner.id !== viewer.id) return send(res, 403, '이 홈피의 주인만 프로필을 수정할 수 있습니다');
    const form = parseForm(await readBody(req), req.headers['content-type']);
    const hompyTitle = typeof form.hompy_title === 'string' ? form.hompy_title.trim() : '';
    const mood = typeof form.mood === 'string' ? form.mood.trim() : '';
    const profileText = typeof form.profile_text === 'string' ? form.profile_text.replace(/\r\n/g, '\n') : '';
    if (!hompyTitle || hompyTitle.length > config.hompyTitleMaxLength) {
      return tabError(req, res, owner, viewer, 'profile', `홈피 제목은 1~${config.hompyTitleMaxLength}자여야 합니다`);
    }
    if (!config.moods.includes(mood)) {
      return tabError(req, res, owner, viewer, 'profile', '기분은 목록에 있는 값 중 하나여야 합니다');
    }
    if (profileText.length > config.profileTextMaxLength) {
      return tabError(req, res, owner, viewer, 'profile', `프로필 글은 ${config.profileTextMaxLength}자까지 쓸 수 있습니다`);
    }
    store.updateProfile(owner.id, { hompyTitle, mood, profileText });
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=profile&notice=${encodeURIComponent('프로필을 저장했습니다')}`);
  }

  const hompyMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})$`));
  if (hompyMatch) {
    const usernameFromPath = hompyMatch[1];
    const owner = store.getUserByUsername(usernameFromPath);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    if (!viewer) return redirect(res, '/?notice=' + encodeURIComponent('로그인이 필요합니다'));

    let tab = url.searchParams.get('tab') || 'home';
    if (!TAB_KEYS.has(tab)) tab = 'home';
    const pageParam = Number(url.searchParams.get('page') || '1');
    const detailId = Number(url.searchParams.get('id') || '0') || null;

    if (viewer) {
      store.recordVisit(owner.id, viewer.id);
    }

    const freshOwner = store.getUserByUsername(usernameFromPath);
    return sendHtml(
      res,
      200,
      pages.renderHompyWindow({ owner: freshOwner, viewer, tab, guestbookPage: pageParam, error: url.searchParams.get('error') || null, detailId, notice: url.searchParams.get('notice') || null })
    );
  }

  const gbPostMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/guestbook$`));
  if (gbPostMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const owner = store.getUserByUsername(gbPostMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    const raw = await readBody(req);
    const form = parseForm(raw, req.headers['content-type']);
    const body = typeof form.body === 'string' ? form.body : '';
    const trimmed = body.trim();
    if (!trimmed) {
      return respondGuestbookError(req, res, url, owner, viewer, '방명록 내용을 입력해 주세요');
    }
    if (trimmed.length > config.guestbookMaxLength) {
      return respondGuestbookError(req, res, url, owner, viewer, `방명록은 ${config.guestbookMaxLength}자까지 쓸 수 있습니다`);
    }
    store.createGuestbookEntry(owner.id, viewer.id, trimmed);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=guestbook`);
  }

  const gbDeleteMatch = pathname.match(/^\/guestbook\/(\d+)\/delete$/);
  if (gbDeleteMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const entryId = Number(gbDeleteMatch[1]);
    const entry = store.getGuestbookEntry(entryId);
    if (!entry) return send(res, 404, '글이 없습니다');
    const owner = getOwnerById(entry.hompy_user_id);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    if (entry.author_user_id !== viewer.id && entry.hompy_user_id !== viewer.id) {
      return send(res, 403, '삭제할 권한이 없습니다');
    }
    store.deleteGuestbookEntry(entryId);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=guestbook`);
  }

  const diaryPostMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/diary$`));
  if (diaryPostMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const owner = store.getUserByUsername(diaryPostMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    if (owner.id !== viewer.id) return send(res, 403, '이 홈피의 주인만 다이어리에 쓸 수 있습니다');
    const form = parseForm(await readBody(req), req.headers['content-type']);
    const title = typeof form.title === 'string' ? form.title.trim() : '';
    const body = typeof form.body === 'string' ? form.body.replace(/\r\n/g, '\n') : '';
    let entryDate = typeof form.entry_date === 'string' ? form.entry_date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) entryDate = store.seoulDateParts();
    if (!title || title.length > config.diaryTitleMaxLength) {
      return tabError(req, res, owner, viewer, 'diary', `제목은 1~${config.diaryTitleMaxLength}자여야 합니다`);
    }
    if (!body.trim() || body.length > config.diaryBodyMaxLength) {
      return tabError(req, res, owner, viewer, 'diary', `본문은 1~${config.diaryBodyMaxLength}자까지 쓸 수 있습니다`);
    }
    const visibility = typeof form.visibility === 'string' ? form.visibility.trim() : '전체';
    if (!store.isValidVisibility(visibility)) {
      return tabError(req, res, owner, viewer, 'diary', '공개 범위는 전체·일촌·비공개 중 하나여야 합니다');
    }
    store.createDiaryEntry(owner.id, { title, body, entryDate, visibility });
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=diary&notice=${encodeURIComponent('다이어리에 저장했습니다')}`);
  }

  const diaryDeleteMatch = pathname.match(/^\/diary\/(\d+)\/delete$/);
  if (diaryDeleteMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const entry = store.getDiaryEntry(Number(diaryDeleteMatch[1]));
    if (!entry) return send(res, 404, '글이 없습니다');
    if (entry.hompy_user_id !== viewer.id) return send(res, 403, '삭제할 권한이 없습니다');
    store.deleteDiaryEntry(entry.id);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(viewer.username)}?tab=diary`);
  }

  const boardPostMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/board$`));
  if (boardPostMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const owner = store.getUserByUsername(boardPostMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    if (owner.id !== viewer.id) return send(res, 403, '이 홈피의 주인만 게시판에 쓸 수 있습니다');
    const form = parseForm(await readBody(req), req.headers['content-type']);
    const title = typeof form.title === 'string' ? form.title.trim() : '';
    const body = typeof form.body === 'string' ? form.body.replace(/\r\n/g, '\n') : '';
    if (!title || title.length > config.boardTitleMaxLength) {
      return tabError(req, res, owner, viewer, 'board', `제목은 1~${config.boardTitleMaxLength}자여야 합니다`);
    }
    if (!body.trim() || body.length > config.boardBodyMaxLength) {
      return tabError(req, res, owner, viewer, 'board', `본문은 1~${config.boardBodyMaxLength}자까지 쓸 수 있습니다`);
    }
    store.createBoardPost(owner.id, { title, body });
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=board&notice=${encodeURIComponent('게시판에 저장했습니다')}`);
  }

  const boardDeleteMatch = pathname.match(/^\/board\/(\d+)\/delete$/);
  if (boardDeleteMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const post = store.getBoardPost(Number(boardDeleteMatch[1]));
    if (!post) return send(res, 404, '글이 없습니다');
    if (post.hompy_user_id !== viewer.id) return send(res, 403, '삭제할 권한이 없습니다');
    store.deleteBoardPost(post.id);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(viewer.username)}?tab=board`);
  }

  const photoPostMatch = pathname.match(new RegExp(`^/hompy/(${USERNAME_PATTERN})/photo$`));
  if (photoPostMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const owner = store.getUserByUsername(photoPostMatch[1]);
    if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
    if (owner.id !== viewer.id) return send(res, 403, '이 홈피의 주인만 사진을 올릴 수 있습니다');
    let upload;
    try {
      upload = await uploads.readUploadFields(req);
    } catch (err) {
      if (err && err.code === 'too_large') return tabError(req, res, owner, viewer, 'photo', `사진은 ${config.photoMaxBytes}바이트 이하여야 합니다`);
      throw err;
    }
    if (upload.error) return tabError(req, res, owner, viewer, 'photo', upload.error);
    const title = typeof upload.fields.title === 'string' ? upload.fields.title.trim() : '';
    if (!title || title.length > config.photoTitleMaxLength) {
      return tabError(req, res, owner, viewer, 'photo', `사진 제목은 1~${config.photoTitleMaxLength}자여야 합니다`);
    }
    const buffer = upload.file && Buffer.isBuffer(upload.file.content) ? upload.file.content : Buffer.alloc(0);
    if (!buffer.length) return tabError(req, res, owner, viewer, 'photo', '사진 파일을 골라 주세요');
    if (buffer.length > config.photoMaxBytes) {
      return tabError(req, res, owner, viewer, 'photo', `사진은 ${config.photoMaxBytes}바이트 이하여야 합니다`);
    }
    const mime = uploads.detectImage(buffer);
    if (!mime) return tabError(req, res, owner, viewer, 'photo', 'PNG·JPEG 파일만 올릴 수 있습니다');
    store.createPhoto(owner.id, { title, buffer, mime });
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=photo&notice=${encodeURIComponent('사진을 올렸습니다')}`);
  }

  const photoDeleteMatch = pathname.match(/^\/photo\/(\d+)\/delete$/);
  if (photoDeleteMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const photo = store.getPhoto(Number(photoDeleteMatch[1]));
    if (!photo) return send(res, 404, '사진이 없습니다');
    if (photo.hompy_user_id !== viewer.id) return send(res, 403, '삭제할 권한이 없습니다');
    const owner = store.getUserByUsername(viewer.username);
    store.deletePhoto(photo.id);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(viewer.username)}?tab=photo`);
  }

  const photoCommentPostMatch = pathname.match(/^\/photo\/(\d+)\/comment$/);
  if (photoCommentPostMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const photo = store.getPhoto(Number(photoCommentPostMatch[1]));
    if (!photo) return send(res, 404, '사진이 없습니다');
    const form = parseForm(await readBody(req), req.headers['content-type']);
    const body = typeof form.body === 'string' ? form.body.trim() : '';
    if (!body) return photoCommentError(req, res, url, photo, viewer, '댓글 내용을 입력해 주세요');
    if (body.length > config.photoCommentMaxLength) {
      return photoCommentError(req, res, url, photo, viewer, `댓글은 ${config.photoCommentMaxLength}자까지 쓸 수 있습니다`);
    }
    store.createPhotoComment(photo.id, viewer.id, body);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(ownerUsernameOf(photo))}?tab=photo&id=${photo.id}`);
  }

  const photoCommentDeleteMatch = pathname.match(/^\/photo-comment\/(\d+)\/delete$/);
  if (photoCommentDeleteMatch && req.method === 'POST') {
    if (!viewer) return send(res, 401, '로그인이 필요합니다');
    const comment = store.getPhotoComment(Number(photoCommentDeleteMatch[1]));
    if (!comment) return send(res, 404, '댓글이 없습니다');
    const photo = store.getPhoto(comment.photo_id);
    if (!photo) return send(res, 404, '사진이 없습니다');
    if (comment.author_user_id !== viewer.id && photo.hompy_user_id !== viewer.id) {
      return send(res, 403, '삭제할 권한이 없습니다');
    }
    store.deletePhotoComment(comment.id);
    if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
    return redirect(res, `/hompy/${encodeURIComponent(ownerUsernameOf(photo))}?tab=photo&id=${photo.id}`);
  }

  return send(res, 404, 'Not found');
}

function ownerUsernameOf(photo) {
  const row = getDb().prepare('SELECT username FROM users WHERE id = ?').get(photo.hompy_user_id);
  return row ? row.username : '';
}

function tabError(req, res, owner, viewer, tab, message) {
  if (wantsJson(req, new URL(req.url, `http://${req.headers.host || 'localhost'}`))) return sendJson(res, 400, { error: message });
  return sendHtml(res, 400, pages.renderHompyWindow({ owner, viewer, tab, guestbookPage: 1, error: message }));
}

function photoCommentError(req, res, url, photo, viewer, message) {
  if (wantsJson(req, url)) return sendJson(res, 400, { error: message });
  const owner = getDb().prepare('SELECT id, username, nickname, mood, mood_note, profile_text, hompy_title, total_visits, created_at FROM users WHERE id = ?').get(photo.hompy_user_id);
  if (!owner) return send(res, 404, '찾을 수 없는 미니홈피입니다');
  return sendHtml(res, 400, pages.renderHompyWindow({ owner, viewer, tab: 'photo', guestbookPage: 1, error: message, detailId: photo.id }));
}

function ilchonError(req, res, url, message) {
  if (wantsJson(req, url)) return sendJson(res, 400, { error: message });
  return sendHtml(res, 400, pages.renderIlchonPage({ user: sessions.currentUserFromRequest(req), error: message, notice: null }));
}

function handleIlchonRequest(req, res, url, owner, viewer, form) {
  const fail = (message) => {
    if (wantsJson(req, url)) return sendJson(res, 400, { error: message });
    return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=home&error=${encodeURIComponent(message)}`);
  };
  if (viewer.id === owner.id) return fail('자기 자신에게는 일촌을 신청할 수 없습니다');
  if (store.areIlchon(owner.id, viewer.id)) return fail('이미 일촌입니다');
  if (store.hasPendingRequestBetween(owner.id, viewer.id)) return fail('이미 일촌 신청이 오간 상태입니다');
  const message = typeof form.message === 'string' ? form.message.trim() : '';
  const fromName = typeof form.from_name === 'string' ? form.from_name.trim() : '';
  const toName = typeof form.to_name === 'string' ? form.to_name.trim() : '';
  if (message.length > config.ilchonMessageMaxLength) return fail(`메시지는 ${config.ilchonMessageMaxLength}자까지 쓸 수 있습니다`);
  if (!fromName || fromName.length > config.ilchonNameMaxLength) return fail(`내가 상대를 부를 이름은 1~${config.ilchonNameMaxLength}자여야 합니다`);
  if (!toName || toName.length > config.ilchonNameMaxLength) return fail(`상대가 나를 부를 이름은 1~${config.ilchonNameMaxLength}자여야 합니다`);
  const created = store.createIlchonRequest(viewer.id, owner.id, { message, fromName, toName });
  if (!created.ok) return fail(created.error || '일촌 신청을 보내지 못했습니다');
  if (wantsJson(req, url)) return sendJson(res, 200, { ok: true });
  return redirect(res, `/hompy/${encodeURIComponent(owner.username)}?tab=home&notice=${encodeURIComponent('일촌 신청을 보냈습니다')}`);
}

function getOwnerById(userId) {
  const row = getDb().prepare('SELECT id, username, nickname, mood, mood_note, profile_text, hompy_title, total_visits, created_at FROM users WHERE id = ?').get(userId);
  return row || null;
}

function respondGuestbookError(req, res, url, owner, viewer, message) {
  if (wantsJson(req, url)) return sendJson(res, 400, { error: message });
  const pageParam = Number(url.searchParams.get('page') || '1');
  return sendHtml(res, 400, pages.renderHompyWindow({ owner, viewer, tab: 'guestbook', guestbookPage: pageParam, error: message }));
}

function logRequest(req, res, startAt, err) {
  const ms = Date.now() - startAt;
  const status = err ? 500 : res.statusCode || 0;
  const line = `${new Date().toISOString()} ${req.method} ${req.url} ${status} ${ms}ms`;
  process.stdout.write(line + '\n');
}

const server = http.createServer((req, res) => {
  const startAt = Date.now();
  let finished = false;
  const done = (err) => {
    if (finished) return;
    finished = true;
    logRequest(req, res, startAt, err);
  };
  res.on('finish', () => done(null));
  handle(req, res).catch((err) => {
    process.stderr.write(`ERROR ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : 'unknown'}\n`);
    if (!res.headersSent) send(res, 500, '서버 오류가 발생했습니다');
    done(err);
  });
});

getDb();

server.listen(config.port, config.host, () => {
  process.stdout.write(`짭이월드 listening on http://${config.host}:${config.port} (data: ${config.dataDir})\n`);
});

function shutdown() {
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
