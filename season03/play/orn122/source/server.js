'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { parse: qsParse } = require('node:querystring');

const { PORT, DATA_DIR } = require('./src/config');
const { db, PHOTOS_DIR } = require('./src/db'); // initialise DB + schema + seed on load
const auth = require('./src/auth');
const models = require('./src/models');
const { renderMain, renderSignup, renderHompy, renderIlchon } = require('./src/render');
const { koreaDateKey, nowIso } = require('./src/util');

const STATIC = path.join(__dirname, 'public');
const MAX_BODY = 4 * 1024 * 1024; // base64 upload overhead headroom

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function send(res, code, type, body, setCookie) {
  const h = { 'Content-Type': type };
  if (setCookie) h['Set-Cookie'] = setCookie;
  res.writeHead(code, h);
  res.end(body);
}
function html(res, code, str, setCookie) { send(res, code, 'text/html; charset=utf-8', str, setCookie); }
function redirect(res, code, location, setCookie) {
  const h = { Location: location };
  if (setCookie) h['Set-Cookie'] = setCookie;
  res.writeHead(code, h); res.end();
}
function noauth(res, location) {
  // Unauthenticated access to protected pages -> go to main.
  redirect(res, 302, location || '/');
}

const alertScript = (msg) => `<script>alert(${JSON.stringify(msg)})</script>`;

// Build the tab-specific data payload for renderHompy from query params.
function hompyContext(ownerId, tab, q, viewerId) {
  const d = {};
  if (tab === 'guestbook') {
    d.guestbook = models.listGuestbook(ownerId, q.get('page'));
  } else if (tab === 'home') {
    d.homeRecent = {
      diary: models.visibleDiary(ownerId, viewerId, 3),
      photo: models.recentPhoto(ownerId, 3),
      board: models.recentBoard(ownerId, 3),
      guestbook: models.listGuestbook(ownerId, 1).items,
    };
  } else if (tab === 'diary') {
    d.diary = { items: models.visibleDiary(ownerId, viewerId) };
  } else if (tab === 'photo') {
    const pid = q.get('photo');
    if (pid) {
      const det = models.getPhotoDetail(ownerId, Number(pid));
      if (det) d.photoDetail = det;
    }
    if (!d.photoDetail) d.photo = models.listPhotos(ownerId);
  } else if (tab === 'board') {
    const post = q.get('post');
    if (post) {
      const row = models.getBoard(ownerId, Number(post));
      if (row) d.boardDetail = row;
    }
    if (!d.boardDetail) d.board = { items: models.listBoard(ownerId) };
  }
  return d;
}

// Render a hompy page from scratch (fetches owner + stats). Returns
// { status, html }. Returns 404 page when the owner does not exist.
function hompyRender(ownerId, user, tab, extra, req, viewerId) {
  const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  if (!owner) return { status: 404, html: notFoundPage() };
  const stats = models.getStats(ownerId, koreaDateKey());
  let q;
  try { q = new URL(req ? req.url : '/', 'http://localhost').searchParams; } catch (_) { q = new URLSearchParams(); }
  return { status: 200, html: renderHompy({ user, owner, tab, stats, viewerId, ...(extra || hompyContext(ownerId, tab, q, viewerId)) }) };
}

function ownerOnly(req, res, ownerId, sessionUser) {
  if (!sessionUser) return noauth(res, '/');
  if (sessionUser.id !== ownerId) return { blocked: true };
  return { ok: true };
}

// Session + owner existence check for /hompy sub-routes.
// Returns null when the request was already answered (noauth/404).
function hompyGuard(req, res, ownerId, sessionUser, ctx) {
  if (!sessionUser) { noauth(res, '/'); return null; }
  const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  if (!owner) { ctx.status = 404; return null; }
  return { owner };
}
// Visit accounting: the owner's own visits are never counted.
function hompyStats(ownerId, sessionUser) {
  const todayKey = koreaDateKey();
  if (sessionUser && sessionUser.id !== ownerId) {
    models.recordVisit(ownerId, sessionUser.id, todayKey);
  }
  return models.getStats(ownerId, todayKey);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('body too large'), { code: 'EBODYTOO大' }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// --------------------------------------------------------------- route logic
async function handle(req, res) {
  const ctx = { status: 200, pathname: '/' };
  const started = process.hrtime.bigint();
  const parsed = new URL(req.url, 'http://localhost');
  ctx.pathname = parsed.pathname;
  const { pathname } = parsed;
  const method = req.method || 'GET';
  const cookieHeader = req.headers.cookie;
  const sessionUser = auth.currentUser(cookieHeader);

  try {
    // ---- health check ----
    if (method === 'GET' && pathname === '/healthz') {
      try {
        db.prepare('SELECT 1').get();
      } catch (_) {
        ctx.status = 503;
        return send(res, 503, 'text/plain; charset=utf-8', 'unhealthy');
      }
      return send(res, 200, 'text/plain; charset=utf-8', 'ok');
    }

    // ---- static assets (whitelisted) ----
    if (method === 'GET' && (pathname === '/style.css' || pathname === '/app.js')) {
      const file = path.join(STATIC, path.basename(pathname));
      fs.readFile(file, (err, data) => {
        if (err) return send(res, 404, 'text/plain; charset=utf-8', 'not found');
        return send(res, 200, CONTENT_TYPES[path.extname(file)] || 'application/octet-stream', data);
      });
      return;
    }
    if (method === 'GET' && pathname === '/favicon.ico') {
      return send(res, 204, 'image/x-icon', '');
    }
    // ---- photo file serving ----
    const photoFile = pathname.match(/^\/photo\/(\d+)\/file$/);
    if (method === 'GET' && photoFile) {
      if (!sessionUser) { ctx.status = 404; return send(res, 404, 'text/plain; charset=utf-8', 'not found'); }
      const row = models.getPhoto(Number(photoFile[1]));
      if (!row) { ctx.status = 404; return send(res, 404, 'text/plain; charset=utf-8', 'not found'); }
      const file = path.join(PHOTOS_DIR, row.filename);
      fs.readFile(file, (err, data) => {
        if (err) { ctx.status = 404; return send(res, 404, 'text/plain; charset=utf-8', 'not found'); }
        ctx.status = 200;
        return send(res, 200, row.mime, data);
      });
      return;
    }

    // ---- main / signup ----
    if (method === 'GET' && pathname === '/') {
      ctx.status = 200;
      return html(res, 200, renderMain({ user: sessionUser }));
    }
    if (method === 'GET' && pathname === '/signup') {
      ctx.status = 200;
      return html(res, 200, renderSignup({ error: null }));
    }

    // ---- auth POST endpoints ----
    if (method === 'POST' && pathname === '/api/login') {
      const body = await readBody(req);
      const form = qsParse(body);
      const id = String(form.id || '');
      const password = String(form.password || '');
      const result = auth.login(id, password);
      if (result.error) {
        ctx.status = 200; // same status for any failure (id existence hidden)
        return html(res, 200, renderMain({ user: null, error: result.error }));
      }
      ctx.status = 302;
      return redirect(res, 302, '/', auth.serialize(result.cookie));
    }

    if (method === 'POST' && pathname === '/api/signup') {
      const body = await readBody(req);
      const form = qsParse(body);
      const id = String(form.id || '');
      const password = String(form.password || '');
      const password2 = String(form.password2 || '');
      const nickname = String(form.nickname || '');
      if (password !== password2) {
        ctx.status = 200;
        return html(res, 200, renderSignup({ error: '비밀번호 확인이 일치하지 않습니다' }));
      }
      if (!idValid(id)) {
        ctx.status = 200;
        return html(res, 200, renderSignup({ error: '아이디는 소문자·숫자·밑줄 4~16자여야 합니다' }));
      }
      if (!passwordValid(password)) {
        ctx.status = 200;
        return html(res, 200, renderSignup({ error: '비밀번호는 8자 이상, 영문과 숫자를 각각 포함해야 합니다' }));
      }
      if (!nicknameValid(nickname)) {
        ctx.status = 200;
        return html(res, 200, renderSignup({ error: '닉네임은 2~10자여야 합니다' }));
      }
      const result = auth.signup({ id, password, nickname });
      if (result.error) {
        ctx.status = 200;
        return html(res, 200, renderSignup({ error: result.error }));
      }
      const sess = auth.createSession(result.user.id);
      ctx.status = 302;
      return redirect(res, 302, '/', auth.serialize(sess.cookie));
    }

    if (method === 'POST' && pathname === '/api/logout') {
      await readBody(req).catch(() => '');
      const uid = sessionUser ? sessionUser.id : null;
      const clear = uid ? auth.destroyUserSessions(uid) : { name: auth.COOKIE, value: '', maxAge: 0, path: '/' };
      ctx.status = 302;
      return redirect(res, 302, '/', auth.serialize(clear));
    }

    // ---- hompy ----
    const hompyMatch = pathname.match(/^\/hompy\/([^\/]+)$/);
    if (hompyMatch) {
      const ownerId = decodeURIComponent(hompyMatch[1]);
      const g = hompyGuard(req, res, ownerId, sessionUser, ctx);
      if (!g) return;
      const stats = hompyStats(ownerId, sessionUser);
      const tab = parsed.searchParams.get('tab') || 'home';
      const extra = hompyContext(ownerId, tab, parsed.searchParams, sessionUser.id);
      ctx.status = 200;
      return html(res, 200, renderHompy({ user: sessionUser, owner: g.owner, tab, stats, viewerId: sessionUser.id, ...extra }));
    }

    // ---- 일촌 신청 상세 (GET /hompy/<owner>/diary/<id>) ----
    const diaryDetailMatch = pathname.match(/^\/hompy\/([^\/]+)\/diary\/(\d+)$/);
    if (method === 'GET' && diaryDetailMatch) {
      const ownerId = decodeURIComponent(diaryDetailMatch[1]);
      const g = hompyGuard(req, res, ownerId, sessionUser, ctx);
      if (!g) return;
      const detail = models.getDiary(ownerId, Number(diaryDetailMatch[2]));
      if (!detail) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      if (!models.canSeeDiary(sessionUser.id, ownerId, detail.visibility)) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const stats = hompyStats(ownerId, sessionUser);
      ctx.status = 200;
      return html(res, 200, renderHompy({ user: sessionUser, owner: g.owner, tab: 'diary', stats, viewerId: sessionUser.id, diaryDetail: detail }));
    }

    // ---- 파도타기 (GET /hompy/<owner>/random) ----
    const randomMatch = pathname.match(/^\/hompy\/([^\/]+)\/random$/);
    if (method === 'GET' && randomMatch) {
      const ownerId = decodeURIComponent(randomMatch[1]);
      const g = hompyGuard(req, res, ownerId, sessionUser, ctx);
      if (!g) return;
      const options = models.friendOptions(ownerId, sessionUser.id);
      if (!options.length) {
        const stats = hompyStats(ownerId, sessionUser);
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner: g.owner, tab: 'home', stats, viewerId: sessionUser.id }) + `\n${alertScript('갈 곳이 없어요')}`);
      }
      const pick = options[Math.floor(Math.random() * options.length)];
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(pick.friend_id)}?tab=home`);
    }

    // ---- 일촌 신청 관리 (GET /ilchon, session only) ----
    if (method === 'GET' && pathname === '/ilchon') {
      if (!sessionUser) return noauth(res, '/');
      const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(sessionUser.id);
      if (!owner) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      ctx.status = 200;
      return html(res, 200, renderIlchon({ user: sessionUser, owner, requests: models.receivedRequests(sessionUser.id) }));
    }

    // ---- 일촌 신청 보내기 (POST /hompy/<owner>/friend/request) ----
    const friendReq = pathname.match(/^\/hompy\/([^\/]+)\/friend\/request$/);
    if (method === 'POST' && friendReq) {
      const ownerId = decodeURIComponent(friendReq[1]);
      if (!sessionUser) return noauth(res, '/');
      const target = db.prepare('SELECT id FROM users WHERE id = ?').get(ownerId);
      if (!target) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const result = models.createFriendRequest(
        sessionUser.id, ownerId,
        String(form.message || ''), String(form.fromName || ''), String(form.toName || '')
      );
      if (result.error) {
        const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
        const stats = models.getStats(ownerId, koreaDateKey());
        const extra = hompyContext(ownerId, 'home', parsed.searchParams, sessionUser.id);
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner, tab: 'home', stats, viewerId: sessionUser.id, ...extra }) + `\n${alertScript(result.error)}`);
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=home`);
    }

    // ---- 일촌 신청 수락/거절 (POST /ilchon/request/<id>/accept|reject) ----
    const reqAct = pathname.match(/^\/ilchon\/request\/(\d+)\/(accept|reject)$/);
    if (method === 'POST' && reqAct) {
      const reqId = Number(reqAct[1]);
      const action = reqAct[2];
      if (!sessionUser) return noauth(res, '/');
      const reqRow = db.prepare('SELECT from_id, to_id, from_name, to_name FROM friend_request WHERE id = ?').get(reqId);
      if (!reqRow) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      if (reqRow.to_id !== sessionUser.id) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const fromName = String(form.fromName || reqRow.from_name || '');
      const toName = String(form.toName || reqRow.to_name || '');
      if (action === 'accept') {
        const r = models.acceptFriendRequest(reqRow.from_id, reqRow.to_id, fromName, toName);
        if (r.error) {
          ctx.status = 200;
          return html(res, 200, renderIlchon({ user: sessionUser, owner: db.prepare('SELECT * FROM users WHERE id = ?').get(sessionUser.id), requests: models.receivedRequests(sessionUser.id) }) + `\n${alertScript(r.error)}`);
        }
        ctx.status = 302;
        return redirect(res, 302, '/ilchon');
      }
      models.rejectFriendRequest(reqRow.from_id, reqRow.to_id);
      ctx.status = 302;
      return redirect(res, 302, '/ilchon');
    }

    // ---- 프로필 수정 (POST /hompy/<owner>/profile, owner only) ----
    const profileWrite = pathname.match(/^\/hompy\/([^\/]+)\/profile$/);
    if (method === 'POST' && profileWrite) {
      const ownerId = decodeURIComponent(profileWrite[1]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const r = models.updateProfile(ownerId, form.title, form.mood, form.profileText);
      if (r.error) {
        const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
        const stats = models.getStats(ownerId, koreaDateKey());
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner, tab: 'profile', stats, viewerId: sessionUser.id }) + `\n${alertScript(r.error)}`);
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=profile`);
    }

    // ---- guestbook write ----
    const gbWrite = pathname.match(/^\/hompy\/([^\/]+)\/guestbook\/write$/);
    if (method === 'POST' && gbWrite) {
      const ownerId = decodeURIComponent(gbWrite[1]);
      if (!sessionUser) return noauth(res, '/');
      const owner = db.prepare('SELECT id FROM users WHERE id = ?').get(ownerId);
      if (!owner) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const content = String(form.content || '');
      const r = models.writeGuestbook(ownerId, sessionUser.id, content);
      if (r.error) {
        // Re-render the guestbook with the error shown.
        const stats = models.getStats(ownerId, koreaDateKey());
        const gb = models.listGuestbook(ownerId, parsed.searchParams.get('page'));
        ctx.status = 200;
        return html(res, 200, renderHompy({
          user: sessionUser, owner: db.prepare('SELECT * FROM users WHERE id=?').get(ownerId),
          tab: 'guestbook', stats, guestbook: gb,
        }) + `\n<script>alert(${JSON.stringify(r.error)})</script>`);
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=guestbook`);
    }

    // ---- guestbook delete ----
    const gbDel = pathname.match(/^\/hompy\/([^\/]+)\/guestbook\/delete\/(\d+)$/);
    if (method === 'POST' && gbDel) {
      const ownerId = decodeURIComponent(gbDel[1]);
      const gid = Number(gbDel[2]);
      if (!sessionUser) return noauth(res, '/');
      const del = models.deleteGuestbook(gid, sessionUser.id);
      if (!del.found) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      if (!del.allowed) {
        ctx.status = 403;
        return html(res, 403, forbiddenPage());
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=guestbook`);
    }

    // ---- diary write ----
    const dlyWrite = pathname.match(/^\/hompy\/([^\/]+)\/diary\/write$/);
    if (method === 'POST' && dlyWrite) {
      const ownerId = decodeURIComponent(dlyWrite[1]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const day = String(form.day || '');
      const r = models.writeDiary(ownerId, sessionUser.id, day, form.title, form.content);
      if (r.error) {
        const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
        const stats = models.getStats(ownerId, koreaDateKey());
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner, tab: 'diary', stats, diary: { items: models.listDiary(ownerId) } }) + `\n${alertScript(r.error)}`);
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=diary`);
    }

    // ---- diary delete ----
    const dlyDel = pathname.match(/^\/hompy\/([^\/]+)\/diary\/delete\/(\d+)$/);
    if (method === 'POST' && dlyDel) {
      const ownerId = decodeURIComponent(dlyDel[1]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const del = models.deleteDiary(Number(dlyDel[2]), sessionUser.id);
      if (!del.found) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=diary`);
    }

    // ---- photo upload (JSON base64) ----
    const photoUp = pathname.match(/^\/hompy\/([^\/]+)\/photo\/upload$/);
    if (method === 'POST' && photoUp) {
      const ownerId = decodeURIComponent(photoUp[1]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const body = await readBody(req);
      let json = {};
      try { json = JSON.parse(body); } catch (_) { json = {}; }
      const title = String(json.title || '');
      const titleErr = models.photoTitleError(title);
      const buf = Buffer.from(String(json.data || ''), 'base64');
      const v = models.validateImageBuffer(buf);
      if (titleErr || !v.ok) {
        const err = titleErr || v.error;
        const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
        const stats = models.getStats(ownerId, koreaDateKey());
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner, tab: 'photo', stats, photo: models.listPhotos(ownerId) }) + `\n${alertScript(err)}`);
      }
      const pid = models.insertPhoto(ownerId, sessionUser.id, title, v.mime, `pending.${v.ext}`, new Date().toISOString());
      const filename = `${pid}.${v.ext}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, filename), buf);
      models.setPhotoFilename(pid, filename);
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=photo&photo=${pid}`);
    }

    // ---- photo delete ----
    const photoDel = pathname.match(/^\/hompy\/([^\/]+)\/photo\/delete\/(\d+)$/);
    if (method === 'POST' && photoDel) {
      const ownerId = decodeURIComponent(photoDel[1]);
      const pid = Number(photoDel[2]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const del = models.deletePhoto(pid, sessionUser.id);
      if (!del.found) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=photo`);
    }

    // ---- photo comment write ----
    const cmtWrite = pathname.match(/^\/hompy\/([^\/]+)\/photo\/(\d+)\/comment\/write$/);
    if (method === 'POST' && cmtWrite) {
      const ownerId = decodeURIComponent(cmtWrite[1]);
      const pid = Number(cmtWrite[2]);
      if (!sessionUser) return noauth(res, '/');
      if (!models.getPhoto(pid)) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const r = models.writeComment(pid, ownerId, sessionUser.id, String(form.content || ''));
      if (r.error) {
        const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
        const stats = models.getStats(ownerId, koreaDateKey());
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner, tab: 'photo', stats, photoDetail: models.getPhotoDetail(ownerId, pid) }) + `\n${alertScript(r.error)}`);
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=photo&photo=${pid}`);
    }

    // ---- photo comment delete ----
    const cmtDel = pathname.match(/^\/hompy\/([^\/]+)\/photo\/(\d+)\/comment\/delete\/(\d+)$/);
    if (method === 'POST' && cmtDel) {
      const ownerId = decodeURIComponent(cmtDel[1]);
      const pid = Number(cmtDel[2]);
      if (!sessionUser) return noauth(res, '/');
      const del = models.deleteComment(Number(cmtDel[3]), sessionUser.id);
      if (!del.found) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      if (!del.allowed) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=photo&photo=${del.photoId}`);
    }

    // ---- board write ----
    const boardWrite = pathname.match(/^\/hompy\/([^\/]+)\/board\/write$/);
    if (method === 'POST' && boardWrite) {
      const ownerId = decodeURIComponent(boardWrite[1]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const body = await readBody(req);
      const form = qsParse(body);
      const r = models.writeBoard(ownerId, sessionUser.id, form.title, form.content);
      if (r.error) {
        const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
        const stats = models.getStats(ownerId, koreaDateKey());
        ctx.status = 200;
        return html(res, 200, renderHompy({ user: sessionUser, owner, tab: 'board', stats, board: { items: models.listBoard(ownerId) } }) + `\n${alertScript(r.error)}`);
      }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=board`);
    }

    // ---- board delete ----
    const boardDel = pathname.match(/^\/hompy\/([^\/]+)\/board\/delete\/(\d+)$/);
    if (method === 'POST' && boardDel) {
      const ownerId = decodeURIComponent(boardDel[1]);
      if (!sessionUser) return noauth(res, '/');
      if (sessionUser.id !== ownerId) { ctx.status = 403; return html(res, 403, forbiddenPage()); }
      const del = models.deleteBoard(Number(boardDel[2]), sessionUser.id);
      if (!del.found) { ctx.status = 404; return html(res, 404, notFoundPage()); }
      ctx.status = 302;
      return redirect(res, 302, `/hompy/${encodeURIComponent(ownerId)}?tab=board`);
    }

    // ---- fallback ----
    ctx.status = 404;
    return html(res, 404, notFoundPage());
  } catch (err) {
    ctx.status = 500;
    console.error('[EXC]', err && err.stack ? err.stack : err);
    // Never leak stack traces, SQL, or file paths.
    return send(res, 500, 'text/html; charset=utf-8', '<!doctype html><title>오류</title><body>서버 오류가 발생했습니다.</body></html>');
  } finally {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`${koreaStr(new Date())} ${method} ${ctx.pathname} ${ctx.status} ${ms.toFixed(1)}ms`);
  }
}

// local validation wrappers (avoid pulling in util names repeatedly)
const { validId: idValid, validPassword: passwordValid, validNickname: nicknameValid } = require('./src/util');

function koreaStr(d) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour12: false })
    .format(d).replace(/\//g, '.');
}

function notFoundPage() {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>없어요</title>
  <link rel="stylesheet" href="/style.css"></head><body class="main-body">
  <div class="main-card"><div class="brand-name">짭이월드</div>
  <p class="empty" style="border:none">요청하신 페이지를 찾을 수 없어요.</p>
  <p><a class="btn" href="/">메인으로</a></p></div></body></html>`;
}
function forbiddenPage() {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>권한 없음</title>
  <link rel="stylesheet" href="/style.css"></head><body class="main-body">
  <div class="main-card"><div class="brand-name">짭이월드</div>
  <p class="error" style="border:none;color:#d15b5b">권한이 없습니다.</p>
  <p><a class="btn" href="/">메인으로</a></p></div></body></html>`;
}

const server = http.createServer((req, res) => { handle(req, res); });

server.listen(PORT, () => {
  console.log(`짭이월드 실행: http://localhost:${PORT}  (DATA_DIR=${DATA_DIR})`);
});

// Clean shutdown.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => { server.close(() => process.exit(0)); });
}
