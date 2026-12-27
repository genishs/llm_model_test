'use strict';
const { hompyPage } = require('./views/hompy');
const { ilchonPage } = require('./views/ilchon');
const { mainPage, signupPage } = require('./views/pages');
const { getUserByUsername } = require('./users');
const { listGuestbook, createGuestbookEntry, deleteGuestbookEntry, recentGuestbook } = require('./guestbook');
const { recordVisit } = require('./visits');
const diary = require('./diary');
const board = require('./board');
const photos = require('./photos');
const ilchon = require('./ilchon');

const deps = {
  login: () => ({ ok: false, error: '서버 오류가 발생했습니다' }),
  signup: () => ({ ok: false, error: '서버 오류가 발생했습니다' }),
  createSession: () => null,
  destroySession: () => {},
  sessionCookie: () => [],
  tokenOf: () => null,
};

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': headers['Content-Type'] || 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(data);
}

function redirect(res, location, extraHeaders = []) {
  const headers = ['Location', location];
  if (extraHeaders.length) headers.push(extraHeaders[0], extraHeaders[1]);
  res.writeHead(302, headers);
  res.end();
}

const TABS = new Set(['home', 'profile', 'diary', 'photo', 'guestbook', 'board']);

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 40000) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseForm(raw) {
  const params = new URLSearchParams(raw);
  const out = {};
  for (const [k, v] of params) out[k] = v;
  return out;
}

function flashCookie(message) {
  if (!message) return [];
  const value = encodeURIComponent(message);
  return ['Set-Cookie', `flash=${value}; Path=/; Max-Age=30; SameSite=Lax`];
}

async function handleMain(req, res, ctx) {
  const cookies = parseCookies(req);
  let flash = null;
  const extra = {};
  if (cookies.flash) {
    flash = decodeURIComponent(cookies.flash);
    extra['Set-Cookie'] = 'flash=; Path=/; Max-Age=0; SameSite=Lax';
  }
  send(res, 200, mainPage({ user: ctx.user, flash }), extra);
}

async function handleLogin(req, res) {
  const form = parseForm(await parseBody(req));
  const result = deps.login(form.username, form.password);
  if (!result.ok) {
    redirect(res, '/', flashCookie(result.error));
    return;
  }
  const token = deps.createSession(result.user.id);
  const cookie = deps.sessionCookie(token, 60 * 60 * 24 * 14);
  redirect(res, '/', cookie);
}

async function handleSignup(req, res) {
  const form = parseForm(await parseBody(req));
  const result = deps.signup(form);
  if (!result.ok) {
    redirect(res, '/signup', flashCookie(result.error));
    return;
  }
  const token = deps.createSession(result.user.id);
  const cookie = deps.sessionCookie(token, 60 * 60 * 24 * 14);
  redirect(res, '/', cookie);
}

async function handleLogout(req, res) {
  deps.destroySession(deps.tokenOf(req));
  const cookie = deps.sessionCookie('', 0);
  redirect(res, '/', cookie);
}

async function handleHompy(req, res, ctx, username, query) {
  const owner = getUserByUsername(username);
  if (!owner) {
    send(res, 404, notFoundPage());
    return;
  }
  let tab = query.get('tab') || 'home';
  if (!TABS.has(tab)) tab = 'home';

  const visitorKey = ctx.user ? `user:${ctx.user.id}` : `anon:${ctx.clientIp}`;
  recordVisit(owner.id, owner.id, visitorKey);
  const fresh = getUserByUsername(username);

  const viewerId = ctx.user ? ctx.user.id : null;
  const isOwner = Boolean(viewerId && viewerId === owner.id);
  const isFriend = !isOwner && ilchon.isIlchon(owner.id, viewerId);

  const page = Math.max(1, Number.parseInt(query.get('page') || '1', 10) || 1);
  const guestbook = tab === 'home' ? recentGuestbook(owner.id, 3) : listGuestbook(owner.id, page);

  const data = { guestbook, isFriend };
  if (tab === 'home') {
    data.recentDiary = diary.recentDiary(owner.id, 3, viewerId, isFriend);
    data.recentPhotos = photos.recentPhotos(owner.id, 3);
    data.recentBoard = board.recentBoard(owner.id, 3);
  } else if (tab === 'diary') {
    const id = Number.parseInt(query.get('entry') || '', 10);
    data.entries = diary.listDiary(owner.id, viewerId, isFriend);
    data.detail = null;
    if (Number.isInteger(id)) {
      const entry = diary.getDiaryEntry(owner.id, id, viewerId, isFriend);
      if (!entry) {
        send(res, 404, notFoundPage());
        return;
      }
      if (entry.denied) {
        send(res, 403, { ok: false, error: '이 다이어리 글은 공개 범위가 제한되어 볼 수 없습니다' }, jsonHeader());
        return;
      }
      data.detail = entry;
    }
  } else if (tab === 'board') {
    const id = Number.parseInt(query.get('post') || '', 10);
    data.posts = board.listBoard(owner.id);
    data.detail = Number.isInteger(id) ? board.getBoardPost(owner.id, id) : null;
  } else if (tab === 'photo') {
    const id = Number.parseInt(query.get('photo') || '', 10);
    data.photos = photos.listPhotos(owner.id);
    data.detail = Number.isInteger(id) ? photos.getPhoto(owner.id, id) : null;
  }

  if (ctx.user) {
    data.ilchonStatus = ilchon.relationshipState(owner.id, ctx.user.id);
    data.incomingCount = ilchon.countIncoming(ctx.user.id);
  }

  const cookies = parseCookies(req);
  const flash = query.get('err') || (cookies.flash ? decodeURIComponent(cookies.flash) : null);
  const extra = {};
  if (cookies.flash) {
    extra['Set-Cookie'] = 'flash=; Path=/; Max-Age=0; SameSite=Lax';
  }
  send(res, 200, hompyPage({ owner: fresh, viewer: ctx.user, tab, flash, data }), extra);
}

async function handleGuestbookCreate(req, res, ctx, username) {
  const form = parseForm(await parseBody(req));
  const owner = getUserByUsername(username);
  if (!owner) {
    send(res, 404, notFoundPage());
    return;
  }
  if (!ctx.user) {
    redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook`, flashCookie('로그인 후 방명록을 남길 수 있습니다'));
    return;
  }
  const result = createGuestbookEntry(owner.id, ctx.user.id, form.body);
  if (!result.ok) {
    redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook`, flashCookie(result.error));
    return;
  }
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook`);
}

async function handleGuestbookDelete(req, res, ctx, username, entryId) {
  const owner = getUserByUsername(username);
  if (!owner) {
    send(res, 404, notFoundPage());
    return;
  }
  if (!ctx.user) {
    send(res, 403, { ok: false, error: '로그인이 필요합니다' }, { 'Content-Type': 'application/json; charset=utf-8' });
    return;
  }
  const result = deleteGuestbookEntry(entryId, ctx.user.id, owner.id);
  if (!result.ok) {
    send(res, 403, { ok: false, error: result.error }, { 'Content-Type': 'application/json; charset=utf-8' });
    return;
  }
  send(res, 200, { ok: true }, { 'Content-Type': 'application/json; charset=utf-8' });
}

const MAX_UPLOAD_BODY = 400 * 1024;

function parseRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(contentType || ''));
  if (!m) return null;
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const fields = {};
  let file = null;
  let start = 0;
  while (true) {
    const idx = buf.indexOf(boundary, start);
    if (idx < 0) break;
    const part = buf.subarray(start, idx);
    start = idx + boundary.length;
    if (part[0] === 0x2d && part[1] === 0x2d) break;
    if (part[0] === 0x0d && part[1] === 0x0a) {
      let body = part.subarray(2);
      if (body.length >= 2 && body[body.length - 2] === 0x0d && body[body.length - 1] === 0x0a) body = body.subarray(0, body.length - 2);
      const sep = body.indexOf(Buffer.from('\r\n\r\n'));
      if (sep < 0) continue;
      const header = body.subarray(0, sep).toString('utf8');
      const content = body.subarray(sep + 4);
      const nameM = /name="([^"]*)"/i.exec(header);
      const name = nameM ? nameM[1] : '';
      const fileM = /filename="([^"]*)"/i.exec(header);
      if (fileM && name) {
        file = { field: name, filename: fileM[1], data: content };
      } else if (name) {
        fields[name] = content.toString('utf8');
      }
    }
  }
  return { fields, file };
}

function featureRedirect(res, username, tab, error) {
  const q = `?tab=${tab}${error ? `&err=${encodeURIComponent(error)}` : ''}`;
  redirect(res, `/hompy/${encodeURIComponent(username)}${q}`);
}

async function handleDiaryCreate(req, res, ctx, username) {
  if (!ctx.user) return featureRedirect(res, username, 'diary', '로그인 후 다이어리를 쓸 수 있습니다');
  const owner = getUserByUsername(username);
  if (!owner) return send(res, 404, notFoundPage());
  if (ctx.user.id !== owner.id) return featureRedirect(res, username, 'diary', '홈피 주인만 다이어리를 쓸 수 있습니다');
  const form = parseForm(await parseBody(req));
  const result = diary.createDiary(owner.id, {
    date: form.date,
    title: form.title,
    body: form.body,
    visibility: form.visibility,
  });
  if (!result.ok) return featureRedirect(res, username, 'diary', result.error);
  featureRedirect(res, username, 'diary');
}

async function handleDiaryDelete(req, res, ctx, username, entryId) {
  if (!ctx.user) return send(res, 403, { ok: false, error: '로그인이 필요합니다' }, jsonHeader());
  const owner = getUserByUsername(username);
  if (!owner) return send(res, 404, notFoundPage());
  if (ctx.user.id !== owner.id) return send(res, 403, { ok: false, error: '삭제할 권한이 없습니다' }, jsonHeader());
  const result = diary.deleteDiary(owner.id, entryId);
  if (!result.ok) return send(res, 404, { ok: false, error: result.error }, jsonHeader());
  send(res, 200, { ok: true }, jsonHeader());
}

async function handleBoardCreate(req, res, ctx, username) {
  if (!ctx.user) return featureRedirect(res, username, 'board', '로그인 후 게시판을 쓸 수 있습니다');
  const owner = getUserByUsername(username);
  if (!owner) return send(res, 404, notFoundPage());
  if (ctx.user.id !== owner.id) return featureRedirect(res, username, 'board', '홈피 주인만 게시판을 쓸 수 있습니다');
  const form = parseForm(await parseBody(req));
  const result = board.createBoardPost(owner.id, { title: form.title, body: form.body });
  if (!result.ok) return featureRedirect(res, username, 'board', result.error);
  featureRedirect(res, username, 'board');
}

async function handleBoardDelete(req, res, ctx, username, postId) {
  if (!ctx.user) return send(res, 403, { ok: false, error: '로그인이 필요합니다' }, jsonHeader());
  const owner = getUserByUsername(username);
  if (!owner) return send(res, 404, notFoundPage());
  if (ctx.user.id !== owner.id) return send(res, 403, { ok: false, error: '삭제할 권한이 없습니다' }, jsonHeader());
  const result = board.deleteBoardPost(owner.id, postId);
  if (!result.ok) return send(res, 404, { ok: false, error: result.error }, jsonHeader());
  send(res, 200, { ok: true }, jsonHeader());
}

async function handlePhotoUpload(req, res, ctx, username) {
  if (!ctx.user) return featureRedirect(res, username, 'photo', '로그인 후 사진을 올릴 수 있습니다');
  const owner = getUserByUsername(username);
  if (!owner) return send(res, 404, notFoundPage());
  if (ctx.user.id !== owner.id) return featureRedirect(res, username, 'photo', '홈피 주인만 사진을 올릴 수 있습니다');
  let parsed;
  try {
    const raw = await parseRawBody(req, MAX_UPLOAD_BODY);
    const multipart = parseMultipart(raw, req.headers['content-type']);
    if (multipart && multipart.file) {
      parsed = { title: multipart.fields.title || '', data: multipart.file.data };
    } else {
      const form = JSON.parse(raw.toString('utf8') || '{}');
      const data = typeof form.data === 'string' ? Buffer.from(form.data, 'base64') : Buffer.alloc(0);
      parsed = { title: form.title || '', data };
    }
  } catch (err) {
    return featureRedirect(res, username, 'photo', '업로드 형식이 올바르지 않습니다');
  }
  const result = photos.createPhoto(owner.id, parsed);
  if (!result.ok) return featureRedirect(res, username, 'photo', result.error);
  featureRedirect(res, username, 'photo');
}

async function handlePhotoDelete(req, res, ctx, username, photoId) {
  if (!ctx.user) return send(res, 403, { ok: false, error: '로그인이 필요합니다' }, jsonHeader());
  const owner = getUserByUsername(username);
  if (!owner) return send(res, 404, notFoundPage());
  if (ctx.user.id !== owner.id) return send(res, 403, { ok: false, error: '삭제할 권한이 없습니다' }, jsonHeader());
  const result = photos.deletePhoto(owner.id, photoId);
  if (!result.ok) return send(res, 404, { ok: false, error: result.error }, jsonHeader());
  send(res, 200, { ok: true }, jsonHeader());
}

function jsonHeader() {
  return { 'Content-Type': 'application/json; charset=utf-8' };
}

function handleIlchonPage(req, res, ctx) {
  if (!ctx.user) return redirect(res, '/');
  const me = getUserByUsername(ctx.user.username);
  const incoming = ilchon.listIncoming(ctx.user.id);
  const outgoing = ilchon.listOutgoing(ctx.user.id);
  const partners = ilchon.listIlchons(ctx.user.id);
  const cookies = parseCookies(req);
  const flash = cookies.flash ? decodeURIComponent(cookies.flash) : null;
  const extra = {};
  if (cookies.flash) extra['Set-Cookie'] = 'flash=; Path=/; Max-Age=0; SameSite=Lax';
  send(
    res,
    200,
    ilchonPage({ me, incoming, outgoing, partners, flash }),
    extra
  );
}

function ilchonRedirect(res, username, error) {
  const q = error ? `?err=${encodeURIComponent(error)}` : '';
  redirect(res, `/hompy/${encodeURIComponent(username)}${q}`);
}

async function handleIlchonRequest(req, res, ctx, targetUsername) {
  if (!ctx.user) return ilchonRedirect(res, targetUsername, '로그인 후 일촌을 신청할 수 있습니다');
  const target = getUserByUsername(targetUsername);
  if (!target) return send(res, 404, notFoundPage());
  const form = parseForm(await parseBody(req));
  const result = ilchon.createRequest(ctx.user.id, target.id, {
    message: form.message,
    nameForOther: form.nameForOther,
    nameFromOther: form.nameFromOther,
  });
  if (!result.ok) return ilchonRedirect(res, targetUsername, result.error);
  ilchonRedirect(res, targetUsername);
}

function handleIlchonDecide(req, res, ctx, requestId, action) {
  if (!ctx.user) {
    return send(res, 403, { ok: false, error: '로그인이 필요합니다' }, jsonHeader());
  }
  const result = action === 'accept' ? ilchon.acceptRequest(requestId, ctx.user.id) : ilchon.rejectRequest(requestId, ctx.user.id);
  if (!result.ok) {
    return send(res, result.status || 403, { ok: false, error: result.error }, jsonHeader());
  }
  send(res, 200, { ok: true }, jsonHeader());
}

function notFoundPage() {
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>찾을 수 없습니다</title><link rel="stylesheet" href="/css/main.css"></head><body class="site"><div class="site"><header class="site-head"></header><section class="site-body"><h2>페이지를 찾을 수 없습니다</h2><p><a href="/">메인으로</a></p></section></div></body></html>`;
}

function wireFull(newDeps) {
  Object.assign(deps, newDeps);
}

module.exports = {
  wireFull,
  handleMain,
  handleSignupPage: async function (req, res) {
    const cookies = parseCookies(req);
    let flash = null;
    const extra = {};
    if (cookies.flash) {
      flash = decodeURIComponent(cookies.flash);
      extra['Set-Cookie'] = 'flash=; Path=/; Max-Age=0; SameSite=Lax';
    }
    send(res, 200, signupPage({ flash }), extra);
  },
  handleLogin,
  handleSignup,
  handleLogout,
  handleHompy,
  handleGuestbookCreate,
  handleGuestbookDelete,
  handleDiaryCreate,
  handleDiaryDelete,
  handleBoardCreate,
  handleBoardDelete,
  handlePhotoUpload,
  handlePhotoDelete,
  handleIlchonPage,
  handleIlchonRequest,
  handleIlchonDecide,
  parseCookies,
  send,
  redirect,
  notFoundPage,
};
