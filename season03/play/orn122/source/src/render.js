'use strict';
const { escapeHtml, koreaDate, koreaDateTime, koreaDateKey, withCommas } = require('./util');
const { avatarSvg, logoSvg } = require('./svg');
const models = require('./models');

const VIS_LABELS = { 전체: ['pv-all', '전체 공개'], 친구: ['pv-friend', '일촌만'], 나만: ['pv-me', '나만'] };
const visBadge = (vis) => {
  const m = VIS_LABELS[vis] || VIS_LABELS.전체;
  return `<span class="dly-vis-badge ${m[0]}">${m[1]}</span>`;
};

const TABS = [
  { key: 'home', label: '홈' },
  { key: 'profile', label: '프로필' },
  { key: 'diary', label: '다이어리' },
  { key: 'photo', label: '사진첩' },
  { key: 'guestbook', label: '방명록' },
  { key: 'board', label: '게시판' },
];

const HEAD = (title) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/style.css">
</head>`;

const BODY_ATTRS = (bodyClass) => `<body class="${bodyClass}">`;

// ---------------------------------------------------------------- main page
function renderMain({ user, error }) {
  if (user) {
    const received = models.receivedRequests(user.id).length;
    return HEAD('짭이월드') + BODY_ATTRS('main logged') + `
<div class="main-card">
  <div class="brand-row">${logoSvg()}<div class="brand-name">짭이월드</div></div>
  <p class="greeting">안녕하세요, ${escapeHtml(user.nickname)}님!</p>
  <div class="dash-actions">
    <button type="button" id="openHompy" class="btn btn-primary" data-id="${escapeHtml(user.id)}">내 미니홈피 열기</button>
    <a class="btn" href="/hompy/${encodeURI(user.id)}?tab=home">내 미니홈피 보기</a>
    <a class="btn" href="/ilchon">일촌 관리${received ? ` <span class="badge">${received}</span>` : ''}</a>
    <form method="POST" action="/api/logout" class="inline">
      <button type="submit" class="btn">로그아웃</button>
    </form>
  </div>
  <p class="hint">내 미니홈피는 새 창(900 x 600)으로 열립니다.</p>
</div>
<script src="/app.js"></script>
</body></html>`;
  }

  return HEAD('짭이월드 — 로그인') + BODY_ATTRS('main') + `
<div class="main-card login-card">
  <div class="brand-row">${logoSvg()}<div class="brand-name">짭이월드</div></div>
  <p class="tagline">2000년대의 추억, 작은 미니홈피</p>
  ${error ? `<p class="error" id="loginError">${escapeHtml(error)}</p>` : ''}
  <form method="POST" action="/api/login" class="auth-form">
    <label class="field"><span>아이디</span>
      <input type="text" name="id" autocomplete="username" required inputmode="text" pattern="[a-z0-9_]{4,16}"></label>
    <label class="field"><span>비밀번호</span>
      <input type="password" name="password" autocomplete="current-password" required></label>
    <button type="submit" class="btn btn-primary btn-block">로그인</button>
  </form>
  <p class="auth-switch">아직 회원이 아니신가요? <a href="/signup">회원가입</a></p>
</div>
<script src="/app.js"></script>
</body></html>`;
}

function renderSignup({ error }) {
  return HEAD('짭이월드 — 회원가입') + BODY_ATTRS('main') + `
<div class="main-card login-card">
  <div class="brand-row">${logoSvg()}<div class="brand-name">짭이월드</div></div>
  <p class="tagline">새 회원 가입</p>
  ${error ? `<p class="error" id="signupError">${escapeHtml(error)}</p>` : ''}
  <form method="POST" action="/api/signup" class="auth-form" id="signupForm">
    <label class="field"><span>아이디</span>
      <input type="text" name="id" autocomplete="username" required pattern="[a-z0-9_]{4,16}" title="소문자·숫자·밑줄 4~16자"></label>
    <label class="field"><span>비밀번호</span>
      <input type="password" name="password" autocomplete="new-password" required></label>
    <label class="field"><span>비밀번호 확인</span>
      <input type="password" name="password2" autocomplete="new-password" required></label>
    <label class="field"><span>닉네임</span>
      <input type="text" name="nickname" required maxlength="10"></label>
    <button type="submit" class="btn btn-primary btn-block">가입하기</button>
  </form>
  <p class="auth-switch">이미 회원이면 <a href="/">로그인</a></p>
</div>
<script src="/app.js"></script>
</body></html>`;
}

// -------------------------------------------------------------- hompy window
function renderHompy(opts) {
  const { user, owner, tab, stats, guestbook, homeRecent, diary, photo, photoDetail, board, boardDetail, viewerId } = opts;
  const validTabs = TABS.map((t) => t.key);
  const cur = validTabs.includes(tab) ? tab : 'home';
  const isOwner = !!(user && user.id === owner.id);
  const hompyTitle = owner.profile_title && owner.profile_title.trim() ? owner.profile_title.trim() : `${owner.nickname}님의 미니홈피`;
  const fs = models.friendStatus(viewerId, owner.id);
  const ilchonStatusHtml = isOwner
    ? `<div class="ilchon-status ilchon-mine"><a class="ilchon-link" href="/ilchon">일촌 관리</a></div>`
    : fs.state === 'pending'
      ? `<div class="ilchon-status ilchon-pending">신청 중${fs.name ? ' · ' + escapeHtml(fs.name) : ''}</div>`
      : fs.state === 'friends'
        ? `<div class="ilchon-status ilchon-ok">일촌 · ${escapeHtml(fs.name || owner.nickname)}</div>`
        : `<button type="button" id="openIlchon" class="ilchon-btn" data-id="${escapeHtml(owner.id)}">일촌 맺기</button>`;
  const waveOptions = models.friendOptions(owner.id, viewerId)
    .map((f) => `<option value="${escapeHtml(f.friend_id)}">${escapeHtml(f.friend_nick)}${f.name ? ' · ' + escapeHtml(f.name) : ''}</option>`)
    .join('');

  const tabNodes = TABS.map((t) => {
    const active = t.key === cur ? ' active' : '';
    return `<a class="tab${active}" href="/hompy/${encodeURI(owner.id)}?tab=${t.key}">${escapeHtml(t.label)}</a>`;
  }).join('\n');

  const center = renderCenter({ user, owner, cur, tab, stats, guestbook, homeRecent, diary, photo, photoDetail, board, boardDetail, viewerId });

  return HEAD(hompyTitle) + BODY_ATTRS('hompy-body') + `
<div class="hompy" style="width:900px;height:600px">
  <div class="win">
    <div class="titlebar">
      <span class="tb-count">TODAY ${withCommas(stats.today)} &nbsp;|&nbsp; TOTAL ${withCommas(stats.total)}</span>
      <span class="tb-title">${escapeHtml(hompyTitle)}</span>
      <span class="tb-dots"><i></i><i></i><i></i></span>
    </div>
    <div class="win-body">
      <aside class="col-left">
        <div class="profile-frame">${avatarSvg('#ffe3ec')}</div>
        <div class="today-is">TODAY IS <span class="mood">${escapeHtml(owner.mood)}</span>${owner.mood_text ? ' · ' + escapeHtml(owner.mood_text) : ''}</div>
        <div class="profile-text">${escapeHtml(owner.profile_text)}</div>
        <div class="nickname">${escapeHtml(owner.nickname)}</div>
        ${ilchonStatusHtml}
        <div class="wave">
          <select id="waveSelect" class="wave-select">
            <option value="">파도타기 · 갈 곳을 고르세요</option>
            ${waveOptions}
          </select>
          <button type="button" id="waveRandom" class="wave-btn" data-url="/hompy/${encodeURIComponent(owner.id)}/random">랜덤</button>
        </div>
      </aside>
      <section class="col-center">${center}</section>
      <nav class="col-right">${tabNodes}</nav>
    </div>
  </div>
</div>
${owner.id === user.id ? '' : `
<div class="ilchon-modal" id="ilchonModal">
  <div class="ilchon-box">
    <button type="button" class="ilchon-close" id="ilchonClose">&times;</button>
    <h3 class="ilchon-h">일촌 신청</h3>
    <form method="POST" class="ilchon-form">
      <label>메시지<textarea name="message" maxlength="100" rows="3" placeholder="인사 메시지를 남겨 주세요"></textarea></label>
      <label>부르기<input name="fromName" maxlength="10" placeholder="이름/별명"></label>
      <label>호칭<input name="toName" maxlength="10" placeholder="부르고 싶은 호칭"></label>
      <button type="button" class="btn ilchon-cancel" id="ilchonCancel">취소</button>
      <button type="submit" class="btn btn-primary">신청</button>
    </form>
  </div>
</div>`}
<script src="/app.js"></script>
</body></html>`;
}

function renderCenter(o) {
  const { user, owner, cur, tab, stats, guestbook, homeRecent, diary, photo, photoDetail, board, boardDetail, viewerId, diaryDetail } = o;
  if (cur === 'home') return homePane(owner, homeRecent);
  if (cur === 'profile') return profilePane(owner, user && user.id === owner.id);
  if (cur === 'guestbook') return guestbookPane({ user, owner, guestbook });
  if (cur === 'diary') {
    if (diaryDetail) return diaryDetailPane({ user, owner, detail: diaryDetail });
    return diaryPane({ user, owner, diary });
  }
  if (cur === 'photo') {
    if (photoDetail) return photoDetailPane({ user, owner, detail: photoDetail });
    return photoPane({ user, owner, photos: photo });
  }
  if (cur === 'board') {
    if (boardDetail) return boardDetailPane({ user, owner, post: boardDetail });
    return boardPane({ user, owner, board });
  }
  return soonPane(tab || cur);
}

function soonPane(key) {
  const label = ({ diary: '다이어리', photo: '사진첩', board: '게시판' })[key] || '이 탭';
  return `<div class="soon"><div class="soon-box"><div class="soon-ico"></div><div class="soon-txt">${escapeHtml(label)}은(는) 준비 중입니다</div></div></div>`;
}

function homePane(owner, recent) {
  recent = recent || {};
  const cell = (title, body) => `<div class="home-cell"><div class="home-head">${escapeHtml(title)}</div><div class="home-bd">${body}</div></div>`;

  const diaryList = recentDiaryList(owner.id, recent.diary || []);
  const photoList = recentPhotoList(owner.id, recent.photo || []);
  const boardList = recentBoardList(owner.id, recent.board || []);
  const gbList = recentGuestbookList(owner.id, recent.guestbook || []);

  return `<div class="home-grid">
    ${cell('다이어리', diaryList)}
    ${cell('사진첩', photoList)}
    ${cell('게시판', boardList)}
    ${cell('방명록', gbList)}
  </div>`;
}

const recentItem = (href, title, date) =>
  `<li><a class="hl-title" href="${escapeHtml(href)}">${escapeHtml(title)}</a> <span class="hl-date">${escapeHtml(date)}</span></li>`;

function recentDiaryList(ownerId, items) {
  if (!items.length) return `<p class="empty">새 글이 없습니다</p>`;
  return `<ul class="home-list">` + items.map((e) =>
    recentItem(`/hompy/${encodeURI(ownerId)}?tab=diary`, e.title, e.day)
  ).join('') + `</ul>`;
}
function recentPhotoList(ownerId, items) {
  if (!items.length) return `<p class="empty">새 글이 없습니다</p>`;
  return `<ul class="home-list">` + items.map((e) => {
    const href = `/hompy/${encodeURI(ownerId)}?tab=photo&photo=${e.id}`;
    const date = koreaDate(new Date(e.created_at));
    return `<li class="hl-photo"><a class="hl-title" href="${escapeHtml(href)}">${escapeHtml(e.title)}</a> <span class="hl-date">${escapeHtml(date)}</span></li>`;
  }).join('') + `</ul>`;
}
function recentBoardList(ownerId, items) {
  if (!items.length) return `<p class="empty">새 글이 없습니다</p>`;
  return `<ul class="home-list">` + items.map((e) =>
    recentItem(`/hompy/${encodeURI(ownerId)}?tab=board&post=${e.id}`, e.title, koreaDateTime(new Date(e.created_at)))
  ).join('') + `</ul>`;
}
function recentGuestbookList(ownerId, items) {
  if (!items.length) return `<p class="empty">새 글이 없습니다</p>`;
  return `<ul class="home-list">` + items.map((e) =>
    recentItem(`/hompy/${encodeURI(ownerId)}?tab=guestbook`, e.content, koreaDateTime(new Date(e.created_at)))
  ).join('') + `</ul>`;
}

function profilePane(owner, isOwner) {
  const moodOptions = models.MOODS.map((m) =>
    `<option value="${escapeHtml(m)}"${m === owner.mood ? ' selected' : ''}>${escapeHtml(m)}</option>`
  ).join('');
  const edit = isOwner
    ? `<div class="pv-edit">
         <form method="POST" action="/hompy/${encodeURI(owner.id)}/profile" class="pv-edit-form">
           <label class="field"><span>제목</span>
             <input type="text" name="title" maxlength="20" value="${escapeHtml(owner.profile_title)}" placeholder="프로필 제목"></label>
           <label class="field"><span>오늘의 기분</span>
             <select name="mood" class="mood-select">${moodOptions}</select></label>
           <label class="field"><span>소개</span>
             <textarea name="profileText" maxlength="200" rows="3" placeholder="자소서를 자유롭게">${escapeHtml(owner.profile_text)}</textarea></label>
           <button type="submit" class="btn btn-primary">저장</button>
         </form>
       </div>`
    : '';
  return `<div class="profile-view">
    <div class="pv-frame">${avatarSvg('#ffe3ec')}</div>
    <dl class="pv-list">
      <div><dt>닉네임</dt><dd>${escapeHtml(owner.nickname)}</dd></div>
      <div><dt>아이디</dt><dd>${escapeHtml(owner.id)}</dd></div>
      <div><dt>가입일</dt><dd>${escapeHtml(koreaDate(new Date(owner.created_at)))}</dd></div>
      <div><dt>프로필 제목</dt><dd>${escapeHtml(owner.profile_title)}</dd></div>
      <div><dt>오늘의 기분</dt><dd>${escapeHtml(owner.mood)}${owner.mood_text ? ' · ' + escapeHtml(owner.mood_text) : ''}</dd></div>
      <div><dt>프로필</dt><dd class="pv-profile">${escapeHtml(owner.profile_text)}</dd></div>
    </dl>
    ${edit}
  </div>`;
}

function guestbookPane({ user, owner, guestbook }) {
  const canWrite = !!user; // logged-in anyone
  const me = user && user.id === owner.id;

  const writeBox = canWrite
    ? `<form method="POST" action="/hompy/${encodeURI(owner.id)}/guestbook/write" class="gb-form">
         <textarea name="content" maxlength="500" rows="3" placeholder="이 방문을 기록에 남기세요"></textarea>
         <div class="gb-form-foot"><span class="gb-count" id="gbCount">0/500</span>
           <button type="submit" class="btn btn-primary">확인</button></div>
       </form>`
    : `<p class="gb-notice">방명록을 쓰려면 로그인해 주세요.</p>`;

  const pager = (() => {
    const { page, totalPages } = guestbook;
    let links = [];
    for (let i = 1; i <= totalPages; i++) {
      const active = i === page ? ' class="gb-page-active"' : '';
      links.push(`<a${active} href="/hompy/${encodeURI(owner.id)}?tab=guestbook&page=${i}">${i}</a>`);
    }
    return links.length ? `<div class="gb-pager">${links.join(' ')}</div>` : '';
  })();

  return `<div class="gb-pane">
    <div class="gb-head">${guestbook.total}개의 글</div>
    ${writeBox}
    <ul class="gb-list">
      ${guestbook.items.length ? guestbook.items.map((e, i) => {
        const canDelete = user && (e.writer_id === user.id || me);
        const action = canDelete
          ? `/hompy/${encodeURI(owner.id)}/guestbook/delete/${e.id}`
          : '';
        return `<li class="gb-item">
            <span class="gb-no">#${e.rank}</span>
            <a class="gb-writer" href="/hompy/${encodeURI(e.writer_id)}?tab=guestbook">${escapeHtml(e.writer_nick)}</a>
            <span class="gb-date">${escapeHtml(koreaDateTime(new Date(e.created_at)))}</span>
            <button type="button" class="gb-del-btn" data-action="${action}" style="${action ? '' : 'display:none'}">삭제</button>
            <div class="gb-body">${escapeHtml(e.content)}</div>
          </li>`;
      }).join('') : '<li class="gb-empty">아직 작성된 글이 없습니다</li>'}
    </ul>
    ${pager}
  </div>`;
}

// --------------------------------------------------------------- diary pane
function diaryPane({ user, owner, diary }) {
  const isOwner = !!user && user.id === owner.id;
  const today = koreaDateKey();
  const items = (diary.items || []);
  const list = items.length
    ? `<ul class="diary-list">` + items.map((d) => {
        const del = isOwner
          ? `<button type="button" class="btn btn-danger del-btn" data-del="/hompy/${encodeURI(owner.id)}/diary/delete/${d.id}">삭제</button>`
          : '';
        return `<li class="diary-item">
            <div class="diary-date">${escapeHtml(d.day)} ${visBadge(d.visibility)}</div>
            <details class="diary-d"><summary>${escapeHtml(d.title)}</summary>
              <div class="diary-content">${escapeHtml(d.content)}</div></details>
            <div class="diary-del">${del}</div>
          </li>`;
      }).join('') + `</ul>`
    : `<p class="gb-empty">아직 일기가 없습니다</p>`;

  const writeBox = isOwner
    ? `<form method="POST" action="/hompy/${encodeURI(owner.id)}/diary/write" class="dly-write">
         <div class="dly-row">
           <input type="date" name="day" value="${today}" class="dly-day">
           <input type="text" name="title" maxlength="50" placeholder="제목(1~50자)" class="dly-title">
         </div>
         <div class="dly-vis">
           <label>공개 범위</label>
           <select name="visibility" class="dly-vis-select">
             <option value="전체">전체 공개</option>
             <option value="친구">일촌에게만</option>
             <option value="나만">나만 보기</option>
           </select>
         </div>
         <textarea name="content" maxlength="5000" rows="5" placeholder="오늘의 일을 적어 보세요"></textarea>
         <div class="gb-form-foot"><span class="gb-count" id="diaryCount">0/5000</span>
           <button type="submit" class="btn btn-primary">저장</button></div>
       </form>`
    : `<p class="gb-notice">다이어리는 본인만 작성할 수 있습니다</p>`;

  return `<div class="dly-pane">
    ${writeBox}
    <div class="gb-head">${items.length}개의 글</div>
    ${list}
  </div>`;
}

// ---------------------------------------------------------------- photo pane
function photoPane({ user, owner, photos }) {
  const isOwner = !!user && user.id === owner.id;
  const list = (photos || []);
  const grid = list.length
    ? `<ul class="ph-grid">` + list.map((p) => {
        const cc = p.comment_count > 0 ? ` <span class="ph-cmt">[${p.comment_count}]</span>` : '';
        const del = isOwner
          ? `<button type="button" class="btn btn-danger ph-del" data-del="/hompy/${encodeURI(owner.id)}/photo/delete/${p.id}">삭제</button>`
          : '';
        return `<li class="ph-cell">
            <a class="ph-link" href="/hompy/${encodeURI(owner.id)}?tab=photo&photo=${p.id}">
              <img class="ph-img" src="/photo/${p.id}/file" alt="${escapeHtml(p.title)}" loading="lazy">
              <span class="ph-meta"><span class="ph-title">${escapeHtml(p.title)}${cc}</span><span class="ph-date">${escapeHtml(koreaDate(new Date(p.created_at)))}</span></span>
            </a>
            ${del}
          </li>`;
      }).join('') + `</ul>`
    : `<p class="gb-empty">아직 사진이 없습니다</p>`;

  const uploadBox = isOwner
    ? `<form class="ph-upload" data-upload="/hompy/${encodeURI(owner.id)}/photo/upload">
         <input type="file" name="file" accept="image/png,image/jpeg" class="ph-file" required>
         <input type="text" name="title" maxlength="30" placeholder="제목(1~30자)" class="ph-title" required>
         <button type="submit" class="btn btn-primary">올리기</button>
         <span class="ph-hint">PNG·JPEG, 200KB 이하</span>
       </form>`
    : '';

  return `<div class="ph-pane">
    ${uploadBox}
    ${grid}
  </div>`;
}

function photoDetailPane({ user, owner, detail }) {
  const p = detail.photo;
  const isOwner = !!user && user.id === owner.id;
  const comments = (detail.comments || []).map((c) => {
    const canDelete = !!user && (c.writer_id === user.id || isOwner);
    const delUrl = canDelete ? `/hompy/${encodeURI(owner.id)}/photo/${p.id}/comment/delete/${c.id}` : '';
    const del = canDelete
      ? `<button type="button" class="btn btn-danger cmt-del" data-del="${escapeHtml(delUrl)}">삭제</button>` : '';
    return `<li class="cmt-item">
        <a class="cmt-who" href="/hompy/${encodeURI(c.writer_id)}?tab=home">${escapeHtml(c.writer_nick)}</a>
        <span class="cmt-date">${escapeHtml(koreaDateTime(new Date(c.created_at)))}</span>
        ${del}
        <div class="cmt-body">${escapeHtml(c.content)}</div>
      </li>`;
  }).join('');

  const writeBox = user
    ? `<form method="POST" action="/hompy/${encodeURI(owner.id)}/photo/${p.id}/comment/write" class="cmt-form">
         <textarea name="content" maxlength="100" rows="1" placeholder="댓글을 남겨 주세요"></textarea>
         <div class="gb-form-foot"><span class="gb-count" id="cmtCount">0/100</span>
           <button type="submit" class="btn btn-primary">확인</button></div>
       </form>`
    : `<p class="gb-notice">댓글을 쓰려면 로그인해 주세요.</p>`;

  const del = isOwner
    ? `<button type="button" class="btn btn-danger ph-del" data-del="/hompy/${encodeURI(owner.id)}/photo/delete/${p.id}">사진 삭제</button>` : '';

  return `<div class="ph-detail">
    <a class="back-link" href="/hompy/${encodeURI(owner.id)}?tab=photo">← 사진첩</a>
    <div class="phd-main"><img class="phd-img" src="/photo/${p.id}/file" alt="${escapeHtml(p.title)}"></div>
    <div class="phd-info">
      <div class="phd-title">${escapeHtml(p.title)}</div>
      <div class="phd-date">${escapeHtml(koreaDate(new Date(p.created_at)))}</div>
      ${del}
    </div>
    <div class="cmt-head">${(detail.comments || []).length}개의 댓글</div>
    <ul class="cmt-list">${comments || '<li class="gb-empty">댓글이 없습니다</li>'}</ul>
    ${writeBox}
  </div>`;
}

// ----------------------------------------------------------------- board pane
function boardPane({ user, owner, board }) {
  const isOwner = !!user && user.id === owner.id;
  const items = (board.items || []);
  const list = items.length
    ? `<ul class="board-list">` + items.map((b) => {
        const del = isOwner
          ? `<button type="button" class="btn btn-danger del-btn" data-del="/hompy/${encodeURI(owner.id)}/board/delete/${b.id}">삭제</button>` : '';
        return `<li class="board-item">
            <a class="board-title" href="/hompy/${encodeURI(owner.id)}?tab=board&post=${b.id}">${escapeHtml(b.title)}</a>
            <span class="board-date">${escapeHtml(koreaDateTime(new Date(b.created_at)))}</span>
            ${del}
          </li>`;
      }).join('') + `</ul>`
    : `<p class="gb-empty">아직 게시글이 없습니다</p>`;

  const writeBox = isOwner
    ? `<form method="POST" action="/hompy/${encodeURI(owner.id)}/board/write" class="board-write">
         <input type="text" name="title" maxlength="50" placeholder="제목(1~50자)" class="board-title-input">
         <textarea name="content" maxlength="3000" rows="5" placeholder="내용을 작성해 주세요"></textarea>
         <div class="gb-form-foot"><span class="gb-count" id="boardCount">0/3000</span>
           <button type="submit" class="btn btn-primary">저장</button></div>
       </form>`
    : `<p class="gb-notice">게시판은 본인만 작성할 수 있습니다</p>`;

  return `<div class="board-pane">
    ${writeBox}
    <div class="gb-head">${items.length}개 글</div>
    ${list}
  </div>`;
}

function boardDetailPane({ user, owner, post }) {
  const isOwner = !!user && user.id === owner.id;
  const del = isOwner
    ? `<button type="button" class="btn btn-danger del-btn" data-del="/hompy/${encodeURI(owner.id)}/board/delete/${post.id}">삭제</button>` : '';
  return `<div class="board-detail">
    <a class="back-link" href="/hompy/${encodeURI(owner.id)}?tab=board">← 게시판</a>
    <h2 class="bd-title">${escapeHtml(post.title)}</h2>
    <div class="bd-meta">${escapeHtml(koreaDateTime(new Date(post.created_at)))}</div>
    ${del}
    <div class="bd-body">${escapeHtml(post.content)}</div>
  </div>`;
}

function diaryDetailPane({ user, owner, detail }) {
  const isOwner = !!user && user.id === owner.id;
  const del = isOwner
    ? `<button type="button" class="btn btn-danger del-btn" data-del="/hompy/${encodeURI(owner.id)}/diary/delete/${detail.id}">삭제</button>` : '';
  const m = VIS_LABELS[detail.visibility] || VIS_LABELS.전체;
  return `<div class="board-detail diary-detail">
    <a class="back-link" href="/hompy/${encodeURI(owner.id)}?tab=diary">← 다이어리</a>
    <h2 class="bd-title">${escapeHtml(detail.title)}</h2>
    <div class="bd-meta">${escapeHtml(detail.day)} ${visBadge(detail.visibility)}</div>
    ${del}
    <div class="bd-body">${escapeHtml(detail.content)}</div>
  </div>`;
}

function renderIlchon({ user, owner, requests }) {
  const list = requests.length
    ? `<ul class="ilchon-list">` + requests.map((r) =>
        `<li class="ilchon-req">
            <span class="ilchon-req-nick">${escapeHtml(r.from_nick)}</span>
            <span class="ilchon-req-msg">${escapeHtml(r.message)}</span>
            <form method="POST" action="/ilchon/request/${r.id}/accept" class="ilchon-act">
              <input type="hidden" name="fromName" value="${escapeHtml(r.from_name)}">
              <input type="hidden" name="toName" value="${escapeHtml(r.to_name)}">
              <button type="submit" class="btn btn-primary ilchon-act-btn" data-action="accept">수락</button></form>
            <form method="POST" action="/ilchon/request/${r.id}/reject" class="ilchon-act">
              <button type="submit" class="btn ilchon-act-btn" data-action="reject">거절</button></form>
          </li>`
      ).join('') + `</ul>`
    : `<p class="gb-empty">대기 중인 일촌 신청이 없습니다</p>`;
  return HEAD(`${escapeHtml(owner.nickname)} — 일촌 신청`) + BODY_ATTRS('hompy-body') + `
<div class="hompy" style="width:900px;height:600px">
  <div class="win">
    <div class="titlebar">
      <span class="tb-count">일촌 신청</span>
      <span class="tb-title">일촌 신청 목록</span>
      <span class="tb-dots"><i></i><i></i><i></i></span>
    </div>
    <div class="win-body">
      <section class="col-center">
        <a class="back-link" href="/hompy/${encodeURI(owner.id)}?tab=home">← 홈으로</a>
        <div class="gb-head">${requests.length}개의 신청</div>
        ${list}
      </section>
    </div>
  </div>
</div>
<script src="/app.js"></script>
</body></html>`;
}

module.exports = { renderMain, renderSignup, renderHompy, renderIlchon, TABS };
