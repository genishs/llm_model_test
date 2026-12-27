'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');
const db = require('./db');
const auth = require('./auth');
const util = require('./util');
const log = require('./log');
const { renderMain } = require('./views/main');
const { renderSignup } = require('./views/signup');
const { renderHompy, TAB_IDS } = require('./views/hompy');
const { renderIlchon } = require('./views/ilchon');
const { notFound, forbidden } = require('./views/common');
const { parseMultipart, detectImageType, IMAGE_TYPES } = require('./upload');

const STATIC_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function currentUser(req) {
  return auth.getSession(util.getSessionCookie(req));
}

function hompyTab(params) {
  const tab = params.get('tab') || 'home';
  return TAB_IDS.includes(tab) ? tab : 'home';
}

function hompyPage(params) {
  const n = Number.parseInt(params.get('page'), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function handleStatic(req, res, urlPath) {
  if (!urlPath.startsWith('/public/')) return false;
  const rel = urlPath.slice('/public/'.length);
  if (rel.includes('..') || rel.startsWith('/')) return false;
  const filePath = path.join(config.publicDir, rel);
  const ext = path.extname(filePath);
  const type = STATIC_TYPES[ext];
  if (!type) return false;
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  const body = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
  });
  res.end(body);
  return true;
}

function route(req, res, url) {
  const urlPath = url.pathname;
  const session = currentUser(req);

  // ── 정적 파일 ──
  if (handleStatic(req, res, urlPath)) return;

  // ── healthz: 로그인 없이 DB 1회 접근 확인 ──
  if (req.method === 'GET' && urlPath === '/healthz') {
    db.ping();
    util.sendText(res, 200, 'ok');
    return;
  }

  // ── 메인 ──
  if (req.method === 'GET' && urlPath === '/') {
    const user = session ? db.getUserById(session.userId) : null;
    // 받은 일촌 신청 수(SPEC v3 §A): 메인에 표시
    const ilchonPending = user ? db.countPendingRequests(user.id) : 0;
    util.sendHtml(res, 200, renderMain({ session: user ? session : null, user, ilchonPending }));
    return;
  }

  // ── 회원가입 ──
  if (req.method === 'GET' && urlPath === '/signup') {
    util.sendHtml(res, 200, renderSignup({}));
    return;
  }
  if (req.method === 'POST' && urlPath === '/signup') {
    handleSignup(req, res);
    return;
  }

  // ── 로그인/로그아웃 ──
  if (req.method === 'POST' && urlPath === '/login') {
    handleLogin(req, res);
    return;
  }
  if (req.method === 'POST' && urlPath === '/logout') {
    auth.destroySession(util.getSessionCookie(req));
    util.clearSessionCookie(res);
    util.redirect(res, '/');
    return;
  }

  // ── 비로그인 사용자는 메인으로 ──
  if (urlPath === '/hompy' || urlPath.startsWith('/hompy/') || urlPath === '/ilchon' || urlPath.startsWith('/ilchon/')) {
    if (!session) {
      util.redirect(res, '/');
      return;
    }
  }

  // ── 일촌 관리 페이지 (SPEC v3 §A) ──
  if (req.method === 'GET' && urlPath === '/ilchon') {
    handleIlchonPage(req, res, session, url.searchParams);
    return;
  }
  const ilchonActionMatch = urlPath.match(/^\/ilchon\/(\d+)\/(accept|reject)\/?$/);
  if (req.method === 'POST' && ilchonActionMatch) {
    handleIlchonAction(req, res, session, Number(ilchonActionMatch[1]), ilchonActionMatch[2]);
    return;
  }

  // ── 미니홈피 ──
  const hompyMatch = urlPath.match(/^\/hompy\/([^/]+)\/?$/);
  if (req.method === 'GET' && hompyMatch) {
    handleHompy(req, res, session, decodeURIComponent(hompyMatch[1]), url.searchParams);
    return;
  }

  // ── 방명록 작성 ──
  const gbMatch = urlPath.match(/^\/hompy\/([^/]+)\/guestbook\/?$/);
  if (req.method === 'POST' && gbMatch) {
    handleGuestbookAdd(req, res, session, decodeURIComponent(gbMatch[1]));
    return;
  }

  // ── 방명록 삭제 ──
  const delMatch = urlPath.match(/^\/hompy\/([^/]+)\/guestbook\/(\d+)\/delete\/?$/);
  if (req.method === 'POST' && delMatch) {
    handleGuestbookDelete(req, res, session, decodeURIComponent(delMatch[1]), Number(delMatch[2]), url.searchParams);
    return;
  }

  // ── 일촌 신청 (남의 홈피 좌측 열) ──
  const ilchonReqMatch = urlPath.match(/^\/hompy\/([^/]+)\/ilcheon\/request\/?$/);
  if (req.method === 'POST' && ilchonReqMatch) {
    handleIlchonRequest(req, res, session, decodeURIComponent(ilchonReqMatch[1]));
    return;
  }

  // ── 사진 파일: 서버가 만든 추측 불가 이름으로만 공개된다 ──
  if (req.method === 'GET') {
    const photoMatch = urlPath.match(/^\/photo\/([^/]+)$/);
    if (photoMatch) {
      handlePhotoFile(req, res, decodeURIComponent(photoMatch[1]));
      return;
    }
  }

  // ── 다이어리/사진/게시판: 목록의 개별 글 ──
  const detailMatch = urlPath.match(/^\/hompy\/([^/]+)\/(diary|photo|board)\/(\d+)\/?$/);
  if (req.method === 'GET' && detailMatch) {
    handleHompyDetail(req, res, session, decodeURIComponent(detailMatch[1]), detailMatch[2], Number(detailMatch[3]));
    return;
  }

  // ── 다이어리/사진/게시판: 작성 ──
  const addMatch = urlPath.match(/^\/hompy\/([^/]+)\/(diary|photo|board)\/?$/);
  if (req.method === 'POST' && addMatch) {
    const username = decodeURIComponent(addMatch[1]);
    const kind = addMatch[2];
    if (kind === 'photo') handlePhotoAdd(req, res, session, username);
    else handleContentAdd(req, res, session, username, kind);
    return;
  }

  // ── 다이어리/사진/게시판: 삭제 ──
  const contentDelMatch = urlPath.match(/^\/hompy\/([^/]+)\/(diary|photo|board)\/(\d+)\/delete\/?$/);
  if (req.method === 'POST' && contentDelMatch) {
    const username = decodeURIComponent(contentDelMatch[1]);
    const kind = contentDelMatch[2];
    const id = Number(contentDelMatch[3]);
    // 사진은 파일도 함께 지운다
    if (kind === 'photo') handlePhotoDelete(req, res, session, username, id);
    else handleContentDelete(req, res, session, username, kind, id);
    return;
  }

  util.sendHtml(res, 404, notFound());
}

function handleLogin(req, res) {
  util.readForm(req)
    .then((form) => {
      const username = String(form.get('username') || '').trim();
      const password = String(form.get('password') || '');
      const authUser = db.getAuthByName(username);
      let ok = false;
      if (authUser) {
        ok = auth.verifyPassword(password, authUser.password_hash, authUser.salt);
      } else {
        ok = auth.verifyPasswordDummy(password);
      }
      if (!ok) {
        // 계정 존재 여부를 노출하지 않는 동일 메시지
        util.sendHtml(res, 401, renderMain({ session: null, user: null, error: '아이디 또는 비밀번호가 올바르지 않습니다', username }));
        return;
      }
      // 세션 고정 방지: 로그인 성공 시 기존 세션을 폐기하고 새 세션 값을 발급한다
      auth.destroySession(util.getSessionCookie(req));
      const user = db.getUserById(authUser.id);
      const sid = auth.createSession(user);
      util.setSessionCookie(res, sid);
      util.redirect(res, '/');
    })
    .catch(() => util.redirect(res, '/'));
}

function handleSignup(req, res) {
  util.readForm(req)
    .then((form) => {
      const username = String(form.get('username') || '').trim();
      const password = String(form.get('password') || '');
      const confirm = String(form.get('confirm') || '');
      const nickname = String(form.get('nickname') || '').trim();

      let error = '';
      if (!util.validateUsername(username)) error = 'username';
      else if (db.getUserByUsername(username)) error = 'username_taken';
      else if (!util.validatePassword(password)) error = 'password';
      else if (password !== confirm) error = 'confirm';
      else if (!util.validateNickname(nickname)) error = 'nickname';

      if (error) {
        util.sendHtml(res, 400, renderSignup({ error, username, nickname }));
        return;
      }
      db.createUser({ username, password, nickname, title: `${nickname}님의 미니홈피` });
      // SPEC §8: 가입하면 바로 로그인된 채로 메인으로 간다
      const user = db.getUserByUsername(username);
      auth.destroySession(util.getSessionCookie(req));
      const sid = auth.createSession(user);
      util.setSessionCookie(res, sid);
      util.redirect(res, '/');
    })
    .catch(() => util.redirect(res, '/'));
}

// ── 일촌 관계 계산 (SPEC v3 §A/§B) ────────────────────────────────
// 보는 사람(session) 기준 홈피 주인과의 관계를 계산한다.
// level: 'owner'(주인) | 'ilcheon'(일촌) | 'other'(그 외) — 다이어리 공개 범위 판정에 그대로 쓴다.
function ilchonViewInfo(session, owner) {
  const myId = session.userId;
  const info = {
    isOwner: myId === owner.id,
    isIlcheon: false,
    myName: '',
    sentPending: false,
    receivedPending: false,
    level: 'other',
  };
  if (info.isOwner) {
    info.level = 'owner';
    return info;
  }
  const pair = db.getIlchonPair(myId, owner.id);
  if (pair) {
    const names = db.ilchonNamesFor(pair, myId);
    info.isIlcheon = true;
    info.myName = names.myName;
    info.level = 'ilcheon';
    return info;
  }
  const pending = db.getPendingRequestBetween(myId, owner.id);
  if (pending) {
    info.sentPending = pending.from_id === myId;
    info.receivedPending = pending.to_id === myId;
  }
  return info;
}

// 다이어리 공개 범위: 이 글을 보여줘도 되는가?
function canSeeDiary(level, visibility) {
  if (level === 'owner') return true;
  if (visibility === 'public') return true;
  return level === 'ilcheon' && visibility === 'ilcheon';
}

function handleHompy(req, res, session, username, searchParams) {
  const owner = db.getUserByUsername(username);
  if (!owner) {
    util.sendHtml(res, 404, notFound());
    return;
  }
  const tab = hompyTab(searchParams);
  const page = hompyPage(searchParams);
  const today = util.kstTodayKey();
  const ilchon = ilchonViewInfo(session, owner);

  // 주인이 아닌 방문자만 방문 기록(같은 날 1회)
  if (session.userId !== owner.id) {
    db.recordVisit(owner.id, session.userId, today);
  }
  const stats = db.visitStats(owner.id, today);
  const view = {
    session,
    owner,
    stats,
    ilchon,
    ilchonError: searchParams.get('ilchon_error') || '',
    ilchonMsg: searchParams.get('ilchon') || '',
    tab,
    gb: null,
    diary: null,
    photos: null,
    board: null,
    detail: null,
    gbError: searchParams.get('gb_error') || '',
    diaryError: searchParams.get('diary_error') || '',
    photoError: searchParams.get('photo_error') || '',
    boardError: searchParams.get('board_error') || '',
  };

  // 선택한 탭의 목록만 조회한다
  if (tab === 'guestbook') view.gb = db.guestbookPage(owner.id, page);
  // 다이어리는 보는 사람 권한(공개 범위)만큼만 조회한다(SPEC v3 §B)
  else if (tab === 'diary') view.diary = db.diaryListFor(owner.id, ilchon.level, config.diaryListLimit);
  else if (tab === 'photo') view.photos = db.photoList(owner.id, config.photoListLimit);
  else if (tab === 'board') view.board = db.boardList(owner.id, config.boardListLimit);

  // 홈 탭(SPEC §D): 네 게시판의 최근 3개
  view.gbRecent = db.guestbookRecent(owner.id, 3);
  view.diaryRecent = db.diaryRecentFor(owner.id, ilchon.level, 3);
  view.photoRecent = db.photoRecent(owner.id, 3);
  view.boardRecent = db.boardRecent(owner.id, 3);

  util.sendHtml(res, 200, renderHompy(view));
}

// ── 다이어리/사진/게시판 ───────────────────────────────────────────
const CONTENT_KINDS = ['diary', 'board'];
const DIARY_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// 달력에 없는 날짜(예: 2026-02-30)는 거른다
function validDiaryDate(value) {
  if (!DIARY_DATE_RE.test(value)) return false;
  const t = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === value;
}

function handleContentAdd(req, res, session, username, kind) {
  util.readForm(req)
    .then((form) => {
      const owner = db.getUserByUsername(username);
      const back = `/hompy/${encodeURIComponent(username)}?tab=${kind}`;
      if (!owner) {
        util.redirect(res, '/');
        return;
      }
      // SPEC §E: 쓰기는 홈피 주인만
      if (session.userId !== owner.id) {
        util.redirect(res, `${back}&${kind}_error=nopermission`);
        return;
      }
      const title = String(form.get('title') || '').trim();
      const content = String(form.get('content') || '').replace(/\r\n/g, '\n').trim();
      const titleMax = kind === 'diary' ? config.diaryTitleMaxLength : config.boardTitleMaxLength;
      const contentMax = kind === 'diary' ? config.diaryMaxLength : config.boardMaxLength;

      let diaryDate = util.kstTodayKey();
      // 공개 범위(SPEC v3 §B): 기본값 'public'(전체). 잘못된 값은 거부.
      let visibility = 'public';
      let error = '';
      if (kind === 'diary') {
        const raw = String(form.get('diary_date') || '').trim();
        if (raw && !validDiaryDate(raw)) error = 'baddate';
        else if (raw) diaryDate = raw;
        const vis = String(form.get('visibility') || 'public');
        if (vis !== 'public' && vis !== 'ilcheon' && vis !== 'private') error = 'badvisibility';
        else visibility = vis;
      }
      if (!error && !title) error = 'notitle';
      if (!error && title.length > titleMax) error = 'titletoolong';
      if (!error && !content) error = 'nocontent';
      if (!error && content.length > contentMax) error = 'contenttoolong';
      if (error) {
        util.redirect(res, `${back}&${kind}_error=${error}`);
        return;
      }

      const id = kind === 'diary'
        ? db.diaryAdd(owner.id, title, content, diaryDate, visibility)
        : db.boardAdd(owner.id, title, content);
      // POST-redirect-GET: 새로고침해도 중복 작성되지 않는다
      util.redirect(res, `/hompy/${encodeURIComponent(username)}/${kind}/${id}`);
    })
    .catch((err) => {
      const status = err && err.statusCode;
      const back = `/hompy/${encodeURIComponent(username)}?tab=${kind}`;
      if (status === 413) util.redirect(res, `${back}&${kind}_error=contenttoolong`);
      else util.redirect(res, '/');
    });
}

function handlePhotoAdd(req, res, session, username) {
  util.readBody(req, config.uploadBodyMaxBytes)
    .then((buf) => {
      const owner = db.getUserByUsername(username);
      const back = `/hompy/${encodeURIComponent(username)}?tab=photo`;
      if (!owner) {
        util.redirect(res, '/');
        return;
      }
      if (session.userId !== owner.id) {
        util.redirect(res, `${back}&photo_error=nopermission`);
        return;
      }

      const contentType = String(req.headers['content-type'] || '');
      let title = '';
      let data = null;
      if (/multipart\/form-data/i.test(contentType)) {
        let parsed;
        try {
          parsed = parseMultipart(buf, contentType);
        } catch (err) {
          util.redirect(res, `${back}&photo_error=badbody`);
          return;
        }
        title = String(parsed.fields.title || '').trim();
        const file = parsed.files.file;
        data = file ? file.data : null;
      } else if (/application\/json/i.test(contentType)) {
        // JSON API: { "title": "...", "data": "<base64 PNG|JPEG>" }
        let payload;
        try {
          payload = JSON.parse(buf.toString('utf8'));
        } catch {
          util.redirect(res, `${back}&photo_error=badjson`);
          return;
        }
        title = String(payload.title || '').trim();
        const raw = String(payload.data || '').replace(/^data:[^;]*;base64,/, '');
        data = Buffer.from(raw, 'base64');
      } else {
        util.redirect(res, `${back}&photo_error=badbody`);
        return;
      }

      let error = '';
      if (!title) error = 'notitle';
      else if (title.length > config.photoTitleMaxLength) error = 'titletoolong';
      if (!error && (!data || data.length === 0)) error = 'nofile';
      // SPEC §B: 204,800바이트(200KB) 초과 금지
      if (!error && data.length > config.photoMaxBytes) error = 'toobig';
      const type = error ? null : detectImageType(data);
      if (!error && !type) error = 'notimage';
      if (error) {
        // 위반 파일은 저장하지 않는다
        util.redirect(res, `${back}&photo_error=${error}`);
        return;
      }

      const meta = IMAGE_TYPES[type];
      const filename = `p${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${meta.ext}`;
      const filePath = path.join(config.photosDir, filename);
      try {
        fs.writeFileSync(filePath, data, { mode: 0o600 });
      } catch {
        util.redirect(res, `${back}&photo_error=badbody`);
        return;
      }
      let photoId = 0;
      try {
        photoId = db.photoAdd(owner.id, title, filename, meta.contentType, data.length);
      } catch (err) {
        try { fs.rmSync(filePath, { force: true }); } catch { /* 정리 실패는 무시 */ }
        util.redirect(res, `${back}&photo_error=badbody`);
        return;
      }
      util.redirect(res, `/hompy/${encodeURIComponent(username)}/photo/${photoId}`);
    })
    .catch((err) => {
      const back = `/hompy/${encodeURIComponent(username)}?tab=photo`;
      if (err && err.statusCode === 413) util.redirect(res, `${back}&photo_error=toobig`);
      else util.redirect(res, '/');
    });
}

function handleContentDelete(req, res, session, username, kind, id) {
  const owner = db.getUserByUsername(username);
  if (!owner) {
    util.redirect(res, '/');
    return;
  }
  const back = `/hompy/${encodeURIComponent(username)}?tab=${kind}`;
  const item = kind === 'diary' ? db.diaryGet(id) : db.boardGet(id);
  if (!item) {
    util.redirect(res, `${back}&${kind}_error=deleted`);
    return;
  }
  // 남의 글은 삭제할 수 없다
  if (item.user_id !== owner.id || session.userId !== owner.id) {
    util.redirect(res, `${back}&${kind}_error=nopermission`);
    return;
  }
  if (kind === 'diary') db.diaryDelete(id);
  else db.boardDelete(id);
  util.redirect(res, back);
}

function handlePhotoDelete(req, res, session, username, id) {
  const owner = db.getUserByUsername(username);
  if (!owner) {
    util.redirect(res, '/');
    return;
  }
  const back = `/hompy/${encodeURIComponent(username)}?tab=photo`;
  const item = db.photoGet(id);
  if (!item) {
    util.redirect(res, `${back}&photo_error=deleted`);
    return;
  }
  if (item.user_id !== owner.id || session.userId !== owner.id) {
    util.redirect(res, `${back}&photo_error=nopermission`);
    return;
  }
  db.photoDelete(id);
  // 기록과 함께 파일도 지운다
  if (item.filename && /^[0-9a-zA-Z_.-]+$/.test(item.filename)) {
    try { fs.rmSync(path.join(config.photosDir, item.filename), { force: true }); } catch { /* 무시 */ }
  }
  util.redirect(res, back);
}

function handleHompyDetail(req, res, session, username, kind, id) {
  const owner = db.getUserByUsername(username);
  if (!owner) {
    util.sendHtml(res, 404, notFound());
    return;
  }
  const today = util.kstTodayKey();
  if (session.userId !== owner.id) db.recordVisit(owner.id, session.userId, today);
  const stats = db.visitStats(owner.id, today);
  const ilchon = ilchonViewInfo(session, owner);

  const item = kind === 'diary' ? db.diaryGet(id) : kind === 'photo' ? db.photoGet(id) : db.boardGet(id);
  // 남의 글은 없는 것으로 취급한다
  if (!item || item.user_id !== owner.id) {
    util.sendHtml(res, 404, notFound());
    return;
  }
  // 다이어리 공개 범위(SPEC v3 §B): 권한 없으면 403. 제목·본문은 노출하지 않는다.
  if (kind === 'diary' && !canSeeDiary(ilchon.level, item.visibility)) {
    util.sendHtml(res, 403, forbidden());
    return;
  }
  util.sendHtml(res, 200, renderHompy({
    session,
    owner,
    stats,
    ilchon,
    ilchonError: '',
    ilchonMsg: '',
    tab: kind,
    gb: null,
    diary: null,
    photos: null,
    board: null,
    detail: { kind, item },
    gbError: '',
    diaryError: '',
    photoError: '',
    boardError: '',
    gbRecent: db.guestbookRecent(owner.id, 3),
    diaryRecent: db.diaryRecentFor(owner.id, ilchon.level, 3),
    photoRecent: db.photoRecent(owner.id, 3),
    boardRecent: db.boardRecent(owner.id, 3),
  }));
}

function handlePhotoFile(req, res, filename) {
  // 경로 traversal 차단: 서버가 만든 이름 형식만 허용
  if (!/^[0-9a-zA-Z_.-]+$/.test(filename) || filename.includes('..')) {
    util.sendHtml(res, 404, notFound());
    return;
  }
  // DB에 기록된 사진만 서빙한다(임의 파일 서빙 방지)
  const photo = db.photoGetByFilename(filename);
  if (!photo) {
    util.sendHtml(res, 404, notFound());
    return;
  }
  let body;
  try {
    body = fs.readFileSync(path.join(config.photosDir, filename));
  } catch {
    util.sendHtml(res, 404, notFound());
    return;
  }
  res.writeHead(200, {
    'Content-Type': photo.content_type,
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function handleGuestbookAdd(req, res, session, username) {
  util.readForm(req)
    .then((form) => {
      const owner = db.getUserByUsername(username);
      if (!owner) {
        util.redirect(res, '/');
        return;
      }
      const content = String(form.get('content') || '').trim();
      let error = '';
      if (!content) error = 'empty';
      else if (content.length > config.guestbookMaxLength) error = 'toolong';
      if (error) {
        util.redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook&gb_error=${error}`);
        return;
      }
      db.addGuestbook(owner.id, session.userId, content);
      // POST-redirect-GET: 새로고침해도 중복 작성되지 않는다
      util.redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook`);
    })
    .catch(() => util.redirect(res, '/'));
}

function handleGuestbookDelete(req, res, session, username, id, searchParams) {
  const owner = db.getUserByUsername(username);
  if (!owner) {
    util.redirect(res, '/');
    return;
  }
  const entry = db.getGuestbookEntry(id);
  let error = '';
  let page = hompyPage(searchParams);
  if (!entry) {
    error = 'deleted';
  } else if (entry.author_id !== session.userId && owner.id !== session.userId) {
    error = 'nopermission';
  } else {
    db.deleteGuestbook(id);
    // 삭제 후 해당 페이지가 비면 이전 페이지로
    const count = db.guestbookPage(owner.id, 1).total;
    const size = config.guestbookPageSize;
    const lastPage = Math.max(1, Math.ceil(count / size));
    page = Math.min(page, lastPage);
  }
  const suffix = error ? `&gb_error=${error}` : '';
  util.redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook&page=${page}${suffix}`);
}

// ── 일촌 (SPEC v3 §A) ─────────────────────────────────────────────
const ILCHON_MSG_MAX = 100;
const ILCHON_NAME_MAX = 10;

function handleIlchonPage(req, res, session, searchParams) {
  const user = db.getUserById(session.userId);
  if (!user) {
    auth.destroySession(util.getSessionCookie(req));
    util.clearSessionCookie(res);
    util.redirect(res, '/');
    return;
  }
  util.sendHtml(res, 200, renderIlchon({
    user,
    requests: db.listPendingRequestsFor(user.id),
    ilchons: db.listIlchons(user.id),
    error: searchParams.get('ilchon_error') || '',
    msg: searchParams.get('ilchon') || '',
  }));
}

// 수락/거절: 신청을 받은 사람에게만 허용(서버에서 to_id 확인).
function handleIlchonAction(req, res, session, id, action) {
  const back = '/ilchon';
  if (action === 'accept') {
    let result;
    try {
      result = db.acceptIlchonRequest(id, session.userId);
    } catch {
      util.redirect(res, `${back}?ilchon_error=failed`);
      return;
    }
    if (!result.ok) {
      util.redirect(res, `${back}?ilchon_error=${result.reason === 'nopermission' ? 'nopermission' : 'notfound'}`);
      return;
    }
    util.redirect(res, `${back}?ilchon=accepted`);
    return;
  }
  const ok = db.rejectIlchonRequest(id, session.userId);
  if (!ok) {
    util.redirect(res, `${back}?ilchon_error=notfound`);
    return;
  }
  util.redirect(res, `${back}?ilchon=rejected`);
}

// 남의 홈피에서 일촌 신청. 실패 사유는 쿼리 파라미터로 돌려보낸다.
function handleIlchonRequest(req, res, session, username) {
  util.readForm(req)
    .then((form) => {
      const owner = db.getUserByUsername(username);
      const back = `/hompy/${encodeURIComponent(username)}?tab=home`;
      if (!owner) {
        util.redirect(res, '/');
        return;
      }
      const myId = session.userId;
      if (myId === owner.id) {
        util.redirect(res, `${back}&ilchon_error=self`);
        return;
      }
      const message = String(form.get('message') || '').replace(/\r\n/g, '\n').trim();
      const myName = String(form.get('my_name') || '').trim();
      const theirName = String(form.get('their_name') || '').trim();

      let error = '';
      if (!myName || !theirName) error = 'noname';
      else if (myName.length > ILCHON_NAME_MAX || theirName.length > ILCHON_NAME_MAX) error = 'nametoolong';
      else if (message.length > ILCHON_MSG_MAX) error = 'messagetoolong';
      if (!error && db.getIlchonPair(myId, owner.id)) error = 'already';
      if (!error) {
        const pending = db.getPendingRequestBetween(myId, owner.id);
        if (pending) error = pending.from_id === myId ? 'sent' : 'received';
      }
      if (error) {
        util.redirect(res, `${back}&ilchon_error=${error}`);
        return;
      }

      try {
        db.addIlchonRequest(myId, owner.id, message, myName, theirName);
      } catch (err) {
        // 동시 중복 신청: 대기 중 신청 유일 인덱스가 막는다
        if (/UNIQUE/i.test(String(err && err.message))) {
          util.redirect(res, `${back}&ilchon_error=sent`);
        } else {
          util.redirect(res, `${back}&ilchon_error=failed`);
        }
        return;
      }
      util.redirect(res, `${back}&ilchon=sent`);
    })
    .catch(() => util.redirect(res, '/'));
}

module.exports = { route };