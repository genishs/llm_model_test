'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const dblib = require('./db');
const { isFriend, friendsOf, MOODS } = dblib;
const crypto = require('./crypto');
const sessions = require('./sessions');
const h = require('./html');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const DATA_DIR = process.env.DATA_DIR || './data';
const DB_PATH = path.join(DATA_DIR, 'hompy.db');

const db = dblib.open(DB_PATH);
dblib.seed(db);

const STATIC_DIR = path.join(__dirname, 'public');

// ---- low-level response helpers -------------------------------------------

function send(res, code, body, contentType = 'text/html; charset=utf-8') {
  const buf = Buffer.from(String(body), 'utf8');
  res.writeHead(code, {
    'Content-Type': contentType,
    'Content-Length': buf.length,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(buf);
}

function sendJson(res, code, obj) {
  send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      chunks.push(c);
      size += c.length;
      if (size > 2e6) { req.destroy(); }
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.alloc(0)));
  });
}

function parseForm(body, contentType) {
  const out = {};
  if (!body || body.length === 0) return out;
  const str = Buffer.isBuffer(body) ? body.toString('utf8') : body;
  if (contentType && contentType.includes('application/x-www-form-urlencoded')) {
    for (const [k, v] of new URLSearchParams(str)) out[k] = v;
  } else if (contentType && contentType.includes('application/json')) {
    try {
      const obj = JSON.parse(str);
      for (const key of Object.keys(obj)) out[key] = obj[key];
    } catch { /* ignore malformed JSON */ }
  } else if (contentType && contentType.includes('multipart/form-data')) {
    parseMultipart(Buffer.isBuffer(body) ? body : Buffer.from(str, 'utf8'), contentType, out);
  }
  return out;
}

// Minimal multipart/form-data parser. Values are strings (utf-8) or Buffer
// (when the Content-Disposition filename indicates a file). body is a Buffer so
// binary file bytes are preserved without any text decoding.
function parseMultipart(body, contentType, out) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  if (!m) return;
  const boundary = m[1] || m[2];
  const delim = '--' + boundary;
  const delimBuf = Buffer.from(delim, 'utf8');
  const sepBuf = Buffer.from('\r\n\r\n', 'utf8');
  const crlf = Buffer.from('\r\n', 'utf8');

  // Record each boundary's start position, then slice the segments between them.
  const starts = [];
  let from = 0;
  let pos;
  while ((pos = body.indexOf(delimBuf, from)) !== -1) {
    starts.push(pos);
    from = pos + delimBuf.length;
  }
  if (starts.length === 0) return;

  for (let i = 0; i < starts.length; i++) {
    const start = starts[i] + delimBuf.length;
    const end = i + 1 < starts.length ? starts[i + 1] : body.length;
    let part = body.slice(start, end);
    // Remove the trailing CRLF that sits before each boundary delimiter.
    if (part.length >= crlf.length && part.subarray(part.length - crlf.length).equals(crlf)) {
      part = part.subarray(0, part.length - crlf.length);
    }
    const headerEnd = part.indexOf(sepBuf);
    if (headerEnd === -1) continue;
    const headerStr = part.subarray(0, headerEnd).toString('utf8');
    let value = part.subarray(headerEnd + 4);
    // Each part's value is followed by a CRLF before the next boundary.
    if (value.length >= crlf.length && value.subarray(value.length - crlf.length).equals(crlf)) {
      value = value.subarray(0, value.length - crlf.length);
    }
    const fm = /name="([^"]+)"/.exec(headerStr);
    if (!fm) continue;
    const key = fm[1];
    if (/filename="([^"]+)"/.exec(headerStr)) {
      out[key] = { filename: RegExp.$1, data: Buffer.from(value) };
    } else {
      out[key] = value.toString('utf8').trim();
    }
  }
}

function cookieHeader(token) {
  return `${sessions.COOKIE}=${encodeURIComponent(token)}; Domain=localhost; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`;
}

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'X-Content-Type-Options': 'nosniff' });
  res.end();
}

// ---- validation ------------------------------------------------------------

const ID_RE = /^[a-z0-9_]{4,16}$/;

function validateSignup(form) {
  const id = String(form.id || '').trim().toLowerCase();
  const password = String(form.password || '');
  const confirm = String(form.confirm || '');
  const nickname = String(form.nickname || '').trim();

  if (!ID_RE.test(id)) return '아이디는 소문자·숫자·밑줄 4~16자로 입력해주세요';
  if (password.length < 8) return '비밀번호는 8자 이상 입력해주세요';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return '비밀번호에 영문과 숫자를 각각 1자 이상 포함해주세요';
  if (confirm !== password) return '비밀번호 확인이 일치하지 않습니다';
  if (nickname.length < 2 || nickname.length > 10) return '닉네임은 2~10자로 입력해주세요';
  return null;
}

function lookupUserById(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

// ---- page builders ---------------------------------------------------------

function page(title, inner) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${h.escape(title)}</title>
<link rel="stylesheet" href="/public/style.css">
</head>
<body class="bg-main">
<div class="wrap">
${inner}
</div>
</body>
</html>`;
}

function logo() {
  return `<div class="logo">
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="2" y="6" width="24" height="18" rx="4" fill="#ff8c42"/>
    <rect x="6" y="11" width="6" height="6" rx="1" fill="#fff"/>
    <rect x="14" y="11" width="8" height="2" rx="1" fill="#fff"/>
    <rect x="14" y="15" width="8" height="2" rx="1" fill="#fff"/>
    <rect x="14" y="19" width="5" height="2" rx="1" fill="#fff"/>
  </svg>
  <span>짭이월드</span>
</div>`;
}

function mainPage(db, user) {
  const greeting = user ? `<p class="greeting">안녕하세요, <b>${h.escape(user.nickname)}</b>님</p>` : '';
  const received = user ? db.prepare("SELECT COUNT(*) AS n FROM friends WHERE to_id=? AND status='대기'").get(user.id).n : 0;
  const friendsLink = user
    ? `<div class="auth-links">
        <a class="link" href="/hompy/${h.escape(user.id)}">내 미니홈피 열기</a>
        <a class="link" href="/hompy/${h.escape(user.id)}?tab=friends">일촌 관리${received ? ` · 받은 신청 ${h.number(received)}` : ''}</a>
        <form method="post" action="/logout" class="inline"><button class="btn small" type="submit">로그아웃</button></form>
      </div>`
    : `<form method="post" action="/login" class="login-form">
        <div class="field"><label>아이디</label><input type="text" name="id" autocomplete="username"></div>
        <div class="field"><label>비밀번호</label><input type="password" name="password" autocomplete="current-password"></div>
        <button class="btn" type="submit">로그인</button>
        <a class="link" href="/signup">회원가입</a>
      </form>`;

  return page('짭이월드', `
  <div class="card center-card">
    ${logo()}
    ${greeting}
    ${friendsLink}
    ${user ? `<div class="popup-hint"><button class="btn" onclick="openHompy()">내 미니홈피 열기</button></div>` : ''}
  </div>
  <script>
  function openHompy(){
    const w=900,h=600,x=window.screenX+Math.max(0,(window.screen.width-w)/2),y=window.screenY+Math.max(0,(window.screen.height-h)/2);
    const win=window.open('/hompy/${user ? h.escape(user.id) : ''}','_blank','width='+w+',height='+h+',left='+x+',top='+y);
    if(!win) location.href='/hompy/${user ? h.escape(user.id) : ''}';
  }
  </script>
`);
}

let _lastId = '';

function signupPage(err) {
  return page('회원가입', `
  <div class="card">
    <h2>회원가입</h2>
    ${err ? `<p class="error">${h.escape(err)}</p>` : ''}
    <form method="post" action="/signup">
      <div class="field"><label>아이디</label><input type="text" name="id" value="${h.escape(_lastId)}" required></div>
      <div class="field"><label>비밀번호</label><input type="password" name="password" autocomplete="new-password" required></div>
      <div class="field"><label>비밀번호 확인</label><input type="password" name="confirm" autocomplete="new-password" required></div>
      <div class="field"><label>닉네임</label><input type="text" name="nickname" required></div>
      <button class="btn" type="submit">가입하기</button>
      <a class="link" href="/">돌아가기</a>
    </form>
  </div>`);
}

function hompyWindow(db, owner, user, tab, qs) {
  const isOwner = user && user.id === owner.id;
  const today = owner.today != null ? owner.today : 0;
  const total = owner.total != null ? owner.total : 0;
  const tabs = ['home', 'profile', 'diary', 'photo', 'guestbook', 'board', 'friends'];
  const tabLabels = { home: '홈', profile: '프로필', diary: '다이어리', photo: '사진첩', guestbook: '방명록', board: '게시판', friends: '일촌' };

  const wave = (() => {
    const friends = friendsOf(db, owner.id);
    const options = friends.map(f => `<option value="/hompy/${h.escape(f.id)}">${h.escape(f.nickname)}(${h.escape(f.my_name || f.nickname)})</option>`).join('');
    return `
    <div class="wave-box">
      <div class="wave-label">파도타기</div>
      <div class="wave-row">
        <select class="wave-select" onchange="if(this.value)location.href=this.value">
          <option value="">일촌 파도타기</option>
          ${options}
        </select>
        <button class="btn small wave-btn" data-owner="${h.escape(owner.id)}">랜덤</button>
      </div>
    </div>`;
  })();

  const sidebar = `
  <div class="sidebar">
    <div class="avatar">
      <svg viewBox="0 0 160 160" width="160" height="160" aria-hidden="true">
        <rect width="160" height="160" fill="#ffe3c2"/>
        <circle cx="80" cy="64" r="30" fill="#ffb07a"/>
        <path d="M30 150 Q80 90 130 150 Z" fill="#ffb07a"/>
      </svg>
    </div>
    <div class="mood">TODAY IS <span>${h.escape(owner.mood)}</span></div>
    <div class="profile-text">${h.escape(owner.profile)}</div>
    <div class="nick">${h.escape(owner.nickname)}</div>
    ${wave}
  </div>`;

  const tabMenu = `<div class="tabmenu">
    ${tabs.map(t => {
      const active = t === tab ? ' class="active"' : '';
      const href = tab === t ? `/hompy/${h.escape(owner.id)}` : `/hompy/${h.escape(owner.id)}?tab=${t}`;
      return `<a href="${href}"${active}>${tabLabels[t]}</a>`;
    }).join('\n')}
  </div>`;

  const content = contentForTab(db, owner, user, tab, qs);

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${h.escape(owner.nickname)}님의 미니홈피</title>
<link rel="stylesheet" href="/public/style.css">
</head>
<body class="bg-hompy">
<div class="hompy-frame">
  <div class="topbar">
    <span class="counts">TODAY ${h.number(today)} | TOTAL ${h.number(total)}</span>
    <span class="title">${h.escape(owner.nickname)}님의 미니홈피</span>
    <span class="owner-gate"></span>
  </div>
  <div class="body-grid">
    ${sidebar}
    <div class="content">${content}</div>
    ${tabMenu}
  </div>
</div>
<script src="/public/hompy.js"></script>
</body>
</html>`;
}

function contentForTab(db, owner, user, tab, qs) {
  switch (tab) {
    case 'home': return homeContent(db, owner, user);
    case 'profile': return profileContent(owner);
    case 'diary': return diaryContent(db, owner, user, qs);
    case 'photo': return photoContent(db, owner, user, qs);
    case 'board': return boardContent(db, owner, user, qs);
    case 'guestbook': return guestbookContent(db, owner, user, qs);
    case 'friends': return friendsContent(db, owner, user);
    default: return `<div class="coming">준비 중입니다</div>`;
  }
}

function profileContent(owner) {
  const isOwner = true;
  const moodOptions = MOODS.map(m => `<option value="${m}"${m === owner.mood ? ' selected' : ''}>${m}</option>`).join('');
  const editForm = `
    <div class="write-box">
      <form method="post" action="/profile-update" class="profile-form" id="profile-form">
        <input type="hidden" name="target" value="${h.escape(owner.id)}">
        <div class="field"><label>홈피 제목</label><input type="text" name="title" maxlength="20" value="${h.escape(owner.title)}"></div>
        <div class="field"><label>오늘의 기분</label>
          <select name="mood">${moodOptions}</select>
        </div>
        <div class="field"><label>프로필 글</label><textarea name="profile" maxlength="200" rows="4" placeholder="자신을 소개해보세요">${h.escape(owner.profile)}</textarea></div>
        <div class="form-error profile-error"></div>
        <button class="btn" type="submit">저장</button>
      </form>
    </div>`;

  return `<div class="profile-page">
    <div class="big-avatar">
      <svg viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">
        <rect width="200" height="200" fill="#ffe3c2"/>
        <circle cx="100" cy="80" r="38" fill="#ffb07a"/>
        <path d="M35 190 Q100 110 165 190 Z" fill="#ffb07a"/>
      </svg>
    </div>
    <div class="profile-right">
      <table class="profile-table">
        <tr><th>닉네임</th><td>${h.escape(owner.nickname)}</td></tr>
        <tr><th>아이디</th><td>${h.escape(owner.id)}</td></tr>
        <tr><th>가입일</th><td>${h.escape(h.koFormat(owner.joined, false))}</td></tr>
        <tr><th>오늘의 기분</th><td>${h.escape(owner.mood)}</td></tr>
        <tr><th>프로필 글</th><td>${h.escape(owner.profile)}</td></tr>
      </table>
      ${editForm}
    </div>
  </div>`;
}

function homeContent(db, owner, user) {
  const gb = db.prepare(
    'SELECT g.*, a.nickname AS author_name FROM guestbooks g JOIN users a ON g.author=a.id WHERE g.owner=? ORDER BY g.id DESC LIMIT 3'
  ).all(owner.id);
  return `<div class="home-grid">
    <div class="cell">
      <div class="cell-title">방명록</div>
      ${gb.length ? gb.map(g => `<div class="mini">${h.escape(g.author_name || g.author)} · ${h.escape(g.body.split('\n')[0])}</div>`).join('') : `<div class="empty">새 글이 없습니다</div>`}
    </div>
    <div class="cell"><div class="cell-title">다이어리</div><div class="empty">새 글이 없습니다</div></div>
    <div class="cell"><div class="cell-title">사진첩</div><div class="empty">새 글이 없습니다</div></div>
    <div class="cell"><div class="cell-title">게시판</div><div class="empty">새 글이 없습니다</div></div>
  </div>`;
}

function guestbookContent(db, owner, user, qs) {
  const pageParam = Math.max(1, parseInt(qs.page || '1', 10) || 1);
  const per = 10;
  const totalRows = db.prepare('SELECT COUNT(*) AS n FROM guestbooks WHERE owner=?').get(owner.id).n;
  const totalPages = Math.max(1, Math.ceil(totalRows / per));
  const p = Math.min(pageParam, totalPages);
  const rows = db.prepare(
    'SELECT g.*, a.nickname AS author_name FROM guestbooks g JOIN users a ON g.author=a.id WHERE g.owner=? ORDER BY g.id DESC LIMIT ? OFFSET ?'
  ).all(owner.id, per, (p - 1) * per);

  let pager = `<div class="pager">`;
  for (let i = 1; i <= totalPages; i++) {
    pager += i === p ? `<span class="cur">${i}</span>` : `<a class="pg" href="?tab=guestbook&page=${i}">${i}</a>`;
  }
  pager += `</div>`;

  return `<div class="guestbook">
    <form method="post" action="/guestbook" class="gb-form">
      <input type="hidden" name="owner" value="${h.escape(owner.id)}">
      <textarea name="body" maxlength="500" placeholder="방명록을 남겨보세요" oninput="countChars(this, this.form.count)"></textarea>
      <div class="gb-row">
        <span class="counter"><span class="cnt">0/500</span></span>
        <button class="btn" type="submit">확인</button>
      </div>
      <div class="form-error gb-error"></div>
    </form>
    <div class="gb-list">
      ${rows.map((g, i) => {
        const num = (p - 1) * per + i + 1;
        const canDelete = user && (user.id === g.author || user.id === owner.id);
        return `<div class="gb-item">
          <span class="gb-num">#${num}</span>
          <span class="gb-author"><a href="/hompy/${h.escape(g.author_name || g.author)}">${h.escape(g.author_name || g.author)}</a></span>
          <span class="gb-time">${h.escape(h.koFormat(g.created, true))}</span>
          <pre class="gb-body">${h.escape(g.body)}</pre>
          ${canDelete ? `<button class="btn small del" data-id="${g.id}">삭제</button>` : ''}
        </div>`;
      }).join('')}
      ${rows.length === 0 ? '<div class="empty">아직 방명록이 없습니다</div>' : ''}
    </div>
    ${pager}
  </div>`;
}

// ---- v2 content: diary -----------------------------------------------------

// Returns diaries the given `user` may see on `owner`'s page.
// owner sees all; owner's friends see 전체+일촌; others see 전체 only.
// Hidden rows are dropped entirely (list/detail/home).
function diaryVisible(db, owner, user) {
  const rows = db.prepare(
    'SELECT * FROM diaries WHERE owner=? ORDER BY id DESC LIMIT 20'
  ).all(owner.id);
  if (!user) return rows.filter(d => d.visibility === '전체');
  if (user.id === owner.id) return rows;
  const mutual = isFriend(db, user.id, owner.id);
  return rows.filter(d => d.visibility === '전체' || (mutual && d.visibility === '일촌'));
}

function diaryContent(db, owner, user, qs) {
  const rows = diaryVisible(db, owner, user);
  const canWrite = !!user && user.id === owner.id;

  let form = '';
  if (canWrite) {
    form = `<div class="write-box">
      <form method="post" action="/diary" class="diary-form">
        <input type="hidden" name="owner" value="${h.escape(owner.id)}">
        <div class="field"><label>날짜</label><input type="date" name="date" id="diary-date"></div>
        <div class="field"><label>제목</label><input type="text" name="title" maxlength="50" placeholder="제목"></div>
        <div class="field"><label>본문</label><textarea name="body" maxlength="5000" rows="4" placeholder="오늘의 일을 적어볼까요" oninput="countChars(this, this.form.count)"></textarea>
          <div class="counter"><span class="cnt">0/5000</span></div>
        </div>
        <div class="field"><label>공개 범위</label>
          <select name="visibility">
            <option value="전체">전체</option>
            <option value="일촌">일촌만</option>
            <option value="비공개">비공개</option>
          </select>
        </div>
        <div class="form-error diary-error"></div>
        <button class="btn" type="submit">확인</button>
      </form>
    </div>`;
  }

  const items = rows.map(d => {
    const canDel = user && user.id === owner.id;
    const visBadge = d.visibility === '전체' ? '' : `<span class="diary-vis">${h.escape(d.visibility)}</span>`;
    return `<div class="diary-item">
      <div class="diary-head">
        <a class="diary-title" href="/hompy/${h.escape(owner.id)}?tab=diary&open=${d.id}">${h.escape(d.title)}</a>
        ${visBadge}
        <span class="diary-date">${h.escape(d.ddate)}</span>
        ${canDel ? `<button class="btn small del" data-diary="${d.id}">삭제</button>` : ''}
      </div>
      <div class="diary-body" id="diary-${d.id}"${d.id == qs.open ? '' : ' style="display:none"'}>${h.escape(d.body)}</div>
    </div>`;
  }).join('');

  return `<div class="diary-page">
    ${form}
    <div class="diary-list">
      ${rows.length ? items : '<div class="empty">아직 다이어리가 없습니다</div>'}
    </div>
  </div>`;
}

// ---- v2 content: photo album ----------------------------------------------

function photoContent(db, owner, user, qs) {
  const detailId = parseInt(qs.detail || '0', 10);
  const isOwner = !!user && user.id === owner.id;

  if (detailId > 0) {
    const p = db.prepare('SELECT * FROM photos WHERE id=? AND owner=?').get(detailId, owner.id);
    if (!p) return `<div class="coming">사진을 찾을 수 없습니다</div>`;
    const comments = db.prepare(
      'SELECT c.*, a.nickname AS author_name FROM comments c JOIN users a ON c.author=a.id WHERE c.photo=? ORDER BY c.id ASC'
    ).all(p.id);
    const canDelPhoto = isOwner;
    return photoDetail(db, owner, user, p, comments, canDelPhoto);
  }

  const rows = db.prepare('SELECT * FROM photos WHERE owner=? ORDER BY id DESC LIMIT 30').all(owner.id);
  const countSql = db.prepare('SELECT COALESCE(SUM(cnt),0) AS c FROM (SELECT photo, COUNT(*) cnt FROM comments GROUP BY photo)');
  const counts = {};
  for (const row of rows) {
    counts[row.id] = db.prepare('SELECT COUNT(*) AS c FROM comments WHERE photo=?').get(row.id).c;
  }

  const grid = rows.map(p => {
    const cnt = counts[p.id] || 0;
    return `<div class="photo-tile">
      <a href="/hompy/${h.escape(owner.id)}?tab=photo&detail=${p.id}">
        <div class="photo-thumb" data-mime="${h.escape(p.mime)}"></div>
      </a>
      <div class="photo-meta">
        <span class="photo-title">${h.escape(p.title)}</span>
        <span class="photo-count">[${cnt}]</span>
        <span class="photo-date">${h.escape(h.koFormat(p.posted, false))}</span>
      </div>
      ${isOwner ? `<button class="btn small del photo-del" data-photo="${p.id}">삭제</button>` : ''}
    </div>`;
  }).join('');

  return `<div class="photo-page">
    ${isOwner ? `<div class="write-box"><form method="post" action="/photo/upload" enctype="multipart/form-data" class="photo-form">
      <input type="hidden" name="owner" value="${h.escape(owner.id)}">
      <div class="field"><label>제목</label><input type="text" name="title" maxlength="30" placeholder="사진 제목" required></div>
      <div class="field"><label>파일 (PNG/JPEG, 200KB 이하)</label><input type="file" name="file" accept="image/png,image/jpeg" required></div>
      <div class="form-error photo-error"></div>
      <button class="btn" type="submit">올리기</button>
    </form></div>` : ''}
    <div class="photo-grid">
      ${rows.length ? grid : '<div class="empty">아직 사진이 없습니다</div>'}
    </div>
  </div>`;
}

function photoDetail(db, owner, user, p, comments, canDelPhoto) {
  const isOwner = !!user && user.id === owner.id;
  const imgSvg = photoPlaceholderSvg(p.mime);
  const canComment = !!user;
  const delRows = comments.map(c => {
    const canDel = user && (user.id === c.author || user.id === owner.id);
    return `<div class="comment-item">
      <span class="comment-author"><a href="/hompy/${h.escape(c.author_name || c.author)}">${h.escape(c.author_name || c.author)}</a></span>
      <span class="comment-time">${h.escape(h.koFormat(c.created, true))}</span>
      <pre class="comment-body">${h.escape(c.body)}</pre>
      ${canDel ? `<button class="btn small del comment-del" data-comment="${c.id}" data-photo="${p.id}">삭제</button>` : ''}
    </div>`;
  }).join('');

  return `<div class="photo-detail">
    <div class="photo-big">
      <img src="/albums/${h.escape(p.id)}" alt="${h.escape(p.title)}" class="photo-big-svg">
    </div>
    <div class="photo-detail-meta">
      <span class="photo-title">${h.escape(p.title)}</span>
      <span class="photo-date">올린 날 ${h.escape(h.koFormat(p.posted, false))}</span>
      ${canDelPhoto ? `<button class="btn small del photo-del" data-photo="${p.id}">삭제</button>` : ''}
    </div>
    <div class="comments">
      <div class="comments-title">댓글 ${comments.length}개</div>
      ${delRows || '<div class="empty">아직 댓글이 없습니다</div>'}
    </div>
    ${canComment ? `<div class="comment-form">
      <input type="hidden" name="photo" value="${h.escape(p.id)}">
      <input type="hidden" name="owner" value="${h.escape(owner.id)}">
      <div class="comment-input-row">
        <input type="text" name="body" maxlength="100" class="comment-text" placeholder="댓글을 남겨보세요" oninput="countChars(this, this.form.count)">
        <span class="counter"><span class="cnt">0/100</span></span>
        <button class="btn" type="submit">확인</button>
      </div>
      <div class="form-error comment-error"></div>
    </div>` : ''}
  </div>`;
}

function photoPlaceholderSvg(mime) {
  const c1 = mime && mime.includes('jpeg') ? '#ffd36b' : '#a0d8f0';
  const c2 = mime && mime.includes('jpeg') ? '#f0a020' : '#5aa0d0';
  return `<svg viewBox="0 0 300 220" width="100%" class="photo-big-svg" aria-hidden="true">
    <rect width="300" height="220" fill="${c1}" rx="6"/>
    <circle cx="90" cy="70" r="24" fill="#fff" opacity="0.7"/>
    <path d="M0 220 L90 120 L150 170 L210 100 L300 220 Z" fill="${c2}" opacity="0.85"/>
    <circle cx="210" cy="60" r="16" fill="#fff" opacity="0.8"/>
  </svg>`;
}

// ---- v2 content: board -----------------------------------------------------

function boardContent(db, owner, user, qs) {
  const detailId = parseInt(qs.detail || '0', 10);
  const isOwner = !!user && user.id === owner.id;

  if (detailId > 0) {
    const b = db.prepare('SELECT * FROM board WHERE id=? AND owner=?').get(detailId, owner.id);
    if (!b) return `<div class="coming">글을 찾을 수 없습니다</div>`;
    return `<div class="board-detail">
      <div class="board-detail-title">${h.escape(b.title)}</div>
      <div class="board-detail-date">${h.escape(h.koFormat(b.created, true))}</div>
      <pre class="board-detail-body">${h.escape(b.body)}</pre>
      ${isOwner ? `<button class="btn small del board-del" data-board="${b.id}">삭제</button>` : ''}
    </div>`;
  }

  const rows = db.prepare('SELECT * FROM board WHERE owner=? ORDER BY id DESC LIMIT 20').all(owner.id);
  let form = '';
  if (isOwner) {
    form = `<div class="write-box"><form method="post" action="/board" class="board-form">
      <input type="hidden" name="owner" value="${h.escape(owner.id)}">
      <div class="field"><label>제목</label><input type="text" name="title" maxlength="50" placeholder="제목을 입력해주세요"></div>
      <div class="field"><label>본문</label><textarea name="body" maxlength="3000" rows="5" placeholder="게시판 글을 써보세요" oninput="countChars(this, this.form.count)"></textarea>
        <div class="counter"><span class="cnt">0/3000</span></div>
      </div>
      <div class="form-error board-error"></div>
      <button class="btn" type="submit">확인</button>
    </form></div>`;
  }

  const list = rows.map(b => {
    const canDel = isOwner;
    return `<div class="board-item">
      <a class="board-title" href="/hompy/${h.escape(owner.id)}?tab=board&detail=${b.id}">${h.escape(b.title)}</a>
      <span class="board-date">${h.escape(h.koFormat(b.created, false))}</span>
      ${canDel ? `<button class="btn small del board-del" data-board="${b.id}">삭제</button>` : ''}
    </div>`;
  }).join('');

  return `<div class="board-page">
    ${form}
    <div class="board-list">
      ${rows.length ? list : '<div class="empty">아직 글이 없습니다</div>'}
    </div>
  </div>`;
}

// ---- v3 content: friends (일촌) --------------------------------------------

function friendsContent(db, owner, user) {
  const isOwner = !!user && user.id === owner.id;

  // incoming applications
  const pending = db.prepare(
    'SELECT * FROM friends WHERE to_id=? AND status=\'대기\' ORDER BY id ASC'
  ).all(owner.id);

  // accepted friends
  const accepted = db.prepare(
    `SELECT u.id, u.nickname,
            (SELECT from_name FROM friends f WHERE f.from_id=? AND f.to_id=u.id) AS my_name
     FROM users u
     WHERE EXISTS (SELECT 1 FROM friends f WHERE f.from_id=? AND f.to_id=u.id AND status='수락')
        OR EXISTS (SELECT 1 FROM friends f WHERE f.from_id=u.id AND f.to_id=? AND status='수락')
     ORDER BY u.nickname ASC`
  ).all(owner.id, owner.id, owner.id);

  const pendingRows = pending.length ? pending.map(r => {
    return `<div class="friend-pending">
      <span class="friend-sender"><a href="/hompy/${h.escape(r.from_id)}">${h.escape(r.to_name)}</a></span>
      <span class="friend-msg">${h.escape(r.message)}</span>
      <span class="friend-names">내가 <b>${h.escape(r.from_name)}</b> · <b>${h.escape(r.from_id)}</b>님</span>
      <div class="friend-actions">
        <button class="btn small accept" data-id="${r.id}">수락</button>
        <button class="btn small ghost reject" data-id="${r.id}">거절</button>
      </div>
    </div>`;
  }).join('') : '<div class="empty">받은 신청이 없습니다';

  const acceptedRows = accepted.length ? accepted.map(f => {
    const name = f.my_name || f.nickname;
    return `<div class="friend-accepted">
      <span class="friend-sender"><a href="/hompy/${h.escape(f.id)}">${h.escape(f.nickname)}</a></span>
      <span class="friend-myname">(${h.escape(name)})</span>
      <span class="friend-date">${h.escape(h.koFormat(f.created, false))}</span>
    </div>`;
  }).join('') : '<div class="empty">일촌이 없습니다';

  return `<div class="friends-page">
    <div class="friends-section">
      <div class="friends-title">받은 신청</div>
      ${pendingRows}
    </div>
    <div class="friends-section">
      <div class="friends-title">일촌 목록</div>
      ${acceptedRows}
    </div>
    ${isOwner ? `<div class="write-box">
      <form method="post" action="/friends-apply" class="friends-form" id="friends-apply-form" style="display:none">
        <input type="hidden" name="target" value="${h.escape(owner.id)}">
        <div class="field"><label>메시지 (0~100자)</label><textarea name="message" maxlength="100" rows="2" placeholder="일촌 신청 메시지를 입력하세요"></textarea></div>
        <div class="field"><label>내가 상대를 부를 이름 (1~10자)</label><input type="text" name="myName" maxlength="10" placeholder="단짝"></div>
        <div class="field"><label>상대가 나를 부를 이름 (1~10자)</label><input type="text" name="theirName" maxlength="10" placeholder="듬직이"></div>
        <div class="form-error friends-error"></div>
        <button class="btn" type="submit">신청</button>
      </form>
    </div>` : ''}
  </div>`;
}

// ---- v2 content: home tab --------------------------------------------------

function homeContent(db, owner, user) {
  const gb = db.prepare(
    'SELECT g.*, a.nickname AS author_name FROM guestbooks g JOIN users a ON g.author=a.id WHERE g.owner=? ORDER BY g.id DESC LIMIT 3'
  ).all(owner.id);
  const di = diaryVisible(db, owner, user).slice(0, 3);
  const ph = db.prepare('SELECT * FROM photos WHERE owner=? ORDER BY id DESC LIMIT 3').all(owner.id);
  const bd = db.prepare('SELECT * FROM board WHERE owner=? ORDER BY id DESC LIMIT 3').all(owner.id);

  const gbCells = gb.length ? gb.map(g => `<a class="mini" href="/hompy/${h.escape(owner.id)}?tab=guestbook">${h.escape(g.author_name || g.author)} · ${h.escape(g.body.split('\n')[0])}</a>`).join('') : `<div class="empty">새 글이 없습니다</div>`;
  const diCells = di.length ? di.map(d => `<a class="mini" href="/hompy/${h.escape(owner.id)}?tab=diary&open=${d.id}">${h.escape(owner.nickname)} · ${h.escape(d.ddate)} · ${h.escape(d.title.split('\n')[0])}</a>`).join('') : `<div class="empty">새 글이 없습니다</div>`;
  const phCells = ph.length ? ph.map(p => `<a class="mini" href="/hompy/${h.escape(owner.id)}?tab=photo&detail=${p.id}">${h.escape(owner.nickname)} · ${h.escape(h.koFormat(p.posted, false))} · ${h.escape(p.title.split('\n')[0])}</a>`).join('') : `<div class="empty">새 글이 없습니다</div>`;
  const bdCells = bd.length ? bd.map(b => `<a class="mini" href="/hompy/${h.escape(owner.id)}?tab=board&detail=${b.id}">${h.escape(owner.nickname)} · ${h.escape(h.koFormat(b.created, false))} · ${h.escape(b.title.split('\n')[0])}</a>`).join('') : `<div class="empty">새 글이 없습니다</div>`;

  return `<div class="home-grid">
    <div class="cell"><div class="cell-title">방명록</div>${gbCells}</div>
    <div class="cell"><div class="cell-title">다이어리</div>${diCells}</div>
    <div class="cell"><div class="cell-title">사진첩</div>${phCells}</div>
    <div class="cell"><div class="cell-title">게시판</div>${bdCells}</div>
  </div>`;
}

// ---- request handling ------------------------------------------------------

async function handle(req, res, url, qs) {
  const path = url.pathname;

  // CSRF: reject state-changing requests with a foreign Origin
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = req.headers.host || '';
    if (origin) {
      let sameHost = false;
      try { sameHost = new URL(origin).host.split(':')[0] === host.split(':')[0]; } catch { /* ignore */ }
      if (!sameHost) return sendJson(res, 403, { error: 'CSRF 검증에 실패했습니다' });
    }
  }

  if (url.pathname === '/healthz') {
    try { db.prepare('SELECT COUNT(*) AS n FROM users').get(); return sendJson(res, 200, { ok: true }); }
    catch { return sendJson(res, 500, { ok: false }); }
  }

  if (path === '/' ) {
    const user = currentUser(req);
    return send(res, 200, mainPage(db, user));
  }

  if (path === '/signup') {
    const user = currentUser(req);
    if (user) return redirect(res, '/');
    return send(res, 200, signupPage(null));
  }

  if (path === '/login') {
    return handleLoginPost(req, res);
  }

  if (path === '/logout') {
    const token = sessions.getToken(req.headers.cookie);
    sessions.destroySession(db, token);
    res.setHeader('Set-Cookie', `${sessions.COOKIE}=; Path=/; Max-Age=0`);
    return redirect(res, '/');
  }

  if (path === '/signup-post') {
    return handleSignupPost(req, res);
  }

  if (path.match(/^\/hompy\/[a-z0-9_]+\/random$/)) {
    return handleRandomWave(req, res, url);
  }
  if (path.startsWith('/hompy/')) {
    return handleHompy(req, res, url, qs);
  }

  if (path === '/guestbook-post') {
    return handleGuestbookPost(req, res);
  }

  if (path.startsWith('/guestbook/')) {
    return handleGuestbookDelete(req, res, url);
  }

  if (path === '/diary-post') {
    return handleDiaryPost(req, res);
  }
  if (path.startsWith('/diary/')) {
    return handleDiaryDelete(req, res, url);
  }

  if (path === '/board-post') {
    return handleBoardPost(req, res);
  }
  if (path.startsWith('/board/')) {
    return handleBoardDelete(req, res, url);
  }

  if (path === '/photo-upload') {
    return handlePhotoUpload(req, res);
  }
  if (path.startsWith('/photo/')) {
    return handlePhotoDelete(req, res, url);
  }

  if (path === '/comment-post') {
    return handleCommentPost(req, res);
  }

  // ---- v3 profile edit ----
  if (path === '/profile-update') {
    return handleProfileUpdate(req, res);
  }
  if (path.startsWith('/comment/')) {
    return handleCommentDelete(req, res, url);
  }

  // ---- v3 friends (일촌) ----
  if (path === '/friends-apply') {
    return handleFriendsApply(req, res);
  }
  if (path === '/friends-list') {
    return handleFriendsList(req, res, qs);
  }
  if (path === '/friends-received') {
    return handleFriendsReceived(req, res);
  }
  if (path.startsWith('/friends/')) {
    return handleFriendsAction(req, res, url);
  }

  // serve an uploaded photo image
  if (path.startsWith('/albums/')) {
    return handlePhotoImage(req, res, url);
  }

  // static files
  let rel = decodeURIComponent(path).slice(1);
  if (rel === '') rel = 'index.html';
  const filePath = path.join(STATIC_DIR, rel);
  if (!filePath.startsWith(STATIC_DIR)) return sendJson(res, 403, { error: 'forbidden' });
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, 'not found');
    const ext = path.extname(filePath).toLowerCase();
    const ct = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' }[ext] || 'application/octet-stream';
    send(res, 200, data, ct);
  });
}

function currentUser(req) {
  const token = sessions.getToken(req.headers.cookie);
  const uid = sessions.loadUserId(db, token);
  return uid ? lookupUserById(db, uid) : null;
}

// (POST handlers are async to read the body.)
async function handleSignupPost(req, res) {
  const form = parseForm(await readBody(req), req.headers['content-type']);
  const err = validateSignup(form);
  if (err) { _lastId = String(form.id || ''); return send(res, 400, signupPage(err)); }

  const id = form.id.trim().toLowerCase();
  if (lookupUserById(db, id)) { _lastId = id; return send(res, 400, signupPage('이미 사용 중인 아이디입니다')); }

  const { password, salt } = crypto.hashPassword(form.password);
  const nickname = form.nickname.trim();
  const now = Date.now();
  db.prepare('INSERT INTO users (id, nickname, password, salt, title, mood, mood_text, profile, joined) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, nickname, password, salt, `${nickname}님의 미니홈피`, '평온', '', '안녕하세요!', now);

  const token = sessions.setSessionToken(db, id);
  res.setHeader('Set-Cookie', cookieHeader(token));
  return send(res, 302, {}, 'text/plain');
}

async function handleLoginPost(req, res) {
  const form = parseForm(await readBody(req), req.headers['content-type']);
  const id = String(form.id || '').trim().toLowerCase();
  const password = String(form.password || '');

  // login lockout: 5 consecutive failures over 5 minutes -> 429
  const lock = db.prepare('SELECT * FROM login_attempts WHERE id=?').get(id);
  const nowMs = Date.now();
  const FIVE_MIN = 5 * 60 * 1000;
  if (lock && lock.failed >= 5 && (nowMs - lock.locked_at) < FIVE_MIN) {
    return sendJson(res, 429, { error: '로그인 시도 횟수를 초과했습니다. 잠시 후 다시 시도해주세요' });
  }

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  // Always run scrypt so timing does not reveal whether the user exists.
  if (row) {
    crypto.verifyPassword(password, row.salt, row.password);
  } else {
    crypto.verifyPassword(password, '00'.repeat(16), '00'.repeat(32));
  }

  const ok = row && crypto.verifyPassword(password, row.salt, row.password);
  if (!ok) {
    db.prepare('INSERT INTO login_attempts (id, failed, locked_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET failed = failed + 1, locked_at = excluded.locked_at')
      .run(id, (lock ? lock.failed : 0) + 1, nowMs);
    return sendJson(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
  }

  // success: reset attempts and issue a new session
  db.prepare('DELETE FROM login_attempts WHERE id=?').run(id);
  const token = sessions.setSessionToken(db, row.id);
  res.setHeader('Set-Cookie', cookieHeader(token));
  return sendJson(res, 200, { ok: true });
}

async function handleGuestbookPost(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const owner = String(form.owner || '').trim();
  const body = String(form.body || '');

  if (!/^[a-z0-9_]{4,16}$/.test(owner)) return sendJson(res, 400, { error: '잘못된 홈피입니다' });
  if (body.trim().length === 0) return sendJson(res, 400, { error: '방명록 내용을 입력해주세요' });
  if (body.length > 500) return sendJson(res, 400, { error: '방명록은 500자까지 입력할 수 있습니다' });
  if (!lookupUserById(db, owner)) return sendJson(res, 400, { error: '존재하지 않는 홈피입니다' });

  db.prepare('INSERT INTO guestbooks (owner, author, body, created) VALUES (?,?,?,?)').run(owner, user.id, body, Date.now());
  return sendJson(res, 200, { ok: true });
}

async function handleGuestbookDelete(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const idStr = url.pathname.slice('/guestbook/'.length);
  if (!/^\d+$/.test(idStr)) return sendJson(res, 400, { error: '잘못된 요청' });
  const gbId = parseInt(idStr, 10);

  const row = db.prepare('SELECT * FROM guestbooks WHERE id = ?').get(gbId);
  if (!row) return sendJson(res, 404, { error: '방명록을 찾을 수 없습니다' });
  if (row.author !== user.id && row.owner !== user.id) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });

  db.prepare('DELETE FROM guestbooks WHERE id = ?').run(gbId);
  return sendJson(res, 200, { ok: true });
}

// ---- v2 POST handlers ------------------------------------------------------

// Owner-only write/delete helpers.
function requireOwner(db, req) {
  const user = currentUser(req);
  if (!user) return { err: '로그인이 필요합니다' };
  return null;
}

async function handleDiaryPost(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const owner = String(form.owner || '').trim();
  const title = String(form.title || '').trim();
  const body = String(form.body || '');
  const visibility = ['전체', '일촌', '비공개'].includes(form.visibility) ? form.visibility : '전체';
  const date = String(form.date || '').trim() || h.koFormat(Date.now(), false);

  if (!/^[a-z0-9_]{4,16}$/.test(owner)) return sendJson(res, 400, { error: '잘못된 홈피입니다' });
  if (user.id !== owner) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });
  if (!lookupUserById(db, owner)) return sendJson(res, 400, { error: '존재하지 않는 홈피입니다' });
  if (title.length < 1 || title.length > 50) return sendJson(res, 400, { error: '제목은 1~50자까지 입력할 수 있습니다' });
  if (body.trim().length === 0 || body.length > 5000) return sendJson(res, 400, { error: '본문은 1~5000자까지 입력할 수 있습니다' });
  if (!/^\d{4}[-.]\d{2}[-.]\d{2}$/.test(date)) return sendJson(res, 400, { error: '날짜 형식이 올바르지 않습니다' });

  db.prepare('INSERT INTO diaries (owner, ddate, title, body, visibility, created) VALUES (?,?,?,?,?,?)')
    .run(owner, date, title, body, visibility, Date.now());
  return sendJson(res, 200, { ok: true });
}

async function handleDiaryDelete(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const idStr = url.pathname.slice('/diary/'.length);
  if (!/^\d+$/.test(idStr)) return sendJson(res, 400, { error: '잘못된 요청' });
  const dId = parseInt(idStr, 10);

  const row = db.prepare('SELECT * FROM diaries WHERE id=?').get(dId);
  if (!row) return sendJson(res, 404, { error: '다이어리를 찾을 수 없습니다' });
  if (row.owner !== user.id) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });

  db.prepare('DELETE FROM diaries WHERE id=?').run(dId);
  return sendJson(res, 200, { ok: true });
}

async function handleBoardPost(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const owner = String(form.owner || '').trim();
  const title = String(form.title || '').trim();
  const body = String(form.body || '');

  if (!/^[a-z0-9_]{4,16}$/.test(owner)) return sendJson(res, 400, { error: '잘못된 홈피입니다' });
  if (user.id !== owner) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });
  if (!lookupUserById(db, owner)) return sendJson(res, 400, { error: '존재하지 않는 홈피입니다' });
  if (title.length < 1 || title.length > 50) return sendJson(res, 400, { error: '제목은 1~50자까지 입력할 수 있습니다' });
  if (body.trim().length === 0 || body.length > 3000) return sendJson(res, 400, { error: '본문은 1~3000자까지 입력할 수 있습니다' });

  db.prepare('INSERT INTO board (owner, title, body, created) VALUES (?,?,?,?)')
    .run(owner, title, body, Date.now());
  return sendJson(res, 200, { ok: true });
}

async function handleBoardDelete(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const idStr = url.pathname.slice('/board/'.length);
  if (!/^\d+$/.test(idStr)) return sendJson(res, 400, { error: '잘못된 요청' });
  const bId = parseInt(idStr, 10);

  const row = db.prepare('SELECT * FROM board WHERE id=?').get(bId);
  if (!row) return sendJson(res, 404, { error: '게시판을 찾을 수 없습니다' });
  if (row.owner !== user.id) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });

  db.prepare('DELETE FROM board WHERE id=?').run(bId);
  return sendJson(res, 200, { ok: true });
}

// ---- photo upload (server-validated PNG/JPEG only) -------------------------

function validateImage(buf) {
  // Returns { mime, ok:false, error } or { mime:'image/png'|'image/jpeg', ok:true }.
  if (buf.length < 8) return { mime: null, ok: false, error: '파일이 너무 작습니다' };
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  let isPng = true;
  for (let i = 0; i < png.length; i++) if (buf[i] !== png[i]) { isPng = false; break; }
  if (isPng) {
    if (buf.length > 204800) return { mime: null, ok: false, error: '파일 크기는 200KB(204,800바이트)를 넘을 수 없습니다' };
    return { mime: 'image/png', ok: true };
  }
  // JPEG signature: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    if (buf.length > 204800) return { mime: null, ok: false, error: '파일 크기는 200KB(204,800바이트)를 넘을 수 없습니다' };
    return { mime: 'image/jpeg', ok: true };
  }
  return { mime: null, ok: false, error: 'PNG 또는 JPEG 파일만 업로드할 수 있습니다' };
}

async function handlePhotoUpload(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const owner = String(form.owner || '').trim();
  const title = String(form.title || '').trim();
  const raw = form.file;

  if (!/^[a-z0-9_]{4,16}$/.test(owner)) return sendJson(res, 400, { error: '잘못된 홈피입니다' });
  if (user.id !== owner) return sendJson(res, 400, { error: '업로드 권한이 없습니다' });
  if (!lookupUserById(db, owner)) return sendJson(res, 400, { error: '존재하지 않는 홈피입니다' });
  if (title.length < 1 || title.length > 30) return sendJson(res, 400, { error: '사진 제목은 1~30자까지 입력할 수 있습니다' });
  if (!raw) return sendJson(res, 400, { error: '파일을 선택해주세요' });

  let buf;
  if (raw && Buffer.isBuffer(raw.data)) {
    // multipart/form-data: file bytes under the `data` field.
    buf = raw.data;
  } else if (Buffer.isBuffer(raw)) {
    buf = raw;
  } else if (typeof raw === 'string') {
    // browser sends data URL (base64) via form-urlencoded.
    const m = raw.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return sendJson(res, 400, { error: 'PNG 또는 JPEG 파일만 업로드할 수 있습니다' });
    try { buf = Buffer.from(m[2], 'base64'); } catch { return sendJson(res, 400, { error: '파일을 읽을 수 없습니다' }); }
  } else {
    return sendJson(res, 400, { error: '파일을 선택해주세요' });
  }

  const v = validateImage(buf);
  if (!v.ok) return sendJson(res, 400, { error: v.error });

  // Server-generated safe filename; never trust the user-supplied name.
  const ext = v.mime === 'image/png' ? 'png' : 'jpeg';
  const stored = `photo_${user.id}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${ext}`;

  fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });
  const filePath = path.join(DATA_DIR, 'uploads', stored);
  fs.writeFileSync(filePath, buf);

  db.prepare('INSERT INTO photos (owner, title, stored, mime, bytes, posted) VALUES (?,?,?,?,?,?)')
    .run(owner, title, stored, v.mime, buf.length, Date.now());
  return sendJson(res, 200, { ok: true, id: db.prepare('SELECT MAX(id) AS id FROM photos').get().id });
}

async function handlePhotoDelete(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const idStr = url.pathname.slice('/photo/'.length);
  if (!/^\d+$/.test(idStr)) return sendJson(res, 400, { error: '잘못된 요청' });
  const pId = parseInt(idStr, 10);

  const row = db.prepare('SELECT * FROM photos WHERE id=?').get(pId);
  if (!row) return sendJson(res, 404, { error: '사진을 찾을 수 없습니다' });
  if (row.owner !== user.id) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });

  db.prepare('DELETE FROM photos WHERE id=?').run(pId); // CASCADE removes comments
  const filePath = path.join(DATA_DIR, 'uploads', row.stored);
  try { fs.unlinkSync(filePath); } catch { /* file may already be gone */ }
  return sendJson(res, 200, { ok: true });
}

async function handlePhotoImage(req, res, url) {
  const idStr = url.pathname.slice('/albums/'.length).split('/')[0];
  if (!/^\d+$/.test(idStr)) return sendJson(res, 400, { error: '잘못된 요청' });
  const pId = parseInt(idStr, 10);
  const row = db.prepare('SELECT * FROM photos WHERE id=?').get(pId);
  if (!row) return send(res, 404, 'not found');
  const filePath = path.join(DATA_DIR, 'uploads', row.stored);
  fs.readFile(filePath, (err, data) => {
    if (err) return sendJson(res, 404, { error: '파일을 찾을 수 없습니다' });
    send(res, 200, data, row.mime === 'image/jpeg' ? 'image/jpeg' : 'image/png');
  });
}

// ---- photo comments --------------------------------------------------------

async function handleCommentPost(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const photoId = parseInt(form.photo || '0', 10);
  const body = String(form.body || '');

  if (!Number.isInteger(photoId) || photoId <= 0) return sendJson(res, 400, { error: '잘못된 요청' });
  const photo = db.prepare('SELECT * FROM photos WHERE id=?').get(photoId);
  if (!photo) return sendJson(res, 404, { error: '사진을 찾을 수 없습니다' });
  if (body.trim().length === 0 || body.length > 100) return sendJson(res, 400, { error: '댓글은 1~100자까지 입력할 수 있습니다' });

  db.prepare('INSERT INTO comments (photo, author, body, created) VALUES (?,?,?,?)')
    .run(photoId, user.id, body, Date.now());
  return sendJson(res, 200, { ok: true });
}

async function handleCommentDelete(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const idStr = url.pathname.slice('/comment/'.length);
  if (!/^\d+$/.test(idStr)) return sendJson(res, 400, { error: '잘못된 요청' });
  const cId = parseInt(idStr, 10);

  const row = db.prepare('SELECT c.*, p.owner AS owner FROM comments c JOIN photos p ON c.photo=p.id WHERE c.id=?').get(cId);
  if (!row) return sendJson(res, 404, { error: '댓글을 찾을 수 없습니다' });
  if (row.author !== user.id && row.owner !== user.id) return sendJson(res, 403, { error: '삭제 권한이 없습니다' });

  db.prepare('DELETE FROM comments WHERE id=?').run(cId);
  return sendJson(res, 200, { ok: true });
}

// ---- v3 friends (일촌) -----------------------------------------------------

function friendStatusRow(db, a, b) {
  // any relationship rows between a and b (either direction)
  return db.prepare(
    'SELECT * FROM friends WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)'
  ).all(a, b, b, a);
}

async function handleFriendsApply(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const target = String(form.target || '').trim().toLowerCase();
  const message = String(form.message || '');
  const myName = String(form.myName || '').trim();
  const theirName = String(form.theirName || '').trim();

  if (!/^[a-z0-9_]{4,16}$/.test(target)) return sendJson(res, 400, { error: '잘못된 요청' });
  if (target === user.id) return sendJson(res, 400, { error: '자기 자신에게는 신청할 수 없습니다' });
  if (!lookupUserById(db, target)) return sendJson(res, 400, { error: '존재하지 않는 사용자입니다' });
  if (message.length > 100) return sendJson(res, 400, { error: '메시지는 100자까지 입력할 수 있습니다' });
  if (myName.length < 1 || myName.length > 10) return sendJson(res, 400, { error: '내가 상대를 부를 이름은 1~10자까지 입력할 수 있습니다' });
  if (theirName.length < 1 || theirName.length > 10) return sendJson(res, 400, { error: '상대가 나를 부를 이름은 1~10자까지 입력할 수 있습니다' });
  if (isFriend(db, user.id, target)) return sendJson(res, 400, { error: '이미 일촌 관계입니다' });

  const existing = friendStatusRow(db, user.id, target);
  if (existing.length) {
    // any pending in either direction blocks a new application
    const blocking = existing.find(r => r.status === '대기');
    if (blocking) return sendJson(res, 400, { error: '이미 신청이 오간 관계입니다' });
    return sendJson(res, 400, { error: '이미 일촌 관계입니다' });
  }

  // dedupe concurrent applications with a transaction
  try {
    db.prepare('BEGIN IMMEDIATE').run();
    const dup = db.prepare(
      "SELECT 1 FROM friends WHERE from_id=? AND to_id=? AND status='대기'"
    ).get(user.id, target);
    if (!dup) {
      db.prepare(
        'INSERT INTO friends (from_id, to_id, from_name, to_name, message, status, created, updated) VALUES (?,?,?,?,?,?,?,?)'
      ).run(user.id, target, myName, theirName, message, '대기', Date.now(), Date.now());
    }
    db.prepare('COMMIT').run();
  } catch (e) {
    try { db.prepare('ROLLBACK').run(); } catch { /* ignore */ }
    if (e && String(e.message).includes('UNIQUE')) {
      return sendJson(res, 400, { error: '이미 신청이 오간 관계입니다' });
    }
    return sendJson(res, 500, { error: '서버 오류' });
  }

  return sendJson(res, 200, { ok: true });
}

async function handleFriendsList(req, res, qs) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  // /friends-list (no target) = current user's own friends;
  // /friends-list?target=X = view user X's friends (X must be the logged-in user)
  const target = String(qs.target || user.id).trim().toLowerCase();
  if (!/^[a-z0-9_]{4,16}$/.test(target)) return sendJson(res, 400, { error: '잘못된 요청' });
  if (!lookupUserById(db, target)) return sendJson(res, 400, { error: '존재하지 않는 사용자입니다' });
  if (target !== user.id) return sendJson(res, 403, { error: '본인의 일촌 목록만 볼 수 있습니다' });

  const rows = db.prepare(
    `SELECT f.*, u.id AS their_id, u.nickname AS their_nickname, f.from_name AS my_name, f.to_name AS their_name
      FROM friends f
      JOIN users u ON u.id = f.from_id
      WHERE f.status='수락' AND f.to_id=?
      ORDER BY f.id ASC`
  ).all(user.id);

  return sendJson(res, 200, { friends: rows.map(r => ({
    id: r.their_id,
    nickname: r.their_nickname,
    my_name: r.my_name,
    their_name: r.their_name,
    created: r.created,
  })) });
}

async function handleFriendsReceived(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const pending = db.prepare(
    `SELECT f.*, a.nickname AS sender_nickname, a.id AS sender_id FROM friends f JOIN users a ON a.id=f.from_id WHERE f.to_id=? AND f.status='대기' ORDER BY f.id ASC`
  ).all(user.id);
  const accepted = db.prepare(
    `SELECT f.*, a.nickname AS sender_nickname, a.id AS sender_id FROM friends f JOIN users a ON a.id=f.from_id WHERE f.to_id=? AND f.status='수락' ORDER BY f.id ASC`
  ).all(user.id);

  return sendJson(res, 200, {
    pending: pending.map(r => ({ id: r.from_id, nickname: r.sender_nickname, message: r.message, from_name: r.from_name, to_name: r.to_name, created: r.created })),
    accepted: accepted.map(r => ({ id: r.from_id, nickname: r.sender_nickname, my_name: r.from_name, created: r.created })),
  });
}

async function handleFriendsAction(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const idStr = url.pathname.slice('/friends/'.length).split('?')[0];
  const action = idStr.split('/')[0]; // accept | reject
  const appId = parseInt(idStr.split('/')[1] || '0', 10);

  if (action !== 'accept' && action !== 'reject') return sendJson(res, 400, { error: '잘못된 요청' });
  if (!Number.isInteger(appId) || appId <= 0) return sendJson(res, 400, { error: '잘못된 요청' });

  const row = db.prepare('SELECT * FROM friends WHERE id=?').get(appId);
  if (!row) return sendJson(res, 404, { error: '신청을 찾을 수 없습니다' });
  if (row.to_id !== user.id) return sendJson(res, 403, { error: '받은 신청을 처리할 권한이 없습니다' });

  if (action === 'accept') {
    // create the reverse relationship and mark both approved (atomic)
    try {
      db.prepare('BEGIN IMMEDIATE').run();
      const existing = db.prepare(
        'SELECT * FROM friends WHERE from_id=? AND to_id=?'
      ).get(row.to_id, row.from_id);
      if (existing) {
        db.prepare("UPDATE friends SET status='수락', updated=? WHERE id=?").run(Date.now(), existing.id);
        db.prepare("UPDATE friends SET status='수락', updated=? WHERE id=?").run(Date.now(), row.id);
      } else {
        db.prepare(
          'INSERT INTO friends (from_id, to_id, from_name, to_name, message, status, created, updated) VALUES (?,?,?,?,?,?,?,?)'
        ).run(row.to_id, row.from_id, row.to_name, row.from_name, row.message, '수락', Date.now(), Date.now());
        db.prepare("UPDATE friends SET status='수락', updated=? WHERE id=?").run(Date.now(), row.id);
      }
      db.prepare('COMMIT').run();
    } catch (e) {
      try { db.prepare('ROLLBACK').run(); } catch { /* ignore */ }
      return sendJson(res, 500, { error: '서버 오류' });
    }
    return sendJson(res, 200, { ok: true });
  }

  // reject: remove the pending application
  db.prepare('DELETE FROM friends WHERE id=?').run(appId);
  return sendJson(res, 200, { ok: true });
}

// ---- v3 wave-riding (파도타기) ---------------------------------------------

async function handleRandomWave(req, res, url) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const ownerId = decodeURIComponent(url.pathname.slice('/hompy/'.length).split('/')[0]);
  if (!/^[a-z0-9_]{4,16}$/.test(ownerId)) return sendJson(res, 400, { error: 'bad id' });
  if (!lookupUserById(db, ownerId)) return sendJson(res, 404, { error: 'not found' });

  const friends = friendsOf(db, ownerId);
  const candidates = friends.filter(f => f.id !== ownerId);
  if (candidates.length === 0) return sendJson(res, 200, { ok: false, message: '갈 곳이 없어요' });

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  return sendJson(res, 200, { ok: true, id: pick.id, nickname: pick.nickname });
}

// ---- v3 profile edit -------------------------------------------------------

async function handleProfileUpdate(req, res) {
  const user = currentUser(req);
  if (!user) return sendJson(res, 401, { error: '로그인이 필요합니다' });

  const form = parseForm(await readBody(req), req.headers['content-type']);
  const target = String(form.target || '').trim().toLowerCase();
  if (target !== user.id) return sendJson(res, 403, { error: '내 프로필만 수정할 수 있습니다' });

  const title = String(form.title || '').trim();
  const mood = String(form.mood || '');
  const profile = String(form.profile || '');

  if (title.length < 1 || title.length > 20) return sendJson(res, 400, { error: '홈피 제목은 1~20자까지 입력할 수 있습니다' });
  if (!MOODS.includes(mood)) return sendJson(res, 400, { error: '기분 목록에서 선택해주세요' });
  if (profile.length > 200) return sendJson(res, 400, { error: '프로필 글은 200자까지 입력할 수 있습니다' });

  db.prepare('UPDATE users SET title=?, mood=?, mood_text=?, profile=? WHERE id=?')
    .run(title, mood, mood, profile, user.id);
  return sendJson(res, 200, { ok: true });
}

async function handleHompy(req, res, url, qs) {
  const ownerId = decodeURIComponent(url.pathname.slice('/hompy/'.length).split('?')[0]);
  if (!/^[a-z0-9_]{4,16}$/.test(ownerId)) return sendJson(res, 400, { error: 'bad id' });

  const user = currentUser(req);
  if (!user) return redirect(res, '/');

  const owner = lookupUserById(db, ownerId);
  if (!owner) return send(res, 404, 'not found');

  const tab = qs.tab || 'home';
  if (!['home', 'profile', 'diary', 'photo', 'guestbook', 'board', 'friends'].includes(tab)) return redirect(res, '/');

  // diary detail visibility check
  const openId = parseInt(qs.open || '0', 10);
  if (openId > 0) {
    const d = db.prepare('SELECT * FROM diaries WHERE id=? AND owner=?').get(openId, owner.id);
    if (!d) return sendJson(res, 404, { error: '다이어리를 찾을 수 없습니다' });
    if (!diaryVisible(db, owner, user).some(x => x.id === d.id)) {
      return sendJson(res, 403, { error: '본문을 볼 수 없습니다' });
    }
  }

    if (user.id !== owner.id) {
      const day = h.koDayKey(Date.now());
      const already = db.prepare('SELECT 1 FROM visits WHERE owner=? AND visitor=? AND day=?').get(owner.id, user.id, day);
      if (!already) {
        db.prepare('INSERT INTO visits (owner, visitor, day) VALUES (?,?,?)').run(owner.id, user.id, day);
        db.prepare('UPDATE users SET today = today + 1, total = total + 1 WHERE id = ?').run(owner.id);
        owner.today = (owner.today || 0) + 1;
        owner.total = (owner.total || 0) + 1;
      }
    }

  return send(res, 200, hompyWindow(db, owner, user, tab, qs));
}

// ---- server ----------------------------------------------------------------

const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const qs = Object.fromEntries(url.searchParams);
  try {
    await handle(req, res, url, qs);
  } catch (e) {
    console.error(e);
    try { sendJson(res, 500, { error: 'server error' }); } catch { /* ignore */ }
  } finally {
    const ms = Date.now() - t0;
    const status = res.statusCode || 0;
    console.log(`${new Date().toISOString()} ${req.method} ${req.url} ${status} ${ms}ms`);
  }
});

server.listen(PORT, () => {
  console.log(`짭이월드 실행 중 -> http://localhost:${PORT}  (DATA_DIR=${DATA_DIR})`);
});
