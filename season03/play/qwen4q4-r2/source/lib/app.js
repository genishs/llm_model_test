'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  validateSignup,
  validateGuestBody,
  validateDiary,
  validateBoard,
  validatePhotoTitle,
  validateCommentBody,
  detectImageKind,
  kstDayKey,
  DIARY_VISIBILITIES,
  validateProfileEdit,
  validateIlchonApply,
} = require('./util');
const {
  hashPassword,
  verifyLoginPassword,
  newSessionToken,
  sessionTokenHash,
  parseCookies,
} = require('./security');
const { parseMultipart } = require('./multipart');
const views = require('./views');
const miniroom = require('./miniroom');

const SESSION_COOKIE = 'sid';
const SESSION_TOKEN_RE = /^[a-f0-9]{64}$/;
const MAX_BODY = 64 * 1024;
const PHOTO_REQUEST_MAX = 2 * 1024 * 1024; // 업로드 요청 전체 한도
const PHOTO_MAX_BYTES = 204800;            // 사진 한 장 200KB
const DIARY_LIMIT = 20;
const PHOTO_LIMIT = 30;
const BOARD_LIMIT = 20;
const HOME_LIMIT = 3;
const GUEST_PER_PAGE = 10;
const PHOTO_FILE_RE = /^[a-z0-9_-]+\.(?:png|jpg)$/;

const STATIC_FILES = new Map([
  ['/style.css', { file: 'style.css', type: 'text/css; charset=utf-8' }],
  ['/app.js', { file: 'app.js', type: 'text/javascript; charset=utf-8' }],
  ['/miniroom-art.js', { file: 'miniroom-art.js', type: 'text/javascript; charset=utf-8' }],
  ['/miniroom.js', { file: 'miniroom.js', type: 'text/javascript; charset=utf-8' }],
]);

function readBodyBuffer(req, maxBytes = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let overflow = false;
    req.on('data', (chunk) => {
      if (overflow) return;
      size += chunk.length;
      if (size > maxBytes) {
        overflow = true;
        reject(Object.assign(new Error('body too large'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!overflow) resolve(Buffer.concat(chunks)); });
    req.on('error', reject);
  });
}

function readBody(req) {
  return readBodyBuffer(req).then((buf) => buf.toString('utf8'));
}

function parseForm(body) {
  return new URLSearchParams(body);
}

function sendHtml(res, status, html, headers = {}) {
  const buf = Buffer.from(html, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': buf.length,
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(buf);
}

function sendText(res, status, text, headers = {}) {
  const buf = Buffer.from(text, 'utf8');
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': buf.length, ...headers });
  res.end(buf);
}

function redirect(res, location, status = 302) {
  res.writeHead(status, { Location: location });
  res.end();
}

function notFound(res) {
  return sendHtml(res, 404, views.renderError(404, '페이지를 찾을 수 없습니다'));
}

function forbidden(res, message) {
  return sendHtml(res, 403, views.renderError(403, message));
}

function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

function parseIdParam(raw) {
  const m = /^(\d{1,15})$/.exec(String(raw == null ? '' : raw));
  return m ? Number(m[1]) : null;
}

module.exports = function createApp(db, publicDir, dataDir = path.resolve('./data')) {
  const photoDir = path.join(dataDir, 'photos');
  fs.mkdirSync(photoDir, { recursive: true });

  /* ----- 로그인 시도 제한 (v3 §C 선택 항목) ----- */
  const LOGIN_FAIL_LIMIT = 5;                    // 같은 아이디 5회 연속 실패
  const LOGIN_LOCK_MS = 5 * 60 * 1000;           // 5분 잠금
  const LOGIN_IP_WINDOW_MS = 60 * 1000;          // IP당 1분 창
  const LOGIN_IP_MAX = 20;                       // 1분 20회 초과 시 차단
  const loginLocks = new Map();                  // username → { count, lockUntil }
  const loginRate = new Map();                   // ip → { count, resetAt }

  function clientIp(req) {
    const addr = req.socket && req.socket.remoteAddress;
    return typeof addr === 'string' && addr.length > 0 ? addr : 'unknown';
  }

  /* ----- 세션 ----- */

  function getSessionToken(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    return typeof token === 'string' && SESSION_TOKEN_RE.test(token) ? token : null;
  }

  function currentUser(req) {
    const token = getSessionToken(req);
    if (!token) return null;
    const row = db.prepare(
      `SELECT u.id, u.username, u.nickname
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    ).get(sessionTokenHash(token));
    return row || null;
  }

  function createSession(req, res, userId) {
    // 로그인 성공 시 이전 세션 폐기(세션 고정 공격 방지) 후 새 토큰 발급
    const old = getSessionToken(req);
    if (old) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionTokenHash(old));
    const token = newSessionToken();
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)')
      .run(sessionTokenHash(token), userId, new Date().toISOString());
    setSessionCookie(res, token);
  }

  function destroySession(req, res) {
    const token = getSessionToken(req);
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionTokenHash(token));
    clearSessionCookie(res);
  }

  /* ----- 방문자 수 ----- */

  function recordVisitIfNeeded(owner, viewer) {
    if (viewer.id === owner.id) return; // 주인 본인의 방문은 세지 않음
    const day = kstDayKey();
    const existing = db.prepare('SELECT 1 AS x FROM visits WHERE owner_id = ? AND visitor_id = ? AND day = ?')
      .get(owner.id, viewer.id, day);
    if (existing) return;
    db.prepare('INSERT INTO visits (owner_id, visitor_id, day) VALUES (?, ?, ?)').run(owner.id, viewer.id, day);
    db.prepare('UPDATE users SET total_visits = total_visits + 1 WHERE id = ?').run(owner.id);
    owner.total_visits += 1;
  }

  function todayVisits(ownerId) {
    const day = kstDayKey();
    return Number(db.prepare('SELECT COUNT(*) AS c FROM visits WHERE owner_id = ? AND day = ?').get(ownerId, day).c);
  }

  /* ----- 데이터 조회 ----- */

  function fetchOwner(username) {
    return db.prepare('SELECT * FROM users WHERE username = ?').get(username) || null;
  }

  function fetchGuestbook(ownerId, page) {
    const total = Number(db.prepare('SELECT COUNT(*) AS c FROM guestbook WHERE owner_id = ?').get(ownerId).c);
    const pages = Math.max(1, Math.ceil(total / GUEST_PER_PAGE));
    const p = Math.min(Math.max(1, page), pages);
    const entries = db.prepare(
      `SELECT g.id, g.author_id, g.body, g.created_at, u.username AS author_username, u.nickname AS author_nickname
       FROM guestbook g JOIN users u ON u.id = g.author_id
       WHERE g.owner_id = ?
       ORDER BY g.created_at DESC, g.id DESC
       LIMIT ? OFFSET ?`
    ).all(ownerId, GUEST_PER_PAGE, (p - 1) * GUEST_PER_PAGE);
    return { entries, total, page: p, pages };
  }

  function fetchLatestGuestbook(ownerId, limit) {
    return db.prepare(
      `SELECT body, created_at FROM guestbook WHERE owner_id = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`
    ).all(ownerId, limit);
  }

  function fetchDiary(ownerId, limit, viewerId, isOwner, isIlchon) {
    // 공개 범위 필터(v3 §B): 주인은 전부, 일촌이면 전체+일촌, 그 외에는 전체만
    let where = 'owner_id = ?';
    const params = [ownerId];
    if (!isOwner) {
      where += isIlchon ? ` AND visibility IN ('전체', '일촌')` : ` AND visibility = '전체'`;
    }
    return db.prepare(
      `SELECT id, day, title, body, created_at, visibility FROM diary WHERE ${where}
       ORDER BY day DESC, created_at DESC, id DESC LIMIT ?`
    ).all(...params, limit);
  }

  // 공개 범위 열람 가능 여부 — 다이어리 목록·상세·홈 탭이 함께 쓴다
  function canViewDiary(visibility, isOwner, isIlchon) {
    if (isOwner) return true;
    if (visibility === '전체') return true;
    if (visibility === '일촌') return !!isIlchon;
    return false;
  }

  function fetchPhotoGrid(ownerId, limit) {
    return db.prepare(
      `SELECT p.id, p.title, p.file, p.created_at,
              (SELECT COUNT(*) FROM photo_comments c WHERE c.photo_id = p.id) AS comment_count
       FROM photos p WHERE p.owner_id = ?
       ORDER BY p.id DESC LIMIT ?`
    ).all(ownerId, limit);
  }

  function fetchPhoto(ownerId, id) {
    return db.prepare(
      `SELECT id, title, file, mime, size, created_at FROM photos WHERE id = ? AND owner_id = ?`
    ).get(id, ownerId) || null;
  }

  function fetchPhotoComments(photoId) {
    return db.prepare(
      `SELECT c.id, c.author_id, c.body, c.created_at, u.username AS author_username, u.nickname AS author_nickname
       FROM photo_comments c JOIN users u ON u.id = c.author_id
       WHERE c.photo_id = ?
       ORDER BY c.created_at ASC, c.id ASC`
    ).all(photoId);
  }

  function fetchBoard(ownerId, limit) {
    return db.prepare(
      `SELECT id, title, body, created_at FROM board WHERE owner_id = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`
    ).all(ownerId, limit);
  }

  function fetchBoardPost(ownerId, id) {
    return db.prepare(
      `SELECT id, title, body, created_at FROM board WHERE id = ? AND owner_id = ?`
    ).get(id, ownerId) || null;
  }

  /* ----- 일촌 (v3 §A) ----- */

  // 두 사람이 수락된 일촌 관계인지 (방향 무관)
  function isIlchonPair(aId, bId) {
    return !!db.prepare(
      `SELECT 1 AS x FROM ilchon WHERE status = '수락'
       AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))`
    ).get(aId, bId, bId, aId);
  }

  // 두 사람 사이의 일촌 행(대기든 수락이든 최대 1행) — 없으면 null
  function fetchIlchonBetween(aId, bId) {
    return db.prepare(
      `SELECT * FROM ilchon WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)`
    ).get(aId, bId, bId, aId) || null;
  }

  // 내가 도착한 대기 신청 목록 (v3 §A: 수락·거절은 받는 사람만)
  function fetchIlchonRequests(userId) {
    return db.prepare(
      `SELECT i.id, i.message, i.from_name, i.to_name, i.created_at,
              u.id AS applicant_id, u.username, u.nickname
       FROM ilchon i JOIN users u ON u.id = i.from_id
       WHERE i.to_id = ? AND i.status = '대기'
       ORDER BY i.created_at ASC, i.id ASC`
    ).all(userId);
  }

  // 수락된 일촌 목록 — 내 이름(내가 상대를 부르는 이름)과 맺은 날 포함
  function fetchIlchonList(userId) {
    return db.prepare(
      `SELECT u.id, u.username, u.nickname, i.accepted_at,
              CASE WHEN i.from_id = ? THEN i.from_name ELSE i.to_name END AS my_call_name
       FROM ilchon i
       JOIN users u ON u.id = CASE WHEN i.from_id = ? THEN i.to_id ELSE i.from_id END
       WHERE i.status = '수락' AND (i.from_id = ? OR i.to_id = ?)
       ORDER BY i.accepted_at ASC, i.id ASC`
    ).all(userId, userId, userId, userId);
  }

  function countPendingRequests(userId) {
    return Number(db.prepare(
      `SELECT COUNT(*) AS c FROM ilchon WHERE to_id = ? AND status = '대기'`
    ).get(userId).c);
  }

  // 홈피 주인의 수락된 일촌들 — 파도타기 대상(맺은 날 순).
  // excludeUserId: 선택 상자는 null(전부), 랜덤은 보는 사람 제외.
  // ilchon_name = 홈피 주인이 그 사람을 부르는 이름
  function fetchOwnerIlchons(ownerId, excludeUserId) {
    const exclude = excludeUserId == null ? -1 : excludeUserId;
    return db.prepare(
      `SELECT u.id, u.username, u.nickname,
              CASE WHEN i.from_id = ? THEN i.from_name ELSE i.to_name END AS ilchon_name
       FROM ilchon i
       JOIN users u ON u.id = CASE WHEN i.from_id = ? THEN i.to_id ELSE i.from_id END
       WHERE i.status = '수락' AND (i.from_id = ? OR i.to_id = ?) AND u.id != ?
       ORDER BY i.accepted_at ASC, i.id ASC`
    ).all(ownerId, ownerId, ownerId, ownerId, exclude);
  }

  /* ----- 미니홈피 화면 상태 ----- */

  function noticeFromQuery(query) {
    const key = query.get('notice');
    if (key === 'empty') return '갈 곳이 없어요';
    if (key === 'sent') return '일촌 신청을 보냈습니다';
    return null;
  }

  // 남의 홈피 왼쪽 열 일촌 상자 상태 — 수락(내 이름 표시) / 신청 중 / 없음
  function ilchonWidgetFor(viewer, owner) {
    const row = fetchIlchonBetween(viewer.id, owner.id);
    if (row && row.status === '수락') {
      return { relation: 'ilchon', myName: row.from_id === viewer.id ? row.from_name : row.to_name };
    }
    if (row) return { relation: 'pending' };
    return { relation: 'none' };
  }

  function buildHompyState(owner, viewer, query) {
    const tab = views.normalizeTab(query.get('tab'));
    const base = `/hompy/${owner.username}`;
    const isOwner = viewer.id === owner.id;
    const ilchonPair = isOwner ? false : isIlchonPair(owner.id, viewer.id);
    const state = {
      viewer,
      owner,
      tab,
      today: todayVisits(owner.id),
      total: owner.total_visits,
      error: null,
      notice: noticeFromQuery(query),
      ilchonWidget: isOwner
        ? { isSelf: true, pendingCount: countPendingRequests(viewer.id) }
        : ilchonWidgetFor(viewer, owner),
      padotagi: fetchOwnerIlchons(owner.id, null),
      home: { diary: [], photos: [], board: [], guestbook: [] },
      diary: null,
      photos: null,
      photoDetail: null,
      board: null,
      boardPost: null,
      guestbook: null,
      room: null,
    };

    if (tab === 'home') {
      state.room = miniroom.roomView(db, owner.id, owner.username);
      state.home.diary = db.prepare(
        `SELECT id, title, created_at, visibility FROM diary WHERE owner_id = ? ORDER BY day DESC, created_at DESC, id DESC`
      ).all(owner.id)
        .filter((r) => canViewDiary(r.visibility, isOwner, ilchonPair))
        .slice(0, HOME_LIMIT)
        .map((r) => ({ label: r.title, href: `${base}?tab=diary&open=${r.id}`, created_at: r.created_at }));
      state.home.photos = db.prepare(
        `SELECT id, title, created_at FROM photos WHERE owner_id = ? ORDER BY id DESC LIMIT ?`
      ).all(owner.id, HOME_LIMIT).map((r) => ({ label: r.title, href: `${base}?tab=photo&photo=${r.id}`, created_at: r.created_at }));
      state.home.board = db.prepare(
        `SELECT id, title, created_at FROM board WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`
      ).all(owner.id, HOME_LIMIT).map((r) => ({ label: r.title, href: `${base}?tab=board&post=${r.id}`, created_at: r.created_at }));
      state.home.guestbook = fetchLatestGuestbook(owner.id, HOME_LIMIT)
        .map((r) => ({ label: r.body, href: `${base}?tab=guestbook`, created_at: r.created_at }));
      return state;
    }

    if (tab === 'diary') {
      state.diary = {
        entries: fetchDiary(owner.id, DIARY_LIMIT, viewer.id, isOwner, ilchonPair),
        openId: parseIdParam(query.get('open')),
        today: kstDayKey(),
      };
      return state;
    }

    if (tab === 'photo') {
      const photoId = parseIdParam(query.get('photo'));
      const photo = photoId ? fetchPhoto(owner.id, photoId) : null;
      if (photo) {
        state.photoDetail = { photo, comments: fetchPhotoComments(photo.id) };
      } else {
        state.photos = { items: fetchPhotoGrid(owner.id, PHOTO_LIMIT) };
      }
      return state;
    }

    if (tab === 'board') {
      const postId = parseIdParam(query.get('post'));
      const post = postId ? fetchBoardPost(owner.id, postId) : null;
      if (post) {
        state.boardPost = post;
      } else {
        state.board = { entries: fetchBoard(owner.id, BOARD_LIMIT), openId: postId };
      }
      return state;
    }

    if (tab === 'guestbook') {
      const page = Number.parseInt(query.get('page') || '1', 10);
      state.guestbook = fetchGuestbook(owner.id, Number.isInteger(page) && page > 0 ? page : 1);
    }
    return state;
  }

  function sendHompyState(req, res, owner, viewer, search, status, error) {
    const state = buildHompyState(owner, viewer, new URLSearchParams(search));
    state.error = error || null;
    sendHtml(res, status, views.renderHompy(state));
  }

  /* ----- 라우트 핸들러 ----- */

  function handleHealthz(req, res) {
    db.prepare('SELECT 1 AS ok').get();
    sendText(res, 200, 'ok');
  }

  function handleStatic(req, res, pathname) {
    const entry = STATIC_FILES.get(pathname);
    if (!entry) return false;
    let data;
    try {
      data = fs.readFileSync(path.join(publicDir, entry.file));
    } catch {
      return notFound(res);
    }
    res.writeHead(200, { 'Content-Type': entry.type, 'Content-Length': data.length, 'Cache-Control': 'no-cache' });
    res.end(data);
    return true;
  }

  // 사진 파일 — 저장된 이름과 DB 기록이 있을 때만, 로그인한 사람에게만
  function handlePhotoFile(req, res, pathname) {
    const m = pathname.match(/^\/photos\/([a-z0-9_-]+\.(?:png|jpg))$/);
    if (!m) return notFound(res);
    if (!currentUser(req)) return notFound(res);

    const row = db.prepare('SELECT file, mime FROM photos WHERE file = ?').get(m[1]);
    if (!row || !PHOTO_FILE_RE.test(row.file)) return notFound(res);
    let data;
    try {
      data = fs.readFileSync(path.join(photoDir, row.file));
    } catch {
      return notFound(res);
    }
    res.writeHead(200, {
      'Content-Type': row.mime,
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  }

  function handleMain(req, res, query) {
    const user = currentUser(req);
    const error = query.get('error');
    sendHtml(res, 200, views.renderMain({
      user,
      error: error ? '아이디 또는 비밀번호가 올바르지 않습니다' : null,
      ilchonPending: user ? countPendingRequests(user.id) : 0,
    }));
  }

  function handleSignupForm(req, res) {
    const user = currentUser(req);
    if (user) return redirect(res, '/');
    sendHtml(res, 200, views.renderSignup({}));
  }

  async function handleSignupPost(req, res) {
    const params = parseForm(await readBody(req));
    const username = String(params.get('username') || '');
    const password = String(params.get('password') || '');
    const confirm = String(params.get('confirm') || '');
    const nickname = String(params.get('nickname') || '').trim();

    const error = validateSignup({ username, password, confirm, nickname });
    if (error) {
      return sendHtml(res, 400, views.renderSignup({ error, username, nickname }));
    }
    const exists = db.prepare('SELECT 1 AS x FROM users WHERE username = ?').get(username);
    if (exists) {
      return sendHtml(res, 400, views.renderSignup({ error: '이미 사용 중인 아이디입니다', username, nickname }));
    }
    const { salt, hash } = hashPassword(password);
    const title = `${nickname}님의 미니홈피`;
    const r = db.prepare(
      `INSERT INTO users (username, password_hash, salt, nickname, title, mood, mood_text, profile_text, total_visits, created_at)
       VALUES (?, ?, ?, ?, ?, '평온', '', '안녕하세요!', 0, ?)`
    ).run(username, hash, salt, nickname, title, new Date().toISOString());

    // 가입 즉시 로그인
    createSession(req, res, Number(r.lastInsertRowid));
    redirect(res, '/', 303);
  }

  async function handleLoginPost(req, res) {
    const params = parseForm(await readBody(req));
    const username = String(params.get('username') || '');
    const password = String(params.get('password') || '');
    const now = Date.now();

    // IP 당 1분 20회 초과 시 429
    const ip = clientIp(req);
    let rate = loginRate.get(ip);
    if (!rate || now >= rate.resetAt) {
      rate = { count: 0, resetAt: now + LOGIN_IP_WINDOW_MS };
      loginRate.set(ip, rate);
    }
    rate.count += 1;
    if (rate.count > LOGIN_IP_MAX) {
      return sendHtml(res, 429, views.renderMain({ user: null, error: '로그인 시도가 너무 많습니다. 1분 후에 다시 시도해 주세요' }));
    }

    // 같은 아이디 5회 연속 실패 → 5분 잠금 (잠금 중에는 맞는 비밀번호도 거부)
    const lock = loginLocks.get(username);
    if (lock && lock.lockUntil > now) {
      return sendHtml(res, 429, views.renderMain({
        user: null,
        error: '로그인 시도를 5회 이상 실패해 5분간 로그인할 수 없습니다. 잠시 후 다시 시도해 주세요',
      }));
    }
    if (lock && lock.lockUntil > 0) loginLocks.delete(username); // 잠금이 끝난 시점부터 카운트 리셋 (아직 잠금이 아님 = 카운트 중이면 유지)

    const user = username.length <= 64
      ? db.prepare('SELECT * FROM users WHERE username = ?').get(username)
      : null;
    const ok = verifyLoginPassword(password, user);
    if (!ok || !user) {
      // 아이디가 없든 비밀번호가 틀리든 같은 문구·같은 상태 코드
      const prev = loginLocks.get(username);
      const count = prev ? prev.count + 1 : 1;
      loginLocks.set(username, { count, lockUntil: count >= LOGIN_FAIL_LIMIT ? now + LOGIN_LOCK_MS : 0 });
      return sendHtml(res, 401, views.renderMain({ user: null, error: '아이디 또는 비밀번호가 올바르지 않습니다' }));
    }
    loginLocks.delete(username); // 성공 시 카운트 초기화
    createSession(req, res, user.id);
    redirect(res, '/', 303);
  }

  function handleLogoutPost(req, res) {
    destroySession(req, res);
    redirect(res, '/', 303);
  }

  function handleHompy(req, res, pathname, query) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/'); // 로그인하지 않으면 메인으로

    // 다이어리 상세 열람 — 공개 범위로 볼 수 없으면 404 (제목·내용 노출 없음)
    if (views.normalizeTab(query.get('tab')) === 'diary') {
      const openId = parseIdParam(query.get('open'));
      if (openId != null) {
        const entry = db.prepare('SELECT visibility FROM diary WHERE id = ? AND owner_id = ?').get(openId, owner.id);
        if (!entry) return notFound(res);
        const isOwner = viewer.id === owner.id;
        const ilchonPair = isOwner ? false : isIlchonPair(owner.id, viewer.id);
        if (!canViewDiary(entry.visibility, isOwner, ilchonPair)) return notFound(res);
      }
    }

    recordVisitIfNeeded(owner, viewer);
    // v4 §C: 홈 탭을 연 일촌만 미니룸 방문으로 센다(API 읽기는 세지 않음)
    if (views.normalizeTab(query.get('tab')) === 'home' && viewer.id !== owner.id) {
      miniroom.recordRoomVisit(db, owner.id, viewer.id);
    }
    sendHompyState(req, res, owner, viewer, query.toString(), 200, null);
  }

  /* ----- 일촌 관리 페이지 (v3 §A) ----- */

  function handleIlchonPage(req, res, query) {
    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    const errorText = {
      processed: '이미 처리된 신청입니다',
      notfound: '신청을 찾을 수 없습니다',
    }[query.get('error')] || null;
    sendHtml(res, 200, views.renderIlchon({
      user: viewer,
      requests: fetchIlchonRequests(viewer.id),
      ilchons: fetchIlchonList(viewer.id),
      error: errorText,
    }));
  }

  /* ----- 일촌 신청 (남의 홈피 왼쪽 열) ----- */

  async function handleIlchonApply(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/ilchon\/?$/);
    if (!m) return notFound(res);
    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id === owner.id) {
      return sendHompyState(req, res, owner, viewer, 'tab=home', 403, '자기 자신에게는 일촌 신청을 할 수 없습니다');
    }

    const back = (status, error) => sendHompyState(req, res, owner, viewer, 'tab=home', status, error);
    const params = parseForm(await readBody(req));
    const error = validateIlchonApply({
      message: params.get('message'),
      myName: params.get('my_name'),
      theirName: params.get('their_name'),
    });
    if (error) return back(400, error);

    // 중복·양방향 신청 거부 — 확인과 저장이 한 틱 안에 일어나므로 동시 신청도 1건
    const existing = fetchIlchonBetween(viewer.id, owner.id);
    if (existing) {
      return back(403, existing.status === '수락'
        ? '이미 일촌인 사이입니다'
        : '이미 진행 중인 일촌 신청이 있습니다');
    }

    db.prepare(
      `INSERT INTO ilchon (from_id, to_id, message, from_name, to_name, status, created_at, accepted_at)
       VALUES (?, ?, ?, ?, ?, '대기', ?, NULL)`
    ).run(
      viewer.id, owner.id,
      String(params.get('message') || '').trim(),
      String(params.get('my_name') || '').trim(),
      String(params.get('their_name') || '').trim(),
      new Date().toISOString()
    );
    redirect(res, `/hompy/${owner.username}?notice=sent`, 303);
  }

  /* ----- 일촌 수락·거절 (도착한 신청만) ----- */

  function handleIlchonRespond(req, res, pathname) {
    const m = pathname.match(/^\/ilchon\/(\d+)\/(accept|reject)\/?$/);
    if (!m) return notFound(res);
    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');

    const id = Number(m[1]);
    const row = db.prepare('SELECT id, to_id, status FROM ilchon WHERE id = ?').get(id);
    if (!row) return sendHtml(res, 404, views.renderError(404, '신청을 찾을 수 없습니다'));
    if (row.to_id !== viewer.id) {
      return forbidden(res, '자기에게 도착한 일촌 신청만 처리할 수 있습니다');
    }
    if (row.status !== '대기') {
      return sendHtml(res, 400, views.renderError(400, '이미 처리된 신청입니다'));
    }

    // 트랜잭션 + 조건부 갱신 — 수락을 두 번 동시에 보내도 일촌 관계는 하나만 생긴다
    db.exec('BEGIN IMMEDIATE');
    let changes = 0;
    try {
      if (m[2] === 'accept') {
        const r = db.prepare(
          `UPDATE ilchon SET status = '수락', accepted_at = ? WHERE id = ? AND to_id = ? AND status = '대기'`
        ).run(new Date().toISOString(), id, viewer.id);
        changes = Number(r.changes);
      } else {
        const r = db.prepare(`DELETE FROM ilchon WHERE id = ? AND to_id = ? AND status = '대기'`).run(id, viewer.id);
        changes = Number(r.changes);
      }
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch { /* 이미 되돌려졌으면 무시 */ }
      throw err;
    }
    if (!changes) return redirect(res, '/ilchon?error=processed', 303);
    redirect(res, '/ilchon', 303);
  }

  /* ----- 랜덤 파도타기 (v3 §E) ----- */

  function handlePadotagiRandom(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/random\/?$/);
    if (!m) return notFound(res);
    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');

    const list = fetchOwnerIlchons(owner.id, viewer.id);
    if (list.length === 0) {
      return redirect(res, `/hompy/${owner.username}?notice=empty`, 303);
    }
    const pick = list[Math.floor(Math.random() * list.length)];
    redirect(res, `/hompy/${pick.username}`, 302);
  }

  /* ----- 프로필 수정 (v3 §D, 주인만) ----- */

  async function handleProfilePost(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/profile\/?$/);
    if (!m) return notFound(res);
    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) {
      return forbidden(res, '프로필은 홈피 주인만 수정할 수 있습니다');
    }

    const params = parseForm(await readBody(req));
    const title = String(params.get('title') || '');
    const mood = String(params.get('mood') || '');
    const profileText = String(params.get('profile_text') || '');

    const error = validateProfileEdit({ title, mood, profileText });
    if (error) return sendHompyState(req, res, owner, viewer, 'tab=profile', 400, error);

    db.prepare('UPDATE users SET title = ?, mood = ?, profile_text = ? WHERE id = ?')
      .run(title.trim(), mood, profileText, owner.id);
    redirect(res, `/hompy/${owner.username}?tab=profile`, 303);
  }

  /* ----- 방명록 ----- */

  async function handleGuestbookPost(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/guestbook\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');

    const params = parseForm(await readBody(req));
    const raw = String(params.get('body') || '');
    const error = validateGuestBody(raw);
    if (error) {
      // 오류 시에도 방명록 탭을 다시 그려 준다
      return sendHompyState(req, res, owner, viewer, 'tab=guestbook', 400, error);
    }
    const body = raw.trim();
    db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)')
      .run(owner.id, viewer.id, body, new Date().toISOString());
    redirect(res, `/hompy/${owner.username}?tab=guestbook`, 303);
  }

  async function handleGuestbookDelete(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/guestbook\/(\d+)\/delete\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');

    const entry = db.prepare('SELECT * FROM guestbook WHERE id = ? AND owner_id = ?').get(Number(m[2]), owner.id);
    if (!entry) return notFound(res);

    // 글쓴이 본인 또는 그 홈피 주인만 삭제 가능 — 서버가 매번 검사
    if (viewer.id !== entry.author_id && viewer.id !== owner.id) {
      return forbidden(res, '이 방명록을 삭제할 권한이 없습니다');
    }
    db.prepare('DELETE FROM guestbook WHERE id = ?').run(entry.id);
    redirect(res, `/hompy/${owner.username}?tab=guestbook`, 303);
  }

  /* ----- 다이어리 (주인만) ----- */

  async function handleDiaryPost(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/diary\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) return forbidden(res, '다이어리는 홈피 주인만 쓸 수 있습니다');

    const params = parseForm(await readBody(req));
    const day = String(params.get('day') || '').trim() || kstDayKey();
    const title = String(params.get('title') || '');
    const body = String(params.get('body') || '');
    // 공개 범위 — 예전 클라이언트처럼 안 보내면 '전체' (v2 하위 호환)
    const visibility = String(params.get('visibility') || '전체');

    const error = validateDiary({ day, title, body });
    if (error) return sendHompyState(req, res, owner, viewer, 'tab=diary', 400, error);
    if (!DIARY_VISIBILITIES.includes(visibility)) {
      return sendHompyState(req, res, owner, viewer, 'tab=diary', 400, '공개 범위를 다시 선택해 주세요');
    }

    db.prepare('INSERT INTO diary (owner_id, day, title, body, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(owner.id, day, title.trim(), body, visibility, new Date().toISOString());
    redirect(res, `/hompy/${owner.username}?tab=diary`, 303);
  }

  async function handleDiaryDelete(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/diary\/(\d+)\/delete\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) return forbidden(res, '다이어리는 홈피 주인만 삭제할 수 있습니다');

    const entry = db.prepare('SELECT id FROM diary WHERE id = ? AND owner_id = ?').get(Number(m[2]), owner.id);
    if (!entry) return notFound(res);

    db.prepare('DELETE FROM diary WHERE id = ?').run(entry.id);
    redirect(res, `/hompy/${owner.username}?tab=diary`, 303);
  }

  /* ----- 사진첩 (주인만) ----- */

  async function handlePhotoPost(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/photo\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) return forbidden(res, '사진은 홈피 주인만 올릴 수 있습니다');

    const back = 'tab=photo';
    let buf;
    try {
      buf = await readBodyBuffer(req, PHOTO_REQUEST_MAX);
    } catch (err) {
      if (err && err.statusCode === 413) {
        return sendHompyState(req, res, owner, viewer, back, 413, '사진 용량이 너무 큽니다 (200KB 이하)');
      }
      throw err;
    }

    const parsed = parseMultipart(buf, req.headers['content-type']);
    if (!parsed) return sendHompyState(req, res, owner, viewer, back, 400, '업로드 요청이 올바르지 않습니다');

    const titleError = validatePhotoTitle(parsed.fields.title);
    if (titleError) return sendHompyState(req, res, owner, viewer, back, 400, titleError);

    const file = parsed.files.find((f) => f.name === 'photo') || parsed.files[0];
    if (!file || file.data.length === 0) {
      return sendHompyState(req, res, owner, viewer, back, 400, '사진 파일을 선택해 주세요');
    }

    const kind = detectImageKind(file.data);
    if (!kind) return sendHompyState(req, res, owner, viewer, back, 400, 'PNG 또는 JPEG 사진만 올릴 수 있습니다');
    if (file.data.length > PHOTO_MAX_BYTES) {
      return sendHompyState(req, res, owner, viewer, back, 400, '사진은 200KB 이하여야 합니다');
    }

    // 파일 이름은 서버가 새로 짓는다(사용자가 보낸 이름은 쓰지 않음)
    const fileName = `${Date.now().toString(36)}${crypto.randomBytes(8).toString('hex')}.${kind}`;
    fs.writeFileSync(path.join(photoDir, fileName), file.data, { mode: 0o644 });
    const mime = kind === 'png' ? 'image/png' : 'image/jpeg';
    db.prepare('INSERT INTO photos (owner_id, title, file, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(owner.id, String(parsed.fields.title).trim(), fileName, mime, file.data.length, new Date().toISOString());
    redirect(res, `/hompy/${owner.username}?tab=photo`, 303);
  }

  function removePhotoFile(file) {
    if (!PHOTO_FILE_RE.test(String(file))) return;
    try {
      fs.rmSync(path.join(photoDir, file), { force: true });
    } catch {
      // 파일이 이미 없어도 DB 정리는 진행한다
    }
  }

  async function handlePhotoDelete(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/photo\/(\d+)\/delete\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) return forbidden(res, '사진은 홈피 주인만 삭제할 수 있습니다');

    const row = fetchPhoto(owner.id, Number(m[2]));
    if (!row) return notFound(res);

    // 사진과 그 댓글은 함께 지운다
    db.prepare('DELETE FROM photo_comments WHERE photo_id = ?').run(row.id);
    db.prepare('DELETE FROM photos WHERE id = ?').run(row.id);
    removePhotoFile(row.file);
    redirect(res, `/hompy/${owner.username}?tab=photo`, 303);
  }

  /* ----- 사진 댓글 (로그인한 누구나) ----- */

  async function handleCommentPost(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/photo\/(\d+)\/comment\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/'); // 로그인한 누구나 쓸 수 있다

    const photo = fetchPhoto(owner.id, Number(m[2]));
    if (!photo) return notFound(res);

    const back = `tab=photo&photo=${photo.id}`;
    const params = parseForm(await readBody(req));
    const raw = String(params.get('body') || '');
    const error = validateCommentBody(raw);
    if (error) return sendHompyState(req, res, owner, viewer, back, 400, error);

    db.prepare('INSERT INTO photo_comments (photo_id, author_id, body, created_at) VALUES (?, ?, ?, ?)')
      .run(photo.id, viewer.id, raw.trim(), new Date().toISOString());
    redirect(res, `/hompy/${owner.username}?${back}`, 303);
  }

  async function handleCommentDelete(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/photo\/(\d+)\/comment\/(\d+)\/delete\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');

    const photo = fetchPhoto(owner.id, Number(m[2]));
    if (!photo) return notFound(res);

    const back = `tab=photo&photo=${photo.id}`;
    const comment = db.prepare(
      `SELECT c.id, c.author_id FROM photo_comments c
       JOIN photos p ON p.id = c.photo_id
       WHERE c.id = ? AND p.id = ? AND p.owner_id = ?`
    ).get(Number(m[3]), photo.id, owner.id);
    if (!comment) return notFound(res);

    // 댓글을 쓴 사람 또는 그 홈피 주인만 삭제 가능
    if (viewer.id !== comment.author_id && viewer.id !== owner.id) {
      return forbidden(res, '이 댓글을 삭제할 권한이 없습니다');
    }
    db.prepare('DELETE FROM photo_comments WHERE id = ?').run(comment.id);
    redirect(res, `/hompy/${owner.username}?${back}`, 303);
  }

  /* ----- 게시판 (주인만) ----- */

  async function handleBoardPost(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/board\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) return forbidden(res, '게시판은 홈피 주인만 쓸 수 있습니다');

    const params = parseForm(await readBody(req));
    const title = String(params.get('title') || '');
    const body = String(params.get('body') || '');

    const error = validateBoard({ title, body });
    if (error) return sendHompyState(req, res, owner, viewer, 'tab=board', 400, error);

    db.prepare('INSERT INTO board (owner_id, title, body, created_at) VALUES (?, ?, ?, ?)')
      .run(owner.id, title.trim(), body, new Date().toISOString());
    redirect(res, `/hompy/${owner.username}?tab=board`, 303);
  }

  async function handleBoardDelete(req, res, pathname) {
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{1,32})\/board\/(\d+)\/delete\/?$/);
    if (!m) return notFound(res);

    const owner = fetchOwner(m[1]);
    if (!owner) return notFound(res);

    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    if (viewer.id !== owner.id) return forbidden(res, '게시판은 홈피 주인만 삭제할 수 있습니다');

    const post = db.prepare('SELECT id FROM board WHERE id = ? AND owner_id = ?').get(Number(m[2]), owner.id);
    if (!post) return notFound(res);

    db.prepare('DELETE FROM board WHERE id = ?').run(post.id);
    redirect(res, `/hompy/${owner.username}?tab=board`, 303);
  }

  /* ----- 미니룸 (v4 §E) ----- */

  function sendJson(res, status, obj) {
    const buf = Buffer.from(JSON.stringify(obj), 'utf8');
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': buf.length });
    res.end(buf);
  }

  function fetchUserByName(username) {
    return db.prepare('SELECT id, username FROM users WHERE username = ?').get(username);
  }

  function handleMiniroomPage(req, res) {
    const viewer = currentUser(req);
    if (!viewer) return redirect(res, '/');
    const room = miniroom.roomView(db, viewer.id, viewer.username);
    sendHtml(res, 200, views.renderMiniroomPage({ user: viewer, room, catalog: miniroom.catalog() }));
  }

  function handleMiniroomCatalog(req, res) {
    if (!currentUser(req)) return sendJson(res, 401, { error: '로그인이 필요합니다' });
    sendJson(res, 200, miniroom.catalog());
  }

  function handleMiniroomGet(req, res, username) {
    const viewer = currentUser(req);
    if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
    const owner = fetchUserByName(username);
    if (!owner) return sendJson(res, 404, { error: '없는 아이디입니다' });
    sendJson(res, 200, miniroom.roomView(db, owner.id, owner.username));
  }

  async function handleMiniroomPut(req, res, username) {
    // 거부 우선순위: 401 → 404 → 403 → 413·400 → 409
    const viewer = currentUser(req);
    if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
    const owner = fetchUserByName(username);
    if (!owner) return sendJson(res, 404, { error: '없는 아이디입니다' });
    if (viewer.id !== owner.id) return sendJson(res, 403, { error: '주인만 저장할 수 있습니다' });

    let buf;
    try {
      buf = await readBodyBuffer(req);
    } catch (err) {
      if (err && err.statusCode === 413) return sendJson(res, 413, { error: '본문이 너무 큽니다' });
      return sendJson(res, 400, { error: '요청을 읽지 못했습니다' });
    }
    let parsed;
    try {
      parsed = JSON.parse(buf.toString('utf8'));
    } catch {
      return sendJson(res, 400, { error: 'JSON 본문이 아닙니다' });
    }
    const result = miniroom.validateBody(parsed);
    if (result.error) return sendJson(res, 400, { error: result.error });

    const current = miniroom.ensureRoom(db, owner.id);
    if (current.version !== parsed.version) {
      return sendJson(res, 409, { error: '다른 창에서 먼저 저장했습니다. 새로고침 후 다시 시도해 주세요' });
    }
    const nextVersion = current.version + 1;
    const upd = db.prepare(
      `UPDATE miniroom SET wall = ?, floor = ?, message = ?, items = ?, version = ?
       WHERE owner_id = ? AND version = ?`
    ).run(result.room.wall, result.room.floor, result.room.message, JSON.stringify(result.room.items), nextVersion, owner.id, parsed.version);
    if (Number(upd.changes) !== 1) {
      return sendJson(res, 409, { error: '다른 창에서 먼저 저장했습니다. 새로고침 후 다시 시도해 주세요' });
    }
    sendJson(res, 200, { version: nextVersion });
  }

  /* ----- 디스패치 ----- */

  return async function handle(req, res) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return sendHtml(res, 400, views.renderError(400, '잘못된 요청입니다'));
    }
    const pathname = url.pathname.replace(/\/{2,}/g, '/');
    const query = url.searchParams;
    const method = req.method;

    // CSRF 방어(v3 §C): 상태 변경 요청이 Origin 헤더를 보내면 같은 호스트여야 한다
    // (Origin 헤더 자체가 없으면 — curl·구형 클라이언트 — 허용)
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      const origin = req.headers.origin;
      if (origin) {
        let sameHost = false;
        try {
          sameHost = new URL(origin).host === String(req.headers.host || '');
        } catch {
          sameHost = false;
        }
        if (!sameHost) return forbidden(res, '사이트 밖에서 온 요청입니다');
      }
    }

    try {
      if (method === 'GET' && pathname === '/healthz') return handleHealthz(req, res);
      if (method === 'GET' && STATIC_FILES.has(pathname)) return handleStatic(req, res, pathname);
      if (method === 'GET' && pathname === '/') return handleMain(req, res, query);
      if (method === 'GET' && pathname === '/signup') return handleSignupForm(req, res);
      if (method === 'GET' && pathname === '/ilchon') return handleIlchonPage(req, res, query);
      if (method === 'GET' && pathname.replace(/\/+$/, '') === '/miniroom') return handleMiniroomPage(req, res);
      if (method === 'GET' && pathname.replace(/\/+$/, '') === '/api/miniroom-catalog') return handleMiniroomCatalog(req, res);
      if ((method === 'GET' || method === 'PUT') && /^\/api\/miniroom\/[a-z0-9_]{1,32}\/?$/.test(pathname)) {
        const mm = /^\/api\/miniroom\/([a-z0-9_]{1,32})\/?$/.exec(pathname);
        if (mm) return method === 'GET' ? handleMiniroomGet(req, res, mm[1]) : await handleMiniroomPut(req, res, mm[1]);
      }
      if (method === 'POST' && pathname === '/signup') return await handleSignupPost(req, res);
      if (method === 'POST' && pathname === '/login') return await handleLoginPost(req, res);
      if (method === 'POST' && pathname === '/logout') return handleLogoutPost(req, res);
      if (method === 'POST' && /^\/ilchon\/\d+\/(accept|reject)\/?$/.test(pathname)) return handleIlchonRespond(req, res, pathname);
      if (method === 'GET' && /^\/photos\/[a-z0-9_-]+\.(?:png|jpg)$/.test(pathname)) return handlePhotoFile(req, res, pathname);
      if (method === 'GET' && /^\/hompy\/[a-z0-9_]{1,32}\/random\/?$/.test(pathname)) return handlePadotagiRandom(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/ilchon\/?$/.test(pathname)) return await handleIlchonApply(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/profile\/?$/.test(pathname)) return await handleProfilePost(req, res, pathname);
      if (method === 'GET' && /^\/hompy\/[a-z0-9_]{1,32}\/?$/.test(pathname)) return handleHompy(req, res, pathname, query);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/guestbook\/?$/.test(pathname)) return await handleGuestbookPost(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/guestbook\/\d+\/delete\/?$/.test(pathname)) return await handleGuestbookDelete(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/diary\/?$/.test(pathname)) return await handleDiaryPost(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/diary\/\d+\/delete\/?$/.test(pathname)) return await handleDiaryDelete(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/photo\/?$/.test(pathname)) return await handlePhotoPost(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/photo\/\d+\/delete\/?$/.test(pathname)) return await handlePhotoDelete(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/photo\/\d+\/comment\/?$/.test(pathname)) return await handleCommentPost(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/photo\/\d+\/comment\/\d+\/delete\/?$/.test(pathname)) return await handleCommentDelete(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/board\/?$/.test(pathname)) return await handleBoardPost(req, res, pathname);
      if (method === 'POST' && /^\/hompy\/[a-z0-9_]{1,32}\/board\/\d+\/delete\/?$/.test(pathname)) return await handleBoardDelete(req, res, pathname);
      notFound(res);
    } catch (err) {
      const status = err && err.statusCode ? err.statusCode : 500;
      // 스택 트레이스·SQL·경로 등은 클라이언트에 싣지 않는다(서버 로그에만 남긴다)
      console.error(`[error] ${method} ${pathname} -> ${status}: ${err && err.stack ? err.stack : err}`);
      if (!res.headersSent) {
        sendHtml(res, status === 413 ? 413 : 500, views.renderError(status === 413 ? 413 : 500, '요청을 처리하지 못했습니다'));
      }
    }
  };
};