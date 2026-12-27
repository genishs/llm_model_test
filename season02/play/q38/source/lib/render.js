'use strict';

// 사용자 입력은 항상 escape. HTML 로 해석되지 않게 한다.
function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 줄바꿈 유지 (escape 후)
function nl2br(s) {
  return escapeHtml(s).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
}

// 천 단위 쉼표
function comma(n) {
  return Number(n || 0).toLocaleString('en-US');
}

// 한국 시간 YYYY.MM.DD
function seoulDateStr(d = new Date()) {
  const dt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(d);
  const y = dt.find(p => p.type === 'year').value;
  const mo = dt.find(p => p.type === 'month').value;
  const day = dt.find(p => p.type === 'day').value;
  return `${y}.${mo}.${dday(day)}`;
}
function dday(s) { return s; }

// 한국 시간 YYYY.MM.DD HH:mm
function seoulDateTimeStr(d = new Date()) {
  const date = seoulDateStr(d);
  const dt = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(d);
  const h = dt.find(p => p.type === 'hour').value;
  const m = dt.find(p => p.type === 'minute').value;
  return `${date} ${h === '24' ? '00' : h}:${m}`;
}

// ---------- 메인 페이지 레이아웃 ----------
function mainLayout(opts) {
  const { user, body, page = '', ilchonPending = 0 } = opts;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>짭이월드${page ? ' - ' + page : ''}</title>
<link rel="stylesheet" href="/public/style.css">
</head>
<body class="main-bg">
  <div class="main-wrap">
    <div class="main-header">
      <div class="logo">
        ${logoSvg()}
        <span class="logo-text">짭이월드</span>
      </div>
      <div class="header-right">
        ${user
          ? `<span class="hello">안녕하세요, <b>${escapeHtml(user.nickname)}</b> 님</span>
              <a class="btn btn-orange" href="#" id="openMyHompy" data-hompy="/hompy/${escapeHtml(user.username)}">내 미니홈피 열기</a>
              <a class="btn ic-main-link" href="/ilchon">일촌 관리${ilchonPending ? ` <span class="ic-pending-badge">${ilchonPending}</span>` : ''}</a>
              <a class="btn" href="/logout">로그아웃</a>`
          : `<a class="btn" href="/signup">회원가입</a>`}
      </div>
    </div>
    <div class="main-body">
      ${body}
    </div>
    <div class="main-footer">짭이월드 &middot; 비상업적 시험용 오마주 &middot; 2000년대 미니홈피 스타일</div>
  </div>
  <script src="/public/main.js"></script>
</body>
</html>`;
}

function logoSvg() {
  return `<svg class="logo-svg" viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
    <defs>
      <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7ec8f0"/>
        <stop offset="1" stop-color="#4a9fd6"/>
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="42" height="42" rx="10" fill="url(#lg)"/>
    <circle cx="17" cy="20" r="3.2" fill="#fff"/>
    <circle cx="31" cy="20" r="3.2" fill="#fff"/>
    <path d="M14 28 Q24 37 34 28" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="40" cy="9" r="6" fill="#ff9a3c"/>
    <path d="M38 9 l4 0 M40 7 l0 4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}

// ---------- 일촌 버튼 (홈피 좌측) ----------
function ilchonButton(owner, user, st) {
  if (!user || user.id === owner.id) return '';
  const uname = escapeHtml(owner.username);
  if (st && st.state === 'friends') {
    return `<div class="ic-btn-wrap">
      <span class="ic-btn ic-btn-friend" title="이미 일촌이에요">일촌 · ${escapeHtml(st.name)}</span>
      <a class="ic-manage-link" href="/ilchon">일촌 관리</a>
    </div>`;
  }
  if (st && st.state === 'pending_out') {
    return `<div class="ic-btn-wrap">
      <span class="ic-btn ic-btn-pending">신청 중</span>
      <a class="ic-manage-link" href="/ilchon">일촌 관리</a>
    </div>`;
  }
  if (st && st.state === 'pending_in') {
    return `<div class="ic-btn-wrap">
      <span class="ic-btn ic-btn-pending">상대의 신청 대기</span>
      <a class="ic-manage-link" href="/ilchon">일촌 관리</a>
    </div>`;
  }
  // none: 신청 버튼 + 모달
  return `<div class="ic-btn-wrap">
    <button type="button" class="ic-btn ic-btn-add" id="icAddBtn">일촌 맺기</button>
    <a class="ic-manage-link" href="/ilchon">일촌 관리</a>
    <div class="ic-modal" id="icModal" hidden>
      <div class="ic-modal-card">
        <div class="ic-modal-head">
          <span>일촌 신청</span>
          <button type="button" class="ic-modal-close" id="icModalClose">&times;</button>
        </div>
        <form method="post" action="/hompy/${uname}/ilchon/request" class="ic-form">
          <label>메시지 <small>(0~100자)</small>
            <textarea name="message" maxlength="100" rows="3" placeholder="인사를 남겨보세요"></textarea>
          </label>
          <label>내가 상대를 부를 이름 <small>(1~10자)</small>
            <input type="text" name="my_name" maxlength="10" required>
          </label>
          <label>상대가 나를 부를 이름 <small>(1~10자)</small>
            <input type="text" name="their_name" maxlength="10" required>
          </label>
          <div class="ic-form-foot">
            <button type="submit" class="btn btn-orange">신청</button>
            <button type="button" class="btn" id="icModalCancel">취소</button>
          </div>
        </form>
      </div>
    </div>
  </div>`;
}

// ---------- 미니홈피 창 레이아웃 (900x600) ----------
function hompyLayout(opts) {
  const { user, owner, tab, counts, content, profile, tabs, ilchon } = opts;
  const active = tab;
  const tabList = [
    { id: 'home', label: '홈' },
    { id: 'profile', label: '프로필' },
    { id: 'diary', label: '다이어리' },
    { id: 'photo', label: '사진첩' },
    { id: 'guestbook', label: '방명록' },
    { id: 'board', label: '게시판' }
  ];
  const tabHtml = tabList.map(t =>
    `<a class="h-tab ${t.id === active ? 'active' : ''}" href="/hompy/${escapeHtml(owner.username)}?tab=${t.id}">${t.label}</a>`
  ).join('\n');

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(owner.title)}</title>
<link rel="stylesheet" href="/public/style.css">
</head>
<body class="hompy-bg">
  <div class="hompy-window" id="hompyWindow">
    <div class="hompy-top">
      <div class="top-counts">
        <span class="c">TODAY <b>${comma(counts.today)}</b></span>
        <span class="sep">|</span>
        <span class="c">TOTAL <b>${comma(counts.total)}</b></span>
      </div>
      <div class="top-title">${escapeHtml(owner.title)}</div>
    </div>
    <div class="hompy-body">
      <div class="hompy-left">
        <div class="profile-frame">${profileSvg(profile.mood)}</div>
        <div class="mood-line">
          <span class="mood-label">TODAY IS</span>
          <span class="mood-name">${escapeHtml(profile.mood)}</span>
          ${profile.mood_text ? `<span class="mood-text">· ${escapeHtml(profile.mood_text)}</span>` : ''}
        </div>
        <div class="profile-text">${nl2br(profile.profile_text)}</div>
        <div class="nickname">${escapeHtml(owner.nickname)}</div>
        ${ilchonButton(owner, user, ilchon)}
      </div>
      <div class="hompy-content" id="tabContent">
        ${content}
      </div>
      <div class="hompy-tabs">
        ${tabHtml}
      </div>
    </div>
  </div>
  ${tab === 'guestbook' ? '<script src="/public/guestbook.js"></script>' : (tab === 'diary' || tab === 'photo' || tab === 'board') ? '<script src="/public/hompy.js"></script>' : ''}
  <script src="/public/ilchon.js"></script>
</body>
</html>`;
}

// 기본 프로필 그림: 기분별로 색만 바꾸는 단순한 얼굴 SVG
function profileSvg(mood) {
  const palette = {
    '행복': { bg: '#fff3d6', cheek: '#ffc2a0' },
    '설렘': { bg: '#ffe0ea', cheek: '#ff9fb8' },
    '졸림': { bg: '#e0eaff', cheek: '#b9c6f0' },
    '평온': { bg: '#e4f5ea', cheek: '#bfe3c9' },
    '슬픔': { bg: '#e8eef5', cheek: '#c4d0dd' }
  };
  const p = palette[mood] || palette['평온'];
  return `<svg viewBox="0 0 160 160" width="100%" height="100%" aria-hidden="true">
    <rect x="0" y="0" width="160" height="160" fill="${p.bg}"/>
    <circle cx="80" cy="86" r="46" fill="#ffe3c2"/>
    <path d="M34 86 Q34 30 80 30 Q126 30 126 86 Q126 64 80 60 Q34 64 34 86 Z" fill="#6b4a2f"/>
    <circle cx="64" cy="84" r="6" fill="#3a2a1c"/>
    <circle cx="96" cy="84" r="6" fill="#3a2a1c"/>
    <circle cx="64" cy="82" r="2" fill="#fff"/>
    <circle cx="96" cy="82" r="2" fill="#fff"/>
    <ellipse cx="52" cy="98" rx="8" ry="5" fill="${p.cheek}"/>
    <ellipse cx="108" cy="98" rx="8" ry="5" fill="${p.cheek}"/>
    ${moodFace(mood)}
  </svg>`;
}

function moodFace(mood) {
  switch (mood) {
    case '행복':
      return `<path d="M62 100 Q80 116 98 100" stroke="#b5651d" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case '설렘':
      return `<path d="M64 102 Q80 112 96 102" stroke="#b5651d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M92 96 q6 4 0 8 q-6 -4 0 -8" fill="#ff7fa8"/>`;
    case '졸림':
      return `<path d="M58 84 q6 4 12 0" stroke="#3a2a1c" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M90 84 q6 4 12 0" stroke="#3a2a1c" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M70 104 q10 4 20 0" stroke="#b5651d" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case '슬픔':
      return `<path d="M64 108 Q80 96 96 108" stroke="#b5651d" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    default:
      return `<path d="M68 104 Q80 110 92 104" stroke="#b5651d" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
}

module.exports = {
  escapeHtml, nl2br, comma, seoulDateStr, seoulDateTimeStr,
  mainLayout, hompyLayout, logoSvg, profileSvg
};
