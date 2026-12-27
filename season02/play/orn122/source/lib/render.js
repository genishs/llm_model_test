'use strict';

const util = require('./util');
const db = require('./db');
const content = require('./content');
const ilchon = require('./ilchon');

const FONT = `'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif`;

function styleCss() {
  return `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: ${FONT}; font-size: 12px; color: #33404a; background: #cfeaff; }
a { color: #2f80c4; text-decoration: none; }
a:hover { text-decoration: underline; }
img, svg { display: block; }
button { font-family: inherit; }

/* ---------- shared chrome ---------- */
.wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
.card { background: #fff; border-radius: 16px; border: 1px solid #9cc3d5; box-shadow: 0 8px 24px rgba(60,120,160,.22); }
.brand { font-size: 30px; font-weight: bold; color: #2f80c4; letter-spacing: -1px; }
.brand .z { color: #f2911b; }
.brand-sub { color: #7fa3bd; font-size: 12px; font-weight: normal; }
.field { margin-bottom: 12px; }
.field label { display: block; font-size: 11px; color: #6a7a88; margin-bottom: 4px; }
.input { width: 100%; height: 34px; border: 1px solid #9cc3d5; border-radius: 8px; padding: 0 10px; font-size: 13px; }
.btn { display: inline-block; height: 32px; line-height: 30px; font-size: 12px; font-family: inherit; padding: 0 16px;
  border: 1px solid #9cc3d5; border-radius: 8px; background: #f2f8fc; color: #2f6ea8; cursor: pointer; }
.btn:hover { background: #e1f0fb; }
.btn-primary { background: #f2911b; border-color: #d9790c; color: #fff; }
.btn-primary:hover { background: #e0820f; }
.btn-small { height: 24px; line-height: 22px; padding: 0 10px; font-size: 11px; }
.link-row { margin-top: 14px; font-size: 12px; text-align: center; }
.msg { font-size: 12px; margin: 8px 0; min-height: 16px; }
.msg.err { color: #c0392b; }
.msg.ok { color: #2f80c4; }

/* ---------- main page ---------- */
.main-card { width: 380px; padding: 30px 34px; }
.logo-row { display: flex; align-items: center; gap: 12px; margin-bottom: 6px; }
.greet { font-size: 15px; color: #33404a; margin: 4px 0 16px; }
.greet b { color: #f2911b; }
.main-actions { display: flex; gap: 10px; align-items: center; margin-top: 8px; }
.hint { font-size: 11px; color: #9aa8b4; margin-top: 18px; text-align: center; }

/* ---------- 일촌 / visibility ---------- */
.btn-small { height: 24px; line-height: 22px; padding: 0 10px; font-size: 11px; }
.badge { display: inline-block; padding: 1px 7px; border-radius: 10px; font-size: 10px; color: #fff; background: #9aa8b4; }
.badge-전체 { background: #2f80c4; }
.badge-일촌 { background: #2a9d8f; }
.badge-비공개 { background: #c0392b; }
.ilchon-link { display: inline-block; margin: 0 6px; font-size: 12px; color: #2f80c4; cursor: pointer; }
.ilchon-count { display: inline-block; min-width: 16px; text-align: center; padding: 0 5px; border-radius: 10px; background: #f2911b; color: #fff; font-size: 10px; margin-left: 4px; }
.ilchon-form { margin-top: 6px; padding: 8px; border: 1px dashed #9cc3d5; border-radius: 8px; background: #f6fbff; }
.ilchon-form .ilchon-row { display: flex; gap: 6px; margin-bottom: 6px; }
.ilchon-form input { flex: 1 1 auto; height: 26px; border: 1px solid #9cc3d5; border-radius: 6px; padding: 0 8px; font-size: 11px; }
.ilchon-state { display: inline-block; padding: 3px 10px; border-radius: 12px; background: #e1f0fb; color: #2f6ea8; font-size: 11px; }
.ilchon-state.applied { background: #fff3e0; color: #d9822b; }
.ilchon-manage { width: 680px; padding: 24px 30px; }
.ilchon-section-title { font-size: 13px; font-weight: bold; color: #2f80c4; margin: 16px 0 6px; border-bottom: 1px solid #e3edf4; padding-bottom: 4px; }
.ilchon-req-msg { font-size: 11px; color: #556; margin-top: 2px; }
.ilchon-req-meta { font-size: 10px; color: #9aa8b4; margin-top: 2px; }
.ilchon-req-item, .ilchon-friend-item { display: flex; align-items: center; gap: 10px; padding: 10px; border-bottom: 1px solid #e3edf4; }
.ilchon-req-actions { margin-left: auto; display: flex; gap: 6px; }
.visibility-badge { margin-left: 6px; }

/* ---------- hompy window ---------- */
.hompy-bg { min-height: 100vh; background: linear-gradient(160deg, #bfe3f5 0%, #9ecde8 100%); padding: 20px; align-items: flex-start; }
.hompy-scroll { display: flex; align-items: flex-start; justify-content: center; }
.hompy-win { width: 900px; height: 600px; background: #fff; border-radius: 14px; border: 1px solid #8fbdd6;
  box-shadow: 0 12px 32px rgba(50,110,150,.32); overflow: hidden; display: flex; flex-direction: column; }
.hompy-top { height: 46px; flex: 0 0 46px; display: flex; align-items: center; justify-content: space-between;
  padding: 0 16px; background: linear-gradient(180deg, #eaf6fd 0%, #d6ecfa 100%); border-bottom: 1px solid #b4d8ee; }
.hompy-visit { font-size: 12px; color: #2f80c4; font-weight: bold; }
.hompy-visit b { color: #f2911b; }
.hompy-top-title { font-size: 14px; font-weight: bold; color: #33404a; }
.hompy-open { font-size: 11px; color: #6a7a88; }
.hompy-body { flex: 1 1 auto; display: flex; min-height: 0; }
.hompy-profile { width: 190px; flex: 0 0 190px; padding: 12px 12px 16px; border-right: 1px dashed #c3d8e8;
  background: #f6fbff; display: flex; flex-direction: column; gap: 7px; }
.hompy-content { flex: 1 1 auto; min-width: 0; padding: 14px 16px; overflow: auto; }
.hompy-tabs { width: 70px; flex: 0 0 70px; display: flex; flex-direction: column; background: #eaf3fa; border-left: 1px solid #c3d8e8; }
.tab { flex: 1 1 0; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #5a7a92;
  border-bottom: 1px solid #d3e4f0; background: #eaf3fa; }
.tab:last-child { border-bottom: none; }
.tab.active { color: #fff; background: #2f80c4; border-bottom: 1px solid #2f80c4; box-shadow: inset 3px 0 0 #f2911b; }
.tab:hover:not(.active) { background: #dcecf8; }

.frame { border: 2px solid #c3d8e8; border-radius: 8px; background: #fff; padding: 4px; display: inline-block; }
.frame svg { border-radius: 4px; }
.mood-label { font-size: 9px; letter-spacing: 1.5px; color: #9aa8b4; }
.mood-word { font-size: 15px; font-weight: bold; color: #f2911b; }
.mood-sentence { font-size: 11px; color: #6a7a88; line-height: 1.4; }
.profile-text { font-size: 12px; color: #444; line-height: 1.55; display: -webkit-box;
  -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.profile-nick { font-size: 14px; font-weight: bold; color: #2f80c4; }

/* ---------- home grid ---------- */
.home-grid { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 12px; height: 100%; }
.cell { border: 1px dashed #c3d8e8; border-radius: 10px; background: #fbfdff; padding: 10px 12px; overflow: hidden;
  display: flex; flex-direction: column; min-height: 0; }
.cell-title { font-size: 12px; font-weight: bold; color: #2f80c4; margin-bottom: 6px; padding-bottom: 5px;
  border-bottom: 1px dotted #d3e0ea; flex: 0 0 auto; }
.cell-list { flex: 1 1 auto; overflow: hidden; }
.cell-item { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; padding: 2px 0; }
.cell-item .txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: #556; }
.cell-item a { font-size: 11px; color: #2f80c4; }
.cell-item .dt { font-size: 10px; color: #aab4bd; flex: 0 0 auto; }
.cell-empty { font-size: 11px; color: #aab4bd; text-align: center; margin: auto 0; }

/* ---------- guestbook ---------- */
.gb-head { font-size: 13px; font-weight: bold; color: #2f80c4; margin-bottom: 8px; }
.gb-form textarea { width: 100%; height: 84px; border: 1px solid #9cc3d5; border-radius: 8px; padding: 8px 10px;
  font-family: inherit; font-size: 12px; line-height: 1.5; resize: vertical; }
.gb-count { font-size: 11px; color: #888; text-align: right; margin: 4px 0; }
.gb-list { margin-top: 12px; }
.gb-item { border: 1px dashed #c3d8e8; border-radius: 10px; padding: 9px 12px; margin-bottom: 10px; background: #fbfdff; }
.gb-head-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11px; color: #888; }
.gb-no { color: #2f80c4; font-weight: bold; }
.gb-author { color: #2f80c4; }
.gb-body { font-size: 12px; color: #333; white-space: pre-wrap; word-break: break-word; line-height: 1.6; margin: 5px 0; }
.pagination { display: flex; gap: 6px; justify-content: center; margin-top: 14px; align-items: center; }
.pagination a, .pagination span { display: inline-block; min-width: 26px; height: 26px; line-height: 26px; text-align: center;
  border: 1px solid #9cc3d5; border-radius: 6px; font-size: 11px; color: #2f6ea8; padding: 0 4px; }
.pagination a:hover { background: #eaf3fa; }
.pagination .pg-cur { background: #2f80c4; color: #fff; border-color: #2f80c4; }
.pagination .pg-ell { border: none; color: #aab4bd; }

/* ---------- profile tab ---------- */
.profile-card { max-width: 520px; }
.profile-big { display: flex; gap: 16px; align-items: center; margin-bottom: 12px; }
.profile-big .frame { flex: 0 0 auto; }
.profile-nick-big { font-size: 18px; font-weight: bold; color: #2f80c4; }
.profile-nick-id { font-size: 12px; color: #888; }
.profile-meta { border: 1px dashed #c3d8e8; border-radius: 10px; padding: 12px 14px; background: #fbfdff; }
.profile-meta div { font-size: 12px; margin: 6px 0; line-height: 1.6; }
.profile-meta .k { color: #7fa3bd; display: inline-block; width: 84px; }
.profile-meta .v { color: #33404a; white-space: pre-wrap; word-break: break-word; }

/* ---------- coming soon ---------- */
.soon { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%;
  color: #9aa8b4; gap: 10px; }
.soon .box { border: 1px dashed #c3d8e8; border-radius: 12px; padding: 26px 40px; background: #fbfdff; font-size: 14px; color: #7fa3bd; }

/* ---------- signup ---------- */
.signup-card { width: 400px; padding: 26px 30px; }
.signup-card h2 { margin: 0 0 4px; font-size: 16px; color: #33404a; }
.signup-card .sub { color: #888; font-size: 11px; margin-bottom: 16px; }
.rules { font-size: 11px; color: #888; background: #f4f9fd; border-radius: 8px; padding: 8px 10px; margin-bottom: 14px; line-height: 1.6; }

/* ---------- content panels ---------- */
.content-form { background: #fff; border-radius: 8px; padding: 10px; margin-bottom: 12px; border: 1px solid #f2e6d8; }
.cf-title { width: 100%; padding: 7px 9px; margin-bottom: 8px; border: 1px solid #e4d6c7; border-radius: 6px; box-sizing: border-box; }
.cf-body { width: 100%; height: 96px; padding: 8px 9px; margin-bottom: 8px; border: 1px solid #e4d6c7; border-radius: 6px; box-sizing: border-box; resize: vertical; }
.cf-foot { display: flex; align-items: center; gap: 8px; }
.cf-foot input[type="date"] { padding: 6px 8px; border: 1px solid #e4d6c7; border-radius: 6px; }
.content-list { display: flex; flex-direction: column; gap: 10px; }
.diary-item { background: #fff; border-radius: 8px; padding: 10px; border: 1px solid #f2e6d8; }
.diary-item-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 6px; }
.diary-item-head a { font-weight: 600; color: #4a3925; text-decoration: none; font-size: 14px; }
.diary-item-head a:hover { text-decoration: underline; }
.diary-date { color: #ab9a86; font-size: 11px; white-space: nowrap; }
.diary-item-body { color: #4a3925; font-size: 13px; line-height: 1.7; white-space: pre-wrap; word-break: break-word; }
.photo-grid { display: flex; flex-wrap: wrap; gap: 10px; }
.photo-cell { background: #fff; border-radius: 8px; padding: 8px; border: 1px solid #f2e6d8; width: 100px; text-align: center; }
.photo-cell img { width: 100%; height: 100px; object-fit: cover; border-radius: 5px; }
.photo-cap { font-size: 11px; color: #5d4b38; margin-top: 4px; word-break: break-word; }
.photo-detail { text-align: center; }
.photo-detail img { max-width: 100%; max-height: 360px; border-radius: 8px; }
.back-link { display: inline-block; margin-bottom: 10px; color: #8a7865; text-decoration: none; font-size: 12px; }
.back-link:hover { text-decoration: underline; }
.diary-detail-title { font-size: 17px; font-weight: 700; color: #4a3925; margin-bottom: 4px; }
.diary-detail-date { color: #ab9a86; font-size: 12px; margin-bottom: 10px; }
.diary-detail-body { color: #4a3925; font-size: 13px; line-height: 1.8; white-space: pre-wrap; word-break: break-word; }
`;
}

// ---------- SVG art (all drawn by hand; no external assets) ----------

function logoSvg(size = 60) {
  return `
  <svg width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="짭이월드 로고">
    <defs>
      <radialGradient id="globe" cx="42%" cy="38%" r="70%">
        <stop offset="0%" stop-color="#a9e0ff"/>
        <stop offset="100%" stop-color="#5aa9e0"/>
      </radialGradient>
    </defs>
    <circle cx="60" cy="64" r="47" fill="url(#globe)" stroke="#2f80c4" stroke-width="3"/>
    <path d="M13 64 H107" stroke="#3f9ad6" stroke-width="2" opacity="0.7"/>
    <path d="M60 17 Q44 64 60 111 Q76 64 60 17 Z" fill="#7fc4ee" opacity="0.6"/>
    <path d="M16 50 Q60 30 104 50" fill="none" stroke="#bfe6ff" stroke-width="4" opacity="0.8"/>
    <circle cx="46" cy="62" r="6.5" fill="#2b2b2b"/>
    <circle cx="74" cy="62" r="6.5" fill="#2b2b2b"/>
    <circle cx="48" cy="60" r="2" fill="#fff"/>
    <circle cx="76" cy="60" r="2" fill="#fff"/>
    <path d="M46 80 Q60 94 74 80" fill="none" stroke="#2b2b2b" stroke-width="3" stroke-linecap="round"/>
    <circle cx="34" cy="76" r="7" fill="#ff9d9d" opacity="0.5"/>
    <circle cx="86" cy="76" r="7" fill="#ff9d9d" opacity="0.5"/>
    <path d="M60 10 L60 2 L70 8 Z" fill="#f2911b"/>
    <circle cx="60" cy="4" r="4" fill="#ff6b6b"/>
  </svg>`;
}

function avatarSvg(size = 140) {
  return `
  <svg width="${size}" height="${size}" viewBox="0 0 160 160" role="img" aria-label="기본 프로필 그림">
    <rect x="2" y="2" width="156" height="156" rx="16" fill="#ffe9c7"/>
    <circle cx="80" cy="86" r="52" fill="#fff2d8" stroke="#e0b483" stroke-width="3"/>
    <path d="M32 74 Q80 20 128 74 Q130 40 80 34 Q30 40 32 74 Z" fill="#6b4a3a"/>
    <path d="M32 74 Q24 96 34 118 Q30 78 44 66 Z" fill="#5c3f31"/>
    <path d="M128 74 Q136 96 126 118 Q130 78 116 66 Z" fill="#5c3f31"/>
    <circle cx="62" cy="88" r="6" fill="#3a3a3a"/>
    <circle cx="98" cy="88" r="6" fill="#3a3a3a"/>
    <circle cx="64" cy="86" r="2" fill="#fff"/>
    <circle cx="100" cy="86" r="2" fill="#fff"/>
    <circle cx="50" cy="104" r="8.5" fill="#ff9e9e" opacity="0.5"/>
    <circle cx="110" cy="104" r="8.5" fill="#ff9e9e" opacity="0.5"/>
    <path d="M66 108 Q80 122 94 108" fill="none" stroke="#c9604a" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function heartSvg() {
  return `<svg width="12" height="12" viewBox="0 0 16 16"><path d="M8 14 S1 9 1 4.5 A3 3 0 0 1 8 4 A3 3 0 0 1 15 4.5 C15 9 8 14 8 14 Z" fill="#f2911b"/></svg>`;
}

// ---------- page shell -----------------------------------------------------

function pageDocument({ title, body, extraHead = '' }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${title}</title>
<style>${styleCss()}</style>
${extraHead}
</head>
<body>${body}</body>
</html>`;
}

// ---------- main page ------------------------------------------------------

function renderMain({ user, error, info, ilchonCount }) {
  if (user) {
    const cntBadge = ilchonCount > 0
      ? `<span class="ilchon-count">${ilchonCount}</span>`
      : '';
    const body = `
    <div class="wrap hompy-bg" style="align-items:center;">
      <div class="card main-card">
        <div class="logo-row">${logoSvg(52)}<div><div class="brand">짭이<small class="z">월드</small></div></div></div>
        <div class="greet">${util.escapeHtml(user.nickname)}님, <b>안녕하세요!</b></div>
        <div class="main-actions">
          <button type="button" class="btn btn-primary" onclick="openHompy()">내 미니홈피 열기</button>
          <button type="button" class="btn" onclick="doLogout()">로그아웃</button>
        </div>
        <div class="main-actions" style="margin-top:14px;">
          <a class="ilchon-link" href="/ilchon">일촌 관리${cntBadge}</a>
          <a class="ilchon-link" href="/signup">회원가입</a>
        </div>
        <div class="hint">미니홈피는 900 x 600 팝업 창으로 열립니다.<br>막힐 경우 같은 탭으로 이동합니다.</div>
      </div>
    </div>
    <script>
      function openHompy(){
        var w = window.open('/hompy/${user.id}?tab=home', 'zzaliHompy',
          'width=900,height=600,menubar=no,toolbar=no,location=no,status=no,resizable=yes');
        if (!w || w.closed) { location.href = '/hompy/${user.id}?tab=home'; }
      }
      function doLogout(){ var f=document.createElement('form'); f.method='POST'; f.action='/logout';
        var b=document.createElement('input'); b.name='csrf'; f.appendChild(b); f.submit(); }
    </script>`;
    return pageDocument({ title: '짭이월드', body });
  }

  const msg = error
    ? `<div class="msg err">${util.escapeHtml(error)}</div>`
    : info
      ? `<div class="msg ok">${util.escapeHtml(info)}</div>`
      : '';
  const body = `
  <div class="wrap">
    <div class="card main-card">
      <div class="logo-row">${logoSvg(56)}<div><div class="brand">짭이<small class="z">월드</small></div><div class="brand-sub">내 마음의 미니홈피</div></div></div>
      ${msg}
      <form method="POST" action="/login" style="margin-top:16px;">
        <div class="field"><label for="id">아이디</label><input class="input" id="id" name="id" autocomplete="username" required /></div>
        <div class="field"><label for="password">비밀번호</label><input class="input" type="password" id="password" name="password" autocomplete="current-password" required /></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">로그인</button>
      </form>
      <div class="link-row">아직 회원이 아니신가요? <a href="/signup">회원가입</a></div>
      <div class="hint">2000년대 미니홈피를 오마주한 데모 서비스</div>
    </div>
  </div>`;
  return pageDocument({ title: '짭이월드 - 로그인', body });
}

// ---------- signup page ----------------------------------------------------

function renderSignup({ error }) {
  const msg = error ? `<div class="msg err">${util.escapeHtml(error)}</div>` : '';
  const body = `
  <div class="wrap">
    <div class="card signup-card">
      <div class="logo-row">${logoSvg(40)}<div class="brand">짭이<small class="z">월드</small></div></div>
      ${msg}
      <h2>새 계정 만들기</h2>
      <div class="sub">미니홈피를 열고 싶다면 여기에서 가입하세요.</div>
      <div class="rules">
        아이디: 소문자·숫자·밑줄 4~16자 / 비밀번호: 8자 이상, 영문과 숫자 각 1개 이상 / 닉네임: 2~10자
      </div>
      <form method="POST" action="/signup">
        <div class="field"><label for="id">아이디</label><input class="input" id="id" name="id" autocomplete="username" required /></div>
        <div class="field"><label for="password">비밀번호</label><input class="input" type="password" id="password" name="password" autocomplete="new-password" required /></div>
        <div class="field"><label for="confirm">비밀번호 확인</label><input class="input" type="password" id="confirm" name="confirm" autocomplete="new-password" required /></div>
        <div class="field"><label for="nickname">닉네임</label><input class="input" id="nickname" name="nickname" autocomplete="nickname" required /></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">가입하기</button>
      </form>
      <div class="link-row"><a href="/">로그인 화면으로</a></div>
    </div>
  </div>`;
  return pageDocument({ title: '짭이월드 - 회원가입', body });
}

// ---------- hompy content panels -------------------------------------------

function renderComingSoon(label) {
  return `
  <div class="soon">
    <div class="box">${label} — 준비 중입니다</div>
    <div style="font-size:11px;">곧 들어올릴게요. 조금만 기다려 주세요!</div>
  </div>`;
}

function renderProfilePanel(profile) {
  return `
  <div class="profile-card">
    <div class="profile-big">
      <span class="frame">${avatarSvg(110)}</span>
      <div>
        <div class="profile-nick-big">${util.escapeHtml(profile.nickname)}</div>
        <div class="profile-nick-id">@${util.escapeHtml(profile.id)}</div>
      </div>
    </div>
    <div class="profile-meta">
      <div><span class="k">아이디</span><span class="v">${util.escapeHtml(profile.id)}</span></div>
      <div><span class="k">닉네임</span><span class="v">${util.escapeHtml(profile.nickname)}</span></div>
      <div><span class="k">가입일</span><span class="v">${util.escapeHtml(profile.created_at)}</span></div>
      <div><span class="k">오늘의 기분</span><span class="v">${util.escapeHtml(profile.mood)} · ${util.escapeHtml(profile.mood_text)}</span></div>
      <div><span class="k">프로필</span><span class="v">${util.escapeHtml(profile.profile_text)}</span></div>
    </div>
  </div>`;
}

function renderHomePanel(profile, viewerId) {
  const rec = content.recent(profile.id, viewerId);
  const gbrs = db
    .getDb()
    .prepare('SELECT content, created_at FROM guestbook WHERE hompy_id = ? ORDER BY id DESC LIMIT 3')
    .all(profile.id);

  const cellItem = (row) => `<div class="cell-item"><a class="txt" href="${row.href}">${util.escapeHtml(row.txt)}</a><span class="dt">${util.escapeHtml(row.date)}</span></div>`;
  const cellRows = (title, rows, empty) => `
    <div class="cell">
      <div class="cell-title">${title}</div>
      <div class="cell-list">${rows.length ? rows.map(cellItem).join('') : `<div class="cell-empty">${empty}</div>`}</div>
    </div>`;

  const diaryRows = rec.diary.map((r) => ({ txt: r.title, date: r.post_date, href: `/hompy/${util.escapeHtml(profile.id)}?tab=diary&diary_id=${r.id}` }));
  const photoRows = rec.photo.map((r) => ({ txt: r.title, date: r.created_at, href: `/hompy/${util.escapeHtml(profile.id)}?tab=photo&photo_id=${r.id}` }));
  const boardRows = rec.board.map((r) => ({ txt: r.title, date: r.created_at, href: `/hompy/${util.escapeHtml(profile.id)}?tab=board&board_id=${r.id}` }));
  const gbRows = gbrs.map((r) => ({ txt: r.content, date: r.created_at, href: `/hompy/${util.escapeHtml(profile.id)}?tab=guestbook` }));

  return `<div class="home-grid">${cellRows('다이어리', diaryRows, '새 일기가 없습니다')}${cellRows('사진첩', photoRows, '새 사진이 없습니다')}${cellRows('게시판', boardRows, '새 글이 없습니다')}${cellRows('방명록', gbRows, '새 글이 없습니다')}</div>`;
}

function visibilityBadge(visibility) {
  const label = visibility === '일촌' ? '일촌' : visibility === '비공개' ? '비공개' : '전체';
  return `<span class="badge badge-${util.escapeHtml(visibility)}" title="공개 범위">${label}</span>`;
}

function renderDiaryPanel(profile, viewerId) {
  const rows = content.listDiary(profile.id, viewerId, 20);
  const isOwner = content.isOwner(viewerId, profile.id);
  const items = rows.length
    ? rows.map((r) => `
        <div class="diary-item">
          <div class="diary-item-head">
            <a href="/hompy/${util.escapeHtml(profile.id)}?tab=diary&diary_id=${r.id}">${util.escapeHtml(r.title)}</a>
            ${isOwner ? visibilityBadge(r.visibility) : ''}
            <span class="diary-date">${util.escapeHtml(r.post_date)}</span>
          </div>
          <div class="diary-item-body">${util.escapeHtml(r.body)}</div>
          ${isOwner ? `<button type="button" class="btn btn-small del-btn" data-type="diary" data-id="${r.id}" data-hompy="${util.escapeHtml(profile.id)}">삭제</button>` : ''}
        </div>`).join('')
    : `<div class="cell-empty">아직 일기가 없습니다. 첫 글을 남겨 보세요!</div>`;
  return `
    <div>
      ${isOwner ? `
      <form class="content-form" data-form="diary">
        <input type="hidden" name="hompy_id" value="${util.escapeHtml(profile.id)}" />
        <input class="cf-title" type="text" name="title" maxlength="50" placeholder="제목을 입력해 주세요" required />
        <textarea class="cf-body" name="body" maxlength="5000" placeholder="오늘의 일기를 적어 보세요" required></textarea>
        <div class="cf-foot">
          <input type="date" name="date" />
          <select class="cf-vis" name="visibility" style="height:24px;border:1px solid #9cc3d5;border-radius:6px;font-size:11px;">
            <option value="전체">전체</option>
            <option value="일촌">일촌</option>
            <option value="비공개">비공개</option>
          </select>
          <button type="submit" class="btn btn-primary btn-small">저장</button>
        </div>
      </form>` : ''}
      <div class="content-list">${items}</div>
    </div>`;
}

function renderDiaryDetail(profile, diaryId, viewerId) {
  const row = content.getDiary(profile.id, diaryId);
  if (!row) return `<div class="cell-empty">없는 일기입니다.</div>`;
  const isOwner = content.isOwner(viewerId, profile.id);
  return `
    <div>
      <a class="back-link" href="/hompy/${util.escapeHtml(profile.id)}?tab=diary">← 다이어리로</a>
      <div class="diary-detail">
        <div class="diary-detail-title">${util.escapeHtml(row.title)} ${isOwner ? visibilityBadge(row.visibility) : ''}</div>
        <div class="diary-detail-date">${util.escapeHtml(row.post_date)}</div>
        <div class="diary-detail-body">${util.escapeHtml(row.body)}</div>
        ${isOwner ? `<button type="button" class="btn btn-small del-btn" data-type="diary" data-id="${row.id}" data-hompy="${util.escapeHtml(profile.id)}">삭제</button>` : ''}
      </div>
    </div>`;
}

function renderPhotoPanel(profile, viewerId) {
  const rows = content.listPhotos(profile.id, 30);
  const isOwner = content.isOwner(viewerId, profile.id);
  const items = rows.length
    ? `<div class="photo-grid">` + rows.map((r) => `
        <div class="photo-cell">
          <a href="/hompy/${util.escapeHtml(profile.id)}?tab=photo&photo_id=${r.id}">
            <img src="/api/photo/file?hompy_id=${util.escapeHtml(profile.id)}&f=${r.id}" alt="" loading="lazy" />
          </a>
          <div class="photo-cap">${util.escapeHtml(r.title)}</div>
          ${isOwner ? `<button type="button" class="btn btn-small del-btn" data-type="photo" data-id="${r.id}" data-hompy="${util.escapeHtml(profile.id)}">삭제</button>` : ''}
        </div>`).join('') + `</div>`
    : `<div class="cell-empty">사진이 없습니다. 첫 사진을 올려 보세요!</div>`;
  return `
    <div>
      ${isOwner ? `
      <form class="content-form" data-form="photo">
        <input type="hidden" name="hompy_id" value="${util.escapeHtml(profile.id)}" />
        <input class="cf-title" type="text" name="title" maxlength="30" placeholder="사진 제목" required />
        <input type="file" name="file" accept="image/png,image/jpeg" required />
        <button type="submit" class="btn btn-primary btn-small">업로드</button>
      </form>` : ''}
      <div class="content-list">${items}</div>
    </div>`;
}

function renderPhotoDetail(profile, photoId, viewerId) {
  const row = content.getPhoto(profile.id, photoId);
  if (!row) return `<div class="cell-empty">없는 사진입니다.</div>`;
  const isOwner = content.isOwner(viewerId, profile.id);
  return `
    <div>
      <a class="back-link" href="/hompy/${util.escapeHtml(profile.id)}?tab=photo">← 사진첩으로</a>
      <div class="photo-detail">
        <img src="/api/photo/file?hompy_id=${util.escapeHtml(profile.id)}&f=${row.id}" alt="" />
        <div class="photo-cap">${util.escapeHtml(row.title)}</div>
        ${isOwner ? `<button type="button" class="btn btn-small del-btn" data-type="photo" data-id="${row.id}" data-hompy="${util.escapeHtml(profile.id)}">삭제</button>` : ''}
      </div>
    </div>`;
}

function renderBoardPanel(profile, viewerId) {
  const rows = content.listBoard(profile.id, 30);
  const isOwner = content.isOwner(viewerId, profile.id);
  const items = rows.length
    ? rows.map((r) => `
        <div class="diary-item">
          <div class="diary-item-head">
            <a href="/hompy/${util.escapeHtml(profile.id)}?tab=board&board_id=${r.id}">${util.escapeHtml(r.title)}</a>
            <span class="diary-date">${util.escapeHtml(r.created_at)}</span>
          </div>
          <div class="diary-item-body">${util.escapeHtml(r.body)}</div>
          ${isOwner ? `<button type="button" class="btn btn-small del-btn" data-type="board" data-id="${r.id}" data-hompy="${util.escapeHtml(profile.id)}">삭제</button>` : ''}
        </div>`).join('')
    : `<div class="cell-empty">글이 없습니다. 첫 게시글을 남겨 보세요!</div>`;
  return `
    <div>
      ${isOwner ? `
      <form class="content-form" data-form="board">
        <input type="hidden" name="hompy_id" value="${util.escapeHtml(profile.id)}" />
        <input class="cf-title" type="text" name="title" maxlength="50" placeholder="제목을 입력해 주세요" required />
        <textarea class="cf-body" name="body" maxlength="3000" placeholder="글을 입력해 주세요" required></textarea>
        <button type="submit" class="btn btn-primary btn-small">저장</button>
      </form>` : ''}
      <div class="content-list">${items}</div>
    </div>`;
}

function renderBoardDetail(profile, boardId, viewerId) {
  const row = content.getBoard(profile.id, boardId);
  if (!row) return `<div class="cell-empty">없는 게시글입니다.</div>`;
  const isOwner = content.isOwner(viewerId, profile.id);
  return `
    <div>
      <a class="back-link" href="/hompy/${util.escapeHtml(profile.id)}?tab=board">← 게시판으로</a>
      <div class="diary-detail">
        <div class="diary-detail-title">${util.escapeHtml(row.title)}</div>
        <div class="diary-detail-date">${util.escapeHtml(row.created_at)}</div>
        <div class="diary-detail-body">${util.escapeHtml(row.body)}</div>
        ${isOwner ? `<button type="button" class="btn btn-small del-btn" data-type="board" data-id="${row.id}" data-hompy="${util.escapeHtml(profile.id)}">삭제</button>` : ''}
      </div>
    </div>`;
}

function renderGuestbookPanel(profile, viewerId, page) {
  const d = db.getDb();
  const total = d.prepare('SELECT COUNT(*) AS c FROM guestbook WHERE hompy_id = ?').get(profile.id).c;
  const perPage = 10;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(Math.max(1, page | 0), totalPages);
  const offset = (safePage - 1) * perPage;

  const rows = d
    .prepare(
      'SELECT id, author_id, content, created_at FROM guestbook WHERE hompy_id = ? ORDER BY id DESC LIMIT ? OFFSET ?'
    )
    .all(profile.id, perPage, offset);

  const isOwner = viewerId === profile.id;
  const itemsHtml = rows
    .map((r, i) => {
      const rank = offset + i + 1;
      const no = total - rank + 1;
      const author = d.prepare('SELECT nickname FROM users WHERE id = ?').get(r.author_id);
      const deletable = author && (r.author_id === viewerId || isOwner);
      const nicknameHtml = util.escapeHtml(author ? author.nickname : '탈퇴한 회원');
      const authorHref = `/hompy/${util.escapeHtml(r.author_id)}`;
      const delBtn = deletable
        ? `<button type="button" class="btn btn-small del-btn" data-id="${r.id}">삭제</button>`
        : '';
      return `<div class="gb-item">
        <div class="gb-head-row">
          <span><span class="gb-no">#${no}</span> <a class="gb-author" href="${authorHref}">${nicknameHtml}</a></span>
          <span style="display:flex;gap:10px;align-items:center;">
            <span>${util.escapeHtml(r.created_at)}</span>
            ${delBtn}
          </span>
        </div>
        <div class="gb-body">${util.escapeHtml(r.content)}</div>
      </div>`;
    })
    .join('');

  return `
  <div>
    <div class="gb-head">방명록 <span style="font-weight:normal;color:#888;">(${total}개 글)</span></div>
    <form method="POST" action="/api/guestbook" onsubmit="return submitGb(this);">
      <input type="hidden" name="hompy_id" value="${util.escapeHtml(profile.id)}" />
      <textarea name="content" maxlength="500" placeholder="이름 남김! (최대 500자)" required></textarea>
      <div class="gb-count"><span id="gbcount">0</span>/500</div>
      <button type="submit" class="btn btn-primary btn-small">확인</button>
    </form>
    <div class="gb-list">${itemsHtml || '<div class="cell-empty">아직 작성된 글이 없습니다.</div>'}</div>
    ${paginationHtml(profile.id, safePage, totalPages)}
  </div>`;
}

function paginationHtml(pid, current, total) {
  const safeId = util.escapeHtml(pid);
  const win = 3;
  let html = '';
  let start = Math.max(1, current - win);
  let end = Math.min(total, current + win);
  if (start > 1) {
    html += `<a class="pg" href="/hompy/${safeId}?tab=guestbook&page=1">1</a>`;
    if (start > 2) html += '<span class="pg-ell">…</span>';
  }
  for (let n = start; n <= end; n++) {
    html +=
      n === current
        ? `<span class="pg-cur">${n}</span>`
        : `<a class="pg" href="/hompy/${safeId}?tab=guestbook&page=${n}">${n}</a>`;
  }
  if (end < total) {
    if (end < total - 1) html += '<span class="pg-ell">…</span>';
    html += `<a class="pg" href="/hompy/${safeId}?tab=guestbook&page=${total}">${total}</a>`;
  }
  return html;
}

function renderIlchonPage({ user, incoming, friends }) {
  const incomingHtml = incoming.length
    ? incoming
        .map((r) => `
      <div class="ilchon-req-item">
        <div>
          <a class="gb-author" href="/hompy/${util.escapeHtml(r.applicant)}">${util.escapeHtml(r.applicant)}</a>
          <div class="ilchon-req-msg">${util.escapeHtml(r.message || '')}</div>
          <div class="ilchon-req-meta">${util.escapeHtml(r.from_name)} ↔ ${util.escapeHtml(r.to_name)} · ${util.escapeHtml(r.created_at)}</div>
        </div>
        <div class="ilchon-req-actions">
          <button type="button" class="btn btn-primary btn-small ilchon-accept" data-id="${r.id}">수락</button>
          <button type="button" class="btn btn-small ilchon-reject" data-id="${r.id}">거절</button>
        </div>
      </div>`).join('')
    : `<div class="cell-empty">받은 일촌 신청이 없습니다.</div>`;

  const friendsHtml = friends.length
    ? friends
        .map((f) => `
      <div class="ilchon-friend-item">
        <a class="gb-author" href="/hompy/${util.escapeHtml(f.friend_id)}">${util.escapeHtml(f.friend_id)}</a>
        <span>일촌명: ${util.escapeHtml(f.my_name)}</span>
        <span>맺은 날: ${util.escapeHtml(f.created_at)}</span>
      </div>`).join('')
    : `<div class="cell-empty">아직 일촌이 없습니다.</div>`;

  const body = `
  <div class="wrap hompy-bg" style="align-items:center;">
    <div class="card ilchon-manage">
      <div class="logo-row">${logoSvg(40)}<div><div class="brand">짭이<small class="z">월드</small></div></div></div>
      <div class="greet">${util.escapeHtml(user.nickname)}님의 일촌 관리</div>
      <div class="ilchon-section-title">받은 신청</div>
      ${incomingHtml}
      <div class="ilchon-section-title">일촌 목록</div>
      ${friendsHtml}
      <div style="margin-top:14px;">
        <button type="button" class="btn" onclick="history.back()">뒤로</button>
      </div>
    </div>
  </div>
  <script>
    function doPost(url, payload){
      return fetch(url, {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify(payload)
      }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return j; }); });
    }
    document.querySelectorAll('.ilchon-accept').forEach(function(btn){
      btn.addEventListener('click', function(){
        doPost('/api/ilchon/accept', { id: btn.getAttribute('data-id') }).then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
      });
    });
    document.querySelectorAll('.ilchon-reject').forEach(function(btn){
      btn.addEventListener('click', function(){
        doPost('/api/ilchon/reject', { id: btn.getAttribute('data-id') }).then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
      });
    });
  </script>`;
  return pageDocument({ title: '짭이월드 - 일촌 관리', body });
}

function renderIlchonSection(profile, viewerId) {
  const isOwner = content.isOwner(viewerId, profile.id);
  if (isOwner) {
    return `<a class="ilchon-link" href="/ilchon">일촌 관리</a>`;
  }
  const d = db.getDb();
  const row = d.prepare('SELECT friend_name FROM ilchon WHERE hompy_id = ? AND friend_id = ?').get(viewerId, profile.id);
  if (row) {
    return `<div class="ilchon-state" data-ilchon-target="${util.escapeHtml(profile.id)}">일촌 · ${util.escapeHtml(row.friend_name)}</div>`;
  }
  if (ilchon.hasPending(d, viewerId, profile.id)) {
    return `<div class="ilchon-state applied" data-ilchon-target="${util.escapeHtml(profile.id)}">신청 중</div>`;
  }
  return `
    <div class="ilchon-apply-wrap">
      <button type="button" class="btn btn-primary btn-small ilchon-apply-btn" data-target="${util.escapeHtml(profile.id)}">일촌 맺기</button>
      <div class="ilchon-form" data-ilchon-form="${util.escapeHtml(profile.id)}" hidden>
        <div class="ilchon-row"><input name="message" maxlength="100" placeholder="신청 메시지 (선택)" /></div>
        <div class="ilchon-row"><input name="from_name" maxlength="10" placeholder="내가 상대를 부를 이름" required /></div>
        <div class="ilchon-row"><input name="to_name" maxlength="10" placeholder="상대가 나를 부를 이름" required /></div>
        <div class="ilchon-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn-small ilchon-cancel">취소</button>
          <button type="button" class="btn btn-primary btn-small ilchon-submit">신청</button>
        </div>
      </div>
    </div>`;
}

// ---------- hompy window ---------------------------------------------------

function renderHompy({ viewer, hompy, tab, page, diaryId, photoId, boardId }) {
  const effectiveTab = ['home', 'profile', 'diary', 'photo', 'guestbook', 'board'].includes(tab) ? tab : 'home';
  const counters = db.recordVisit(hompy.id, viewer.id);
  const visitText = `TODAY <b>${counters.today.toLocaleString('ko-KR')}</b> | TOTAL <b>${counters.total.toLocaleString('ko-KR')}</b>`;
  const isOwner = content.isOwner(viewer.id, hompy.id);

  const tabs = [
    { key: 'home', label: '홈' },
    { key: 'profile', label: '프로필' },
    { key: 'diary', label: '다이어리' },
    { key: 'photo', label: '사진첩' },
    { key: 'guestbook', label: '방명록' },
    { key: 'board', label: '게시판' },
  ];
  const tabsHtml = tabs
    .map(
      (t) =>
        `<a class="tab${t.key === effectiveTab ? ' active' : ''}" href="/hompy/${util.escapeHtml(hompy.id)}?tab=${t.key}">${t.label}</a>`
    )
    .join('');

  let tabHtml = '';
  switch (effectiveTab) {
    case 'profile':
      tabHtml = renderProfilePanel(hompy);
      break;
    case 'guestbook':
      tabHtml = renderGuestbookPanel(hompy, viewer.id, page);
      break;
    case 'diary':
      tabHtml = diaryId ? renderDiaryDetail(hompy, diaryId, viewer.id) : renderDiaryPanel(hompy, viewer.id);
      break;
    case 'photo':
      tabHtml = photoId ? renderPhotoDetail(hompy, photoId, viewer.id) : renderPhotoPanel(hompy, viewer.id);
      break;
    case 'board':
      tabHtml = boardId ? renderBoardDetail(hompy, boardId, viewer.id) : renderBoardPanel(hompy, viewer.id);
      break;
    case 'home':
    default:
      tabHtml = renderHomePanel(hompy, viewer.id);
      break;
  }

  const profileCol = `
    <div class="hompy-profile">
      <span class="frame">${avatarSvg(164)}</span>
      <div class="mood-label">TODAY IS</div>
      <div class="mood-word">${util.escapeHtml(hompy.mood)}</div>
      <div class="mood-sentence">${util.escapeHtml(hompy.mood_text)}</div>
      <div style="height:1px;background:#d3e0ea;margin:2px 0;"></div>
      <div class="profile-text">${util.escapeHtml(hompy.profile_text)}</div>
      <div class="profile-nick">${util.escapeHtml(hompy.nickname)}</div>
      ${renderIlchonSection(hompy, viewer.id)}
    </div>`;

  const body = `
  <div class="wrap hompy-bg">
    <div class="hompy-scroll">
      <div class="hompy-win">
        <div class="hompy-top">
          <div class="hompy-visit">${visitText}</div>
          <div class="hompy-top-title">${util.escapeHtml(hompy.title)}</div>
          <div class="hompy-open">${heartSvg()}</div>
        </div>
        <div class="hompy-body">
          ${profileCol}
          <div class="hompy-content">${tabHtml}</div>
          <div class="hompy-tabs">${tabsHtml}</div>
        </div>
      </div>
    </div>
  </div>
  <script>
    (function(){
      var ta = document.querySelector('.gb-form textarea');
      var counter = document.getElementById('gbcount');
      function sync(){ if(ta && counter){ counter.textContent = ta.value.length; } }
      if(ta){ ta.addEventListener('input', sync); sync(); }
      function doPost(url, payload){
        return fetch(url, {
          method:'POST',
          headers:{'Content-Type':'application/json'},
          credentials:'same-origin',
          body: JSON.stringify(payload)
        }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return j; }); });
      }
      document.querySelectorAll('.del-btn').forEach(function(btn){
        btn.addEventListener('click', function(){
          if(!confirm('삭제할까요?')) return;
          var type = btn.getAttribute('data-type') || 'guestbook';
          var id = btn.getAttribute('data-id');
          var hompyId = btn.getAttribute('data-hompy') || '${util.escapeHtml(hompy.id)}';
          if(type === 'diary') return doPost('/api/diary/delete', { id: id, hompy_id: hompyId }).then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
          if(type === 'photo') return doPost('/api/photo/delete', { id: id, hompy_id: hompyId }).then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
          if(type === 'board') return doPost('/api/board/delete', { id: id, hompy_id: hompyId }).then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
          return doPost('/api/guestbook/delete', { id: id, hompy_id: hompyId }).then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
        });
      });
      ['diary','photo','board'].forEach(function(type){
        var form = document.querySelector('form[data-form="' + type + '"]');
        if(!form) return;
        form.addEventListener('submit', function(e){
          e.preventDefault();
          var hompyId = '${util.escapeHtml(hompy.id)}';
          if(type === 'diary'){
            var title = form.querySelector('[name="title"]').value.trim();
            var body = form.querySelector('[name="body"]').value;
            if(!title || !body){ alert('제목을 입력해 주세요.'); return; }
            var dateVal = (form.querySelector('[name="date"]').value || '').replace(/-/g, '.');
            doPost('/api/diary', { title: title, body: body, hompy_id: hompyId, date: dateVal })
              .then(function(r){ if(r.error){ alert(r.error); return; } location.href = '/hompy/' + hompyId + '?tab=diary&diary_id=' + r.id; });
          } else if(type === 'board'){
            var btitle = form.querySelector('[name="title"]').value.trim();
            var bbody = form.querySelector('[name="body"]').value;
            if(!btitle || !bbody){ alert('제목을 입력해 주세요.'); return; }
            doPost('/api/board', { title: btitle, body: bbody, hompy_id: hompyId })
              .then(function(r){ if(r.error){ alert(r.error); return; } location.href = '/hompy/' + hompyId + '?tab=board&board_id=' + r.id; });
          } else if(type === 'photo'){
            var ftitle = form.querySelector('[name="title"]').value.trim();
            if(!ftitle){ alert('사진 제목을 입력해 주세요.'); return; }
            var fileInput = form.querySelector('[name="file"]');
            var file = fileInput.files && fileInput.files[0];
            if(!file){ alert('사진을 선택해 주세요.'); return; }
            var reader = new FileReader();
            reader.onload = function(){
              var raw = String(reader.result || '');
              var data = raw.indexOf(',') >= 0 ? raw.split(',')[1] : raw;
              doPost('/api/photo', { title: ftitle, hompy_id: hompyId, data: data })
                .then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
            };
            reader.readAsDataURL(file);
          }
        });
      });
      document.querySelectorAll('.ilchon-apply-btn').forEach(function(btn){
        var target = btn.getAttribute('data-target');
        var formEl = document.querySelector('.ilchon-form[data-ilchon-form="' + target + '"]');
        if(!formEl) return;
        btn.addEventListener('click', function(){
          formEl.hidden = !formEl.hidden;
        });
        formEl.querySelector('.ilchon-submit').addEventListener('click', function(){
          var fromName = (formEl.querySelector('[name="from_name"]').value || '').trim();
          var toName = (formEl.querySelector('[name="to_name"]').value || '').trim();
          if(!fromName || !toName){ alert('일촌명을 모두 입력해 주세요.'); return; }
          var message = (formEl.querySelector('[name="message"]').value || '').trim();
          doPost('/api/ilchon/apply', { hompy_id: target, message: message, from_name: fromName, to_name: toName })
            .then(function(r){ if(r.error){ alert(r.error); return; } location.reload(); });
        });
        formEl.querySelector('.ilchon-cancel').addEventListener('click', function(){
          formEl.hidden = true;
        });
      });
    })();
    function submitGb(form){
      var ta = form.querySelector('textarea');
      var v = (ta.value||'').trim();
      if(!v){ alert('글을 입력해 주세요.'); return false; }
      if(v.length > 500){ alert('500자를 넘을 수 없습니다.'); return false; }
      return true;
    }
  </script>`;

  return pageDocument({ title: `${hompy.nickname}님의 미니홈피`, body });
}

module.exports = {
  renderMain,
  renderSignup,
  renderHompy,
};
