'use strict';

const {
  escapeHtml: esc,
  formatKstDate,
  formatKstDateTime,
  formatNumber,
  truncate,
  MOODS,
} = require('./util');
const MR_ART = require('../public/miniroom-art.js');

const TABS = [
  { key: 'home', label: '홈' },
  { key: 'profile', label: '프로필' },
  { key: 'diary', label: '다이어리' },
  { key: 'photo', label: '사진첩' },
  { key: 'guestbook', label: '방명록' },
  { key: 'board', label: '게시판' },
];
const TAB_KEYS = TABS.map((t) => t.key);

function normalizeTab(tab) {
  return TAB_KEYS.includes(tab) ? tab : 'home';
}

// 기본 프로필 그림 — 직접 그린 SVG(곰돌이)
function avatarSvg(size) {
  const s = Number(size) || 160;
  return `<svg class="avatar-svg" width="${s}" height="${s}" viewBox="0 0 100 100" role="img" aria-label="기본 프로필 그림">
  <rect width="100" height="100" fill="#dff1fc"/>
  <circle cx="50" cy="56" r="33" fill="#ffd9a0" stroke="#e0a35c" stroke-width="2"/>
  <circle cx="29" cy="28" r="11" fill="#ffd9a0" stroke="#e0a35c" stroke-width="2"/>
  <circle cx="71" cy="28" r="11" fill="#ffd9a0" stroke="#e0a35c" stroke-width="2"/>
  <circle cx="29" cy="28" r="5" fill="#ffeed6"/>
  <circle cx="71" cy="28" r="5" fill="#ffeed6"/>
  <circle cx="40" cy="52" r="3.4" fill="#5b4636"/>
  <circle cx="60" cy="52" r="3.4" fill="#5b4636"/>
  <ellipse cx="50" cy="65" rx="13" ry="9.5" fill="#fff4e0"/>
  <ellipse cx="50" cy="61.5" rx="4" ry="2.8" fill="#5b4636"/>
  <path d="M50 64.5 L50 69 M50 69 Q45.5 72.5 42 69 M50 69 Q54.5 72.5 57.5 69" stroke="#5b4636" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <circle cx="31" cy="62" r="4.2" fill="#ff9d9d" opacity="0.55"/>
  <circle cx="69" cy="62" r="4.2" fill="#ff9d9d" opacity="0.55"/>
</svg>`;
}

// 로고 — 직접 그린 SVG(집 + 웃는 얼굴) + 글자
function logoSvg(size) {
  const s = Number(size) || 48;
  return `<svg width="${s}" height="${s}" viewBox="0 0 48 48" role="img" aria-label="짭이월드 로고">
  <rect x="2" y="2" width="44" height="44" rx="12" fill="#ff8c2e"/>
  <path d="M24 9 L40 22 L36 22 L36 38 Q36 40 34 40 L14 40 Q12 40 12 38 L12 22 L8 22 Z" fill="#fff8ef"/>
  <circle cx="19" cy="29" r="2.2" fill="#7a4a12"/>
  <circle cx="29" cy="29" r="2.2" fill="#7a4a12"/>
  <path d="M18.5 34.5 Q24 38.5 29.5 34.5" stroke="#7a4a12" stroke-width="2" fill="none" stroke-linecap="round"/>
  <circle cx="15.5" cy="33.5" r="1.8" fill="#ffb3ab"/>
  <circle cx="32.5" cy="33.5" r="1.8" fill="#ffb3ab"/>
</svg>`;
}

function pageShell(title, bodyHtml, opts = {}) {
  const { hompy = false, script = '' } = opts;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="${hompy ? 'width=940' : 'width=device-width, initial-scale=1'}">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/style.css">
</head>
<body class="${hompy ? 'hompy-page' : 'plain-page'}">
${bodyHtml}
<script src="/app.js"></script>
${script}
</body>
</html>`;
}

/* ---------------- 메인 페이지 ---------------- */

function renderMain({ user, error, ilchonPending = 0 }) {
  let inner;
  if (user) {
    const badge = ilchonPending > 0 ? `<span class="ilchon-badge">${formatNumber(ilchonPending)}</span>` : '';
    inner = `
<div class="panel main-panel">
  <div class="logo-row">${logoSvg(56)}<div class="logo-text">짭이월드</div></div>
  <p class="greeting"><b>${esc(user.nickname)}</b>님 반갑습니다!</p>
  <div class="main-buttons">
    <button type="button" class="btn btn-primary btn-big" id="open-hompy" data-url="/hompy/${esc(user.username)}">내 미니홈피 열기</button>
    <form method="post" action="/logout" class="inline-form">
      <button type="submit" class="btn">로그아웃</button>
    </form>
  </div>
  <div class="main-ilchon"><a class="btn btn-ilchon" href="/ilchon">일촌 관리${badge}</a></div>
  <div class="main-note">다른 사람의 미니홈피는 주소창에 <code>/hompy/아이디</code> 형태로 입력해 방문할 수 있어요.</div>
</div>`;
  } else {
    inner = `
<div class="panel main-panel">
  <div class="logo-row">${logoSvg(56)}<div class="logo-text">짭이월드</div></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <form method="post" action="/login" class="login-form">
    <label class="field"><span>아이디</span><input type="text" name="username" autocomplete="username" maxlength="16" required></label>
    <label class="field"><span>비밀번호</span><input type="password" name="password" autocomplete="current-password" maxlength="128" required></label>
    <div class="login-buttons">
      <button type="submit" class="btn btn-primary btn-big">로그인</button>
      <a class="btn" href="/signup">회원가입</a>
    </div>
  </form>
</div>`;
  }
  return pageShell('짭이월드', `<div class="center-wrap">${inner}</div>`);
}

/* ---------------- 회원가입 ---------------- */

function renderSignup({ error, username, nickname }) {
  const inner = `
<div class="panel signup-panel">
  <div class="logo-row small">${logoSvg(36)}<div class="logo-text small">짭이월드</div></div>
  <h1 class="panel-title">회원가입</h1>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <form method="post" action="/signup" class="signup-form">
    <label class="field"><span>아이디</span>
      <input type="text" name="username" value="${esc(username || '')}" maxlength="16" required>
      <em class="hint">소문자·숫자·밑줄 4~16자</em></label>
    <label class="field"><span>비밀번호</span>
      <input type="password" name="password" autocomplete="new-password" maxlength="128" required>
      <em class="hint">8자 이상, 영문·숫자 각각 1자 이상</em></label>
    <label class="field"><span>비밀번호 확인</span>
      <input type="password" name="confirm" autocomplete="new-password" maxlength="128" required></label>
    <label class="field"><span>닉네임</span>
      <input type="text" name="nickname" value="${esc(nickname || '')}" maxlength="10" required>
      <em class="hint">2~10자</em></label>
    <div class="login-buttons">
      <button type="submit" class="btn btn-primary btn-big">가입하기</button>
      <a class="btn" href="/">돌아가기</a>
    </div>
  </form>
</div>`;
  return pageShell('회원가입 — 짭이월드', `<div class="center-wrap">${inner}</div>`);
}

/* ---------------- 미니홈피 창 ---------------- */

function renderHompy(state) {
  const { viewer, owner, tab, today, total, notice, ilchonWidget, padotagi } = state;
  const ownerUrl = `/hompy/${owner.username}`;
  const visits = `TODAY <b>${formatNumber(today)}</b> | TOTAL <b>${formatNumber(total)}</b>`;

  // 좌측 열 일촌 상자 (v3 §A) — 본인 홈피: 일촌 관리, 남의 홈피: 신청/신청 중/일촌
  let ilchonBox = '';
  if (ilchonWidget.isSelf) {
    const badge = ilchonWidget.pendingCount > 0 ? `<span class="ilchon-badge">${formatNumber(ilchonWidget.pendingCount)}</span>` : '';
    ilchonBox = `
  <div class="ilchon-box">
    <a class="btn btn-ilchon btn-block" href="/ilchon">일촌 관리${badge}</a>
  </div>`;
  } else if (ilchonWidget.relation === 'ilchon') {
    ilchonBox = `
  <div class="ilchon-box">
    <div class="ilchon-state">일촌 · ${esc(ilchonWidget.myName)}</div>
  </div>`;
  } else if (ilchonWidget.relation === 'pending') {
    ilchonBox = `
  <div class="ilchon-box">
    <div class="ilchon-state">신청 중</div>
  </div>`;
  } else {
    ilchonBox = `
  <div class="ilchon-box">
    <button type="button" class="btn btn-ilchon btn-block" id="ilchon-open">일촌 맺기</button>
    <form method="post" action="${ownerUrl}/ilchon" class="ilchon-form" id="ilchon-form" hidden>
      <label class="field"><span>메시지</span><textarea name="message" rows="2" maxlength="100" placeholder="인사말 (100자 이내, 선택)"></textarea></label>
      <label class="field"><span>내가 상대를 부를 이름</span><input type="text" name="my_name" maxlength="10" required placeholder="예: 단짝"></label>
      <label class="field"><span>상대가 나를 부를 이름</span><input type="text" name="their_name" maxlength="10" required placeholder="예: 듬직이"></label>
      <button type="submit" class="btn btn-primary btn-block">신청</button>
    </form>
  </div>`;
  }

  // 파도타기 (v3 §E) — 좌측 열 맨 아래, 지금 보는 홈피 주인의 일촌만
  const padotagiOptions = padotagi.length
    ? padotagi.map((p) => `<option value="/hompy/${esc(p.username)}">${esc(p.nickname)}(${esc(p.ilchon_name)})</option>`).join('\n      ')
    : '';
  const padotagiBox = `
  <div class="padotagi-box">
    <div class="padotagi-label">파도타기</div>
    <div class="padotagi-row">
      <select class="padotagi-select" id="padotagi-select" aria-label="파도타기">
        <option value="" selected>일촌 파도타기</option>
        ${padotagiOptions}
      </select>
      <button type="button" class="btn btn-padotagi" id="padotagi-random" data-url="${ownerUrl}/random">랜덤</button>
    </div>
  </div>`;

  const leftColumn = `
<div class="hompy-left">
  <div class="avatar-frame">${avatarSvg(160)}</div>
  <div class="mood-box">
    <div class="mood-label">TODAY IS</div>
    <div class="mood-value">${esc(owner.mood)}${owner.mood_text ? ` · ${esc(owner.mood_text)}` : ''}</div>
  </div>
  <div class="profile-text">${esc(owner.profile_text)}</div>
  <div class="nick-name">${esc(owner.nickname)}</div>
${ilchonBox}
${padotagiBox}
</div>`;

  const tabs = `
<div class="hompy-tabs">
${TABS.map((t) => {
  const cls = t.key === tab ? 'tab tab-active' : 'tab';
  return `  <a class="${cls}" href="${ownerUrl}?tab=${t.key}">${t.label}</a>`;
}).join('\n')}
</div>`;

  const main = `<div class="hompy-main">${renderTabContent(state)}</div>`;

  const body = `
<div class="hompy-window">
  <div class="hompy-topbar">
    <div class="visit-count">${visits}</div>
    <div class="hompy-title">${esc(owner.title)}</div>
    <div class="topbar-right"><a class="top-link" href="/">메인</a></div>
  </div>
  ${notice ? `<div class="notice-line">${esc(notice)}</div>` : ''}
  <div class="hompy-body">
    ${leftColumn}
    ${main}
    ${tabs}
  </div>
</div>`;
  return pageShell(owner.title, body, { hompy: true });
}

function renderTabContent(state) {
  switch (state.tab) {
    case 'profile': return tabProfile(state);
    case 'diary': return tabDiary(state);
    case 'photo': return state.photoDetail ? tabPhotoDetail(state) : tabPhoto(state);
    case 'guestbook': return tabGuestbook(state);
    case 'board': return state.boardPost ? tabBoardDetail(state) : tabBoard(state);
    default: return tabHome(state);
  }
}

/* 홈 탭: 최근 게시물 2×2 + 미니룸 (v4 §C) */
function tabHome({ owner, home, error, room, viewer }) {
  const base = `/hompy/${owner.username}`;
  const cards = [
    { title: '다이어리', items: home.diary, tab: 'diary' },
    { title: '사진첩', items: home.photos, tab: 'photo' },
    { title: '게시판', items: home.board, tab: 'board' },
    { title: '방명록', items: home.guestbook, tab: 'guestbook' },
  ];
  const grid = cards.map((card) => {
    const lines = card.items.length
      ? card.items.map((it) => `
      <a class="home-line" href="${esc(it.href)}"><span class="home-sum">${esc(truncate(it.label, 28))}</span><span class="home-date">${esc(formatKstDate(new Date(it.created_at)))}</span></a>`).join('')
      : `<div class="home-empty">새 글이 없습니다</div>`;
    const more = `<a class="home-more" href="${base}?tab=${card.tab}">더보기</a>`;
    return `
    <div class="home-card">
      <div class="home-card-head"><span class="home-card-title">${card.title}</span>${more}</div>
      <div class="home-card-body">${lines}</div>
    </div>`;
  }).join('');
  let roomHtml = '';
  if (room) {
    const isOwner = viewer && viewer.id === owner.id;
    const decoLink = isOwner ? `<a class="home-more" href="/miniroom">미니룸 꾸미기</a>` : '';
    roomHtml = `
  <div class="home-room">
    <div class="home-room-head"><span class="home-card-title">미니룸</span>${decoLink}</div>
    ${renderRoom({ owner, room })}
  </div>`;
  }
  return `<div class="tab-inner home-tab">
  <div class="home-grid-wrap">
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <div class="home-grid">${grid}</div>
  </div>${roomHtml}</div>`;
}

/* 프로필 탭 — 읽기 전용 + 홈피 주인에게만 수정 폼 (v3 §D) */
function tabProfile({ viewer, owner, error }) {
  const isOwner = viewer.id === owner.id;
  const editForm = isOwner ? `
  <form method="post" action="/hompy/${owner.username}/profile" class="profile-edit-form">
    <div class="profile-edit-label">프로필 수정</div>
    <label class="field"><span>홈피 제목</span>
      <input type="text" name="title" value="${esc(owner.title)}" maxlength="20" required>
      <em class="hint">1~20자</em></label>
    <label class="field"><span>오늘의 기분</span>
      <select name="mood" class="mood-select">
        ${MOODS.map((m) => `<option value="${esc(m)}"${m === owner.mood ? ' selected' : ''}>${esc(m)}</option>`).join('\n        ')}
      </select></label>
    <label class="field"><span>프로필 글</span>
      <textarea name="profile_text" rows="3" maxlength="200" placeholder="프로필 글 (200자 이내)">${esc(owner.profile_text)}</textarea>
      <em class="hint">0~200자, 줄바꿈 가능</em></label>
    <button type="submit" class="btn btn-primary">저장</button>
  </form>` : '';

  return `
<div class="tab-inner profile-tab">
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <div class="profile-avatar">${avatarSvg(170)}</div>
  <table class="profile-table">
    <tr><th>닉네임</th><td>${esc(owner.nickname)}</td></tr>
    <tr><th>아이디</th><td>${esc(owner.username)}</td></tr>
    <tr><th>가입일</th><td>${esc(formatKstDate(new Date(owner.created_at)))}</td></tr>
    <tr><th>오늘의 기분</th><td>${esc(owner.mood)}${owner.mood_text ? ` · ${esc(owner.mood_text)}` : ''}</td></tr>
  </table>
  <div class="profile-intro-label">프로필 글</div>
  <div class="profile-intro">${esc(owner.profile_text)}</div>
  ${editForm}
</div>`;
}

/* 방명록 탭 */
function tabGuestbook({ viewer, owner, guestbook, error }) {
  const { entries, total, page, pages } = guestbook;

  const pager = pages > 1
    ? `<div class="pager">${Array.from({ length: pages }, (_, i) => i + 1).map((p) =>
        p === page
          ? `<span class="page page-current">${p}</span>`
          : `<a class="page" href="/hompy/${owner.username}?tab=guestbook&amp;page=${p}">${p}</a>`
      ).join(' ')}</div>`
    : '';

  const list = entries.length
    ? entries.map((e, i) => {
        const no = total - ((page - 1) * 10) - i;
        const canDelete = viewer.id === e.author_id || viewer.id === owner.id;
        const del = canDelete
          ? `<form method="post" action="/hompy/${owner.username}/guestbook/${e.id}/delete" class="js-confirm" data-confirm="삭제할까요?">
               <button type="submit" class="btn btn-del">삭제</button>
             </form>`
          : '';
        return `
      <div class="gb-entry">
        <div class="gb-entry-head">
          <span class="gb-no">${no}</span>
          <a class="gb-author" href="/hompy/${esc(e.author_username)}?tab=home">${esc(e.author_nickname)}</a>
          <span class="gb-date">${esc(formatKstDateTime(new Date(e.created_at)))}</span>
          ${del}
        </div>
        <div class="gb-body">${esc(e.body)}</div>
      </div>`;
      }).join('')
    : `<div class="gb-empty">방명록이 없습니다. 첫 번째 방명록을 남겨주세요!</div>`;

  return `
<div class="tab-inner">
  <div class="section-head">방명록 <span class="section-count">(전체 ${formatNumber(total)}개)</span></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <form method="post" action="/hompy/${owner.username}/guestbook" class="gb-form">
    <textarea id="gb-body" name="body" rows="3" maxlength="500" placeholder="인사를 남겨주세요 (500자 이내)"></textarea>
    <div class="gb-form-foot">
      <span id="gb-count" class="gb-count">0/500</span>
      <button type="submit" class="btn btn-primary">확인</button>
    </div>
  </form>
  <div class="gb-list">${list}</div>
  ${pager}
</div>`;
}

/* 다이어리 탭 */
function tabDiary({ viewer, owner, diary, error }) {
  const { entries, openId, today } = diary;
  const isOwner = viewer.id === owner.id;
  const base = `/hompy/${owner.username}`;

  const writeForm = isOwner ? `
  <form method="post" action="${base}/diary" class="write-form">
    <div class="write-row">
      <label class="write-label">날짜<input type="date" name="day" value="${esc(today)}"></label>
      <label class="write-label write-grow">제목<input type="text" name="title" maxlength="50" placeholder="제목 (50자 이내)"></label>
      <label class="write-label">공개 범위<select name="visibility" class="vis-select">
        <option value="전체" selected>전체</option>
        <option value="일촌">일촌</option>
        <option value="비공개">비공개</option>
      </select></label>
    </div>
    <textarea name="body" rows="4" maxlength="5000" placeholder="오늘의 일을 적어 주세요 (5,000자 이내)" data-counter="diary-count" data-max="5000"></textarea>
    <div class="write-foot">
      <span id="diary-count" class="count-label">0/5000</span>
      <button type="submit" class="btn btn-primary">확인</button>
    </div>
  </form>` : '';

  const list = entries.length
    ? entries.map((e) => {
        const del = isOwner ? `
          <form method="post" action="${base}/diary/${e.id}/delete" class="js-confirm" data-confirm="삭제할까요?">
            <button type="submit" class="btn btn-del">삭제</button>
          </form>` : '';
        // 공개 범위 표시 — 전체가 아닌 글만 작은 글자로 (v3 §B)
        const visTag = e.visibility && e.visibility !== '전체'
          ? `<span class="diary-vis">${esc(e.visibility)}</span>`
          : '';
        return `
      <details class="diary-entry"${openId === e.id ? ' open' : ''}>
        <summary class="diary-head">
          <span class="diary-day">${esc(e.day.replace(/-/g, '.'))}</span>
          ${visTag}
          <span class="diary-title">${esc(e.title)}</span>
        </summary>
        <div class="diary-detail">
          <div class="diary-detail-head">
            <span class="diary-wrote">${esc(formatKstDateTime(new Date(e.created_at)))} 작성</span>
            ${del}
          </div>
          <div class="diary-body">${esc(e.body)}</div>
        </div>
      </details>`;
      }).join('')
    : `<div class="empty-box">다이어리가 없습니다</div>`;

  return `
<div class="tab-inner">
  <div class="section-head">다이어리 <span class="section-count">(최근 ${formatNumber(entries.length)}개)</span></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  ${writeForm}
  <div class="diary-list">${list}</div>
</div>`;
}

/* 사진첩 탭 (3열 격자) */
function tabPhoto({ viewer, owner, photos, error }) {
  const isOwner = viewer.id === owner.id;
  const base = `/hompy/${owner.username}`;

  const writeForm = isOwner ? `
  <form method="post" action="${base}/photo" enctype="multipart/form-data" class="write-form">
    <div class="write-row">
      <label class="write-label write-grow">제목<input type="text" name="title" maxlength="30" placeholder="사진 제목 (30자 이내)"></label>
      <label class="write-label">사진<input type="file" name="photo" accept="image/png,image/jpeg"></label>
    </div>
    <div class="write-foot">
      <span class="count-label">PNG·JPEG, 200KB 이하</span>
      <button type="submit" class="btn btn-primary">올리기</button>
    </div>
  </form>` : '';

  const grid = photos.items.length
    ? photos.items.map((p) => `
      <a class="photo-cell" href="${base}?tab=photo&amp;photo=${p.id}">
        <span class="photo-thumb"><img src="/photos/${esc(p.file)}" alt="${esc(p.title)}"></span>
        <span class="photo-cap">${esc(p.title)}<span class="photo-ccount">[${formatNumber(p.comment_count)}]</span></span>
        <span class="photo-day">${esc(formatKstDate(new Date(p.created_at)))}</span>
      </a>`).join('')
    : `<div class="empty-box photo-empty">사진이 없습니다</div>`;

  return `
<div class="tab-inner">
  <div class="section-head">사진첩 <span class="section-count">(최근 ${formatNumber(photos.items.length)}장)</span></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  ${writeForm}
  <div class="photo-grid">${grid}</div>
</div>`;
}

/* 사진 상세 (그림·제목 → 댓글 목록 → 입력) */
function tabPhotoDetail({ viewer, owner, photoDetail, error }) {
  const p = photoDetail.photo;
  const comments = photoDetail.comments;
  const isOwner = viewer.id === owner.id;
  const base = `/hompy/${owner.username}`;

  const del = isOwner ? `
      <form method="post" action="${base}/photo/${p.id}/delete" class="js-confirm" data-confirm="삭제할까요?">
        <button type="submit" class="btn btn-del">삭제</button>
      </form>` : '';

  const list = comments.length
    ? comments.map((c) => {
        const canDelete = viewer.id === c.author_id || viewer.id === owner.id;
        const cdel = canDelete ? `
          <form method="post" action="${base}/photo/${p.id}/comment/${c.id}/delete" class="js-confirm" data-confirm="삭제할까요?">
            <button type="submit" class="btn btn-del">삭제</button>
          </form>` : '';
        return `
      <div class="comment-entry">
        <div class="comment-entry-head">
          <a class="comment-author" href="/hompy/${esc(c.author_username)}?tab=home">${esc(c.author_nickname)}</a>
          <span class="comment-date">${esc(formatKstDateTime(new Date(c.created_at)))}</span>
          ${cdel}
        </div>
        <div class="comment-body">${esc(c.body)}</div>
      </div>`;
      }).join('')
    : `<div class="comment-empty">아직 댓글이 없습니다</div>`;

  return `
<div class="tab-inner">
  <div class="section-head">사진첩 <span class="section-count"><a class="back-link" href="${base}?tab=photo">목록으로</a></span></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <div class="photo-detail">
    <div class="photo-big"><img src="/photos/${esc(p.file)}" alt="${esc(p.title)}"></div>
    <div class="photo-detail-head">
      <span class="photo-detail-title">${esc(p.title)}</span>
      <span class="photo-detail-day">${esc(formatKstDate(new Date(p.created_at)))}</span>
      ${del}
    </div>
  </div>
  <div class="comment-area">
    <div class="comment-bar">댓글 <span class="section-count">(${formatNumber(comments.length)}개)</span></div>
    <div class="comment-list">${list}</div>
    <form method="post" action="${base}/photo/${p.id}/comment" class="comment-form">
      <input type="text" name="body" maxlength="100" placeholder="댓글을 입력해 주세요 (100자 이내)" data-counter="comment-count" data-max="100">
      <span id="comment-count" class="count-label">0/100</span>
      <button type="submit" class="btn btn-primary">확인</button>
    </form>
  </div>
</div>`;
}

/* 게시판 탭 (목록) */
function tabBoard({ viewer, owner, board, error }) {
  const { entries, openId } = board;
  const isOwner = viewer.id === owner.id;
  const base = `/hompy/${owner.username}`;

  const writeForm = isOwner ? `
  <form method="post" action="${base}/board" class="write-form">
    <label class="write-label write-grow">제목<input type="text" name="title" maxlength="50" placeholder="제목 (50자 이내)"></label>
    <textarea name="body" rows="5" maxlength="3000" placeholder="내용 (3,000자 이내)" data-counter="board-count" data-max="3000"></textarea>
    <div class="write-foot">
      <span id="board-count" class="count-label">0/3000</span>
      <button type="submit" class="btn btn-primary">확인</button>
    </div>
  </form>` : '';

  const list = entries.length
    ? entries.map((e) => {
        const del = isOwner ? `
          <form method="post" action="${base}/board/${e.id}/delete" class="js-confirm" data-confirm="삭제할까요?">
            <button type="submit" class="btn btn-del">삭제</button>
          </form>` : '';
        return `
      <div class="board-row${openId === e.id ? ' board-row-open' : ''}">
        <span class="board-date">${esc(formatKstDate(new Date(e.created_at)))}</span>
        <a class="board-title" href="${base}?tab=board&amp;post=${e.id}">${esc(e.title)}</a>
        ${del}
      </div>`;
      }).join('')
    : `<div class="empty-box">게시판에 글이 없습니다</div>`;

  return `
<div class="tab-inner">
  <div class="section-head">게시판 <span class="section-count">(최근 ${formatNumber(entries.length)}개)</span></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  ${writeForm}
  <div class="board-list">${list}</div>
</div>`;
}

/* 게시판 상세 */
function tabBoardDetail({ viewer, owner, boardPost, error }) {
  const e = boardPost;
  const isOwner = viewer.id === owner.id;
  const base = `/hompy/${owner.username}`;

  const del = isOwner ? `
      <form method="post" action="${base}/board/${e.id}/delete" class="js-confirm" data-confirm="삭제할까요?">
        <button type="submit" class="btn btn-del">삭제</button>
      </form>` : '';

  return `
<div class="tab-inner">
  <div class="section-head">게시판 <span class="section-count"><a class="back-link" href="${base}?tab=board">목록으로</a></span></div>
  ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
  <div class="board-detail">
    <div class="board-detail-head">
      <span class="board-detail-title">${esc(e.title)}</span>
      <span class="board-detail-date">${esc(formatKstDateTime(new Date(e.created_at)))}</span>
      ${del}
    </div>
    <div class="board-detail-body">${esc(e.body)}</div>
  </div>
</div>`;
}

/* ---------------- 일촌 관리 페이지 (v3 §A) ---------------- */

function renderIlchon({ user, requests, ilchons, error }) {
  const requestList = requests.length
    ? requests.map((r) => `
      <div class="ilchon-req">
        <div class="ilchon-req-head">
          <a class="ilchon-req-author" href="/hompy/${esc(r.username)}?tab=home">${esc(r.nickname)}(${esc(r.username)})</a>
          <span class="ilchon-req-date">${esc(formatKstDateTime(new Date(r.created_at)))}</span>
        </div>
        <div class="ilchon-req-names"><span class="ilchon-name-tag">상대가 나를 부를 이름</span> <b>${esc(r.from_name)}</b> · <span class="ilchon-name-tag">내가 상대를 부를 이름</span> <b>${esc(r.to_name)}</b></div>
        ${r.message ? `<div class="ilchon-req-msg">${esc(r.message)}</div>` : ''}
        <div class="ilchon-req-actions">
          <form method="post" action="/ilchon/${r.id}/accept" class="inline-form">
            <button type="submit" class="btn btn-primary">수락</button>
          </form>
          <form method="post" action="/ilchon/${r.id}/reject" class="js-confirm inline-form" data-confirm="신청을 거절할까요?">
            <button type="submit" class="btn btn-del">거절</button>
          </form>
        </div>
      </div>`).join('')
    : `<div class="ilchon-empty">받은 일촌 신청이 없습니다</div>`;

  const ilchonList = ilchons.length
    ? ilchons.map((p) => `
      <div class="ilchon-row">
        <a class="ilchon-row-name" href="/hompy/${esc(p.username)}?tab=home">${esc(p.nickname)}(${esc(p.my_call_name)})</a>
        <span class="ilchon-row-date">${esc(formatKstDate(new Date(p.accepted_at)))} 맺음</span>
      </div>`).join('')
    : `<div class="ilchon-empty">아직 일촌이 없습니다</div>`;

  return pageShell('일촌 관리', `
<div class="center-wrap">
  <div class="panel ilchon-panel">
    <div class="logo-row small">${logoSvg(36)}<div class="logo-text small">일촌 관리</div></div>
    ${error ? `<div class="error-line">${esc(error)}</div>` : ''}
    <div class="ilchon-section">
      <div class="section-head">받은 신청 <span class="section-count">(${formatNumber(requests.length)}건)</span></div>
      <div class="ilchon-req-list">${requestList}</div>
    </div>
    <div class="ilchon-section">
      <div class="section-head">일촌 목록 <span class="section-count">(${formatNumber(ilchons.length)}명)</span></div>
      <div class="ilchon-list">${ilchonList}</div>
    </div>
    <div class="ilchon-foot"><a class="btn" href="/">메인으로</a></div>
  </div>
</div>`);
}

/* ---------------- 미니룸 (v4) ---------------- */

function itemArt(kind) {
  if (kind.startsWith('minimi-')) return MR_ART.minimiSvg(kind);
  return MR_ART.furnitureSvg(kind);
}

function sizeOfKind(kind) {
  return MR_ART.sizeOf(kind);
}

function roomItemHtml(it, index, opts = {}) {
  const { editable = false, selected = false } = opts;
  const size = sizeOfKind(it.kind);
  const cls = `room-item${editable ? ' room-item-editable' : ''}`;
  const flipAttr = it.flip ? ' data-flip="1"' : '';
  const selAttr = selected ? ' data-selected="1"' : '';
  const style = `left:${it.x}px;top:${it.y}px;width:${size.w}px;height:${size.h}px`;
  return `<div class="${cls}" data-item="${index}" data-kind="${esc(it.kind)}"${flipAttr}${selAttr} style="${style}">` +
    `<div class="room-art${it.flip ? ' flipped' : ''}">${itemArt(it.kind)}</div></div>`;
}

function roomBubbleHtml(room) {
  if (!room.message) return '';
  const anchor = room.items.find((it) => String(it.kind).startsWith('minimi-')) || room.items[0];
  let left = 6;
  let top = 4;
  if (anchor) {
    const size = sizeOfKind(anchor.kind);
    left = Math.max(6, Math.min(Math.round(anchor.x + size.w / 2 - 80), MR_ART.ROOM.w - 166));
    top = Math.max(4, anchor.y - 40);
  }
  return `<div class="room-bubble" data-message="${esc(room.message)}" style="left:${left}px;top:${top}px">${esc(room.message)}</div>`;
}

function visitorHtml(v, index) {
  const size = sizeOfKind(v.kind);
  const left = Math.min(300 + index * 56, MR_ART.ROOM.w - size.w - 4);
  const style = `left:${left}px;top:${MR_ART.ROOM.h - size.h - 6}px;width:${size.w}px;height:${size.h}px`;
  return `<div class="room-visitor" data-visitor="${esc(v.username)}" title="${esc(v.nickname)}" style="${style}">` +
    `<div class="room-art">${itemArt(v.kind)}</div><span class="visitor-name">${esc(v.nickname)}</span></div>`;
}

function renderRoom({ owner, room, visitors = [], editable = false, selected = -1 }) {
  const items = room.items.map((it, i) => roomItemHtml(it, i, { editable, selected: editable && i === selected })).join('\n');
  const vsList = visitors.length ? visitors : (Array.isArray(room.visitors) ? room.visitors : []);
  const vs = vsList.map((v, i) => visitorHtml(v, i)).join('\n');
  return `
<div class="room${editable ? ' room-edit' : ''}" data-room="${esc(owner.username)}" data-wall="${esc(room.wall)}" data-floor="${esc(room.floor)}">
  <div class="room-wall ${esc(room.wall)}"></div>
  <div class="room-floor ${esc(room.floor)}"></div>
  <div class="room-base"></div>
${items}
${vs}
${roomBubbleHtml(room)}
</div>`;
}

function renderMiniroomPage({ user, room, catalog: cat }) {
  const wallBtns = cat.walls.map((w) =>
    `<button type="button" class="mr-swatch wall-${esc(w.id)}" data-wall="${esc(w.id)}" title="${esc(w.name)}"><span>${esc(w.name)}</span></button>`).join('');
  const floorBtns = cat.floors.map((f) =>
    `<button type="button" class="mr-swatch floor-${esc(f.id)}" data-floor="${esc(f.id)}" title="${esc(f.name)}"><span>${esc(f.name)}</span></button>`).join('');
  const miniBtns = cat.minimis.map((m) =>
    `<button type="button" class="mr-swatch mr-art-box" data-minimi="${esc(m.kind)}" title="${esc(m.name)}"><span class="mr-mini-art">${itemArt(m.kind)}</span><span>${esc(m.name)}</span></button>`).join('');
  const furnBtns = cat.furniture.map((f) =>
    `<button type="button" class="mr-swatch mr-art-box" data-add="${esc(f.kind)}" title="${esc(f.name)}"><span class="mr-furn-art">${itemArt(f.kind)}</span><span>${esc(f.name)}</span></button>`).join('');

  const catalogJson = JSON.stringify(cat).replace(/</g, '\\u003c');
  const script = `<script>window.MR_CATALOG=${catalogJson};</script>` +
    `<script src="/miniroom-art.js"></script>` +
    `<script src="/miniroom.js"></script>`;

  const inner = `
<div class="mr-wrap">
  <div class="mr-head">
    <div class="mr-title">미니룸 꾸미기</div>
    <div class="mr-head-links"><a class="top-link" href="/hompy/${esc(user.username)}">내 미니홈피</a><a class="top-link" href="/">메인</a></div>
  </div>
  <div class="mr-main">
    <div class="mr-room-col">
      <div class="mr-fit" id="mr-fit">
        <div class="mr-scaler" id="mr-scaler">
${renderRoom({ owner: user, room, editable: true })}
        </div>
      </div>
      <div class="mr-msg-row">
        <input type="text" class="mr-msg" id="mr-message" name="message" maxlength="40" placeholder="메시지 (0~40자)" value="${esc(room.message)}">
        <span class="mr-status" data-status>저장 안 됨</span>
      </div>
      <div class="mr-acts">
        <button type="button" class="btn btn-small" data-act="front">앞으로</button>
        <button type="button" class="btn btn-small" data-act="back">뒤로</button>
        <button type="button" class="btn btn-small" data-act="flip">좌우 뒤집기</button>
        <button type="button" class="btn btn-small" data-act="remove">빼기</button>
        <button type="button" class="btn btn-small" data-act="undo">되돌리기</button>
        <button type="button" class="btn btn-small" data-act="redo">다시 실행</button>
        <button type="button" class="btn btn-primary btn-small" data-act="save">저장</button>
        <button type="button" class="btn btn-small" data-act="cancel">취소</button>
      </div>
    </div>
    <div class="mr-side">
      <div class="mr-pick">
        <div class="mr-pick-title">벽지</div>
        <div class="mr-pick-grid">${wallBtns}</div>
      </div>
      <div class="mr-pick">
        <div class="mr-pick-title">바닥</div>
        <div class="mr-pick-grid">${floorBtns}</div>
      </div>
      <div class="mr-pick">
        <div class="mr-pick-title">미니미</div>
        <div class="mr-pick-grid">${miniBtns}</div>
      </div>
      <div class="mr-pick">
        <div class="mr-pick-title">가구 (최대 20개)</div>
        <div class="mr-pick-grid">${furnBtns}</div>
      </div>
    </div>
  </div>
</div>`;
  return pageShell('미니룸 꾸미기 — 짭이월드', inner, { script });
}

/* ---------------- 오류 페이지 ---------------- */

function renderError(status, message) {
  return pageShell('짭이월드', `
<div class="center-wrap">
  <div class="panel error-panel">
    <div class="logo-row small">${logoSvg(36)}<div class="logo-text small">짭이월드</div></div>
    <h1 class="panel-title">${status}</h1>
    <p class="error-msg">${esc(message)}</p>
    <a class="btn" href="/">메인으로</a>
  </div>
</div>`);
}

module.exports = {
  TABS,
  TAB_KEYS,
  normalizeTab,
  avatarSvg,
  logoSvg,
  renderMain,
  renderSignup,
  renderHompy,
  renderIlchon,
  renderRoom,
  renderMiniroomPage,
  renderError,
};