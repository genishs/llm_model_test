'use strict';

const ilchon = require('./ilchon');
const { ILCHON_CSS, ILCHON_JS } = ilchon;
const { CONTENT_JS } = require('./content');

const CONTENT_CSS = `
.content-wrap { display:flex; gap:12px; }
.content-main { flex:1; min-width:0; }
.content-side { width:190px; flex:0 0 auto; }
@media (max-width:820px){ .content-wrap{flex-direction:column;} .content-side{width:auto;} }
.card { border:1px solid #d9d2c6; border-radius:8px; background:#fffdf8; overflow:hidden; margin-bottom:12px; }
.card-title { background:#efe9dd; padding:6px 10px; font-weight:600; font-size:13px; border-bottom:1px solid #e3dccd; }
.card-body { padding:10px 12px; font-size:14px; line-height:1.6; }
.card-meta { color:#9a9184; font-size:12px; margin-bottom:6px; }
.card-list { list-style:none; margin:0; padding:0; }
.card-list li { padding:7px 10px; border-bottom:1px dashed #ece4d6; }
.card-list li:last-child { border-bottom:none; }
.card-list a { color:#4a4640; text-decoration:none; }
.card-list a:hover { text-decoration:underline; }
.card-list .muted { color:#b0a797; font-size:12px; }
.empty { color:#b0a797; font-size:13px; padding:14px; text-align:center; }
.photo-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(130px,1fr)); gap:12px; }
.photo-tile { border:1px solid #e3dccd; border-radius:6px; background:#fffdf8; overflow:hidden; }
.photo-tile .thumb { width:100%; height:110px; background:#f4efe5; display:flex; align-items:center; justify-content:center; }
.photo-tile .thumb img { max-width:100%; max-height:100%; }
.photo-tile .cap { padding:6px 8px; font-size:12px; }
.photo-tile .cap b { display:block; }
.photo-tile .cap span { color:#b0a797; }
.detail-head { font-size:18px; font-weight:700; margin:4px 0 6px; }
.detail-meta { color:#9a9184; font-size:12px; margin-bottom:10px; }
.detail-body { font-size:14px; line-height:1.7; white-space:pre-wrap; word-break:break-word; }
.detail-img { max-width:100%; border:1px solid #e3dccd; border-radius:6px; margin-top:8px; background:#f4efe5; }
.form-row { margin-bottom:10px; }
.form-row label { display:block; font-size:13px; margin-bottom:3px; color:#5a5449; }
.form-row input[type=text], .form-row textarea { width:100%; box-sizing:border-box; padding:7px 8px; border:1px solid #d9d2c6; border-radius:5px; font-size:14px; font-family:inherit; background:#fffdf8; }
.form-row textarea { min-height:120px; resize:vertical; }
.char-count { text-align:right; font-size:12px; color:#b0a797; }
.btn { display:inline-block; padding:6px 14px; border:1px solid #c8b58e; background:#efe9dd; border-radius:6px; color:#4a4640; font-size:13px; cursor:pointer; }
.btn:hover { background:#e6ddcb; }
.btn-del { background:#f0d9d3; border-color:#e0b6ab; color:#8a4a3f; }
.btn-del:hover { background:#e9cb c3; }
.delbar { margin-top:10px; text-align:right; }
`;

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(s) {
  return escapeHtml(s);
}

function seoulNow() {
  const d = new Date();
  const fmt = (n) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}.${fmt(d.getMonth() + 1)}.${fmt(d.getDate())}`,
    datetime: `${d.getFullYear()}.${fmt(d.getMonth() + 1)}.${fmt(d.getDate())} ${fmt(d.getHours())}:${fmt(d.getMinutes())}`,
    time: `${fmt(d.getHours())}:${fmt(d.getMinutes())}`,
  };
}

function formatNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 미니홈피 창 전체를 그린다. bodyHtml은 탭 본문.
function renderHompy({ user, tab, bodyHtml, counts, me }) {
  const title = `${user.nickname}님의 미니홈피`;
  const tabs = [
    { key: 'home', label: '홈' },
    { key: 'profile', label: '프로필' },
    { key: 'diary', label: '다이어리' },
    { key: 'photo', label: '사진첩' },
    { key: 'guestbook', label: '방명록' },
    { key: 'board', label: '게시판' },
  ];
  const tabLinks = tabs.map(t =>
    `<a href="/hompy/${escapeAttr(user.id)}?tab=${t.key}" class="tab ${tab === t.key ? 'tab-active' : ''}">${t.label}</a>`
  ).join('\n');

  const profileText = (user.profile_text || '').split('\n');
  const profileLines = profileText.map(l => `<div>${escapeHtml(l)}</div>`).join('');

  const ilchonLeft = ilchon.ilchonLeftBlock(user, me);
  const ilchonModal = me ? ilchon.ilchonModalHtml(user.id) : '';

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${CSS}${CONTENT_CSS}${ILCHON_CSS}</style>
</head>
<body>
<div class="hompy-window">
  <div class="topbar">
    <div class="counter">TODAY ${formatNumber(counts.today)} | TOTAL ${formatNumber(counts.total)}</div>
    <div class="hp-title">${escapeHtml(title)}</div>
  </div>
  <div class="body">
    <div class="left-col">
      <div class="photo-frame">${profileFrameSvg()}</div>
      <div class="today-is">TODAY IS ${escapeHtml(user.mood)} · 오늘도 좋은 하루</div>
      <div class="profile-text">${profileLines}</div>
      <div class="nickname">${escapeHtml(user.nickname)}</div>
      ${ilchonLeft}
    </div>
    <div class="content">${bodyHtml}</div>
    <div class="right-tabs">${tabLinks}</div>
  </div>
</div>
${ilchonModal}
<script>${CONTENT_JS}${ILCHON_JS}</script>
</body>
</html>`;
}

function profileFrameSvg() {
  return `<svg viewBox="0 0 160 160" width="160" height="160" aria-label="기본 프로필 그림">
  <rect x="2" y="2" width="156" height="156" rx="10" fill="#eaf6ff" stroke="#f0841f" stroke-width="2"/>
  <circle cx="80" cy="66" r="30" fill="#ffd9b0"/>
  <path d="M30 150 Q80 96 130 150 Z" fill="#ffd9b0"/>
  <path d="M50 52 Q80 18 110 52 Q95 40 80 42 Q65 40 50 52 Z" fill="#4a3728"/>
</svg>`;
}

const CSS = `
* { box-sizing: border-box; }
body { margin:0; background:#bfe0ff; font-family:'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; font-size:12px; }
.hompy-window { width:900px; height:600px; margin:20px auto; background:#fff; border-radius:14px; overflow:hidden; box-shadow:0 4px 16px rgba(0,0,0,0.15); }
.topbar { height:44px; display:flex; align-items:center; justify-content:space-between; padding:0 16px; background:linear-gradient(#eaf6ff,#dff0ff); border-bottom:1px solid #f0841f; }
.counter { font-weight:bold; color:#d1570a; font-size:12px; }
.hp-title { font-weight:bold; color:#333; }
.body { display:flex; height:556px; }
.left-col { width:190px; flex:none; padding:14px 12px; border-right:1px dashed #f0c28a; background:#fff9f2; }
.photo-frame img, .photo-frame svg { display:block; border:3px solid #fff; box-shadow:0 0 0 1px #f0841f; border-radius:8px; }
.today-is { color:#f0841f; font-weight:bold; margin-top:10px; font-size:11px; }
.profile-text { margin-top:8px; color:#555; font-size:11px; line-height:1.5; height:72px; overflow:hidden; }
.nickname { margin-top:8px; font-weight:bold; font-size:13px; color:#333; text-align:center; }
.content { flex:1; padding:16px; overflow:auto; background:#fff; }
.right-tabs { width:70px; flex:none; background:#fff4e6; border-left:1px solid #f0c28a; padding-top:10px; }
.right-tabs a { display:block; margin:4px 8px; padding:7px 4px; text-align:center; border:1px solid transparent; border-radius:6px 0 0 6px; color:#a05a10; text-decoration:none; font-weight:bold; font-size:12px; }
.right-tabs a.tab-active { background:#f0841f; color:#fff; border-color:#d1570a; box-shadow:-3px 0 6px rgba(0,0,0,0.08); }
.right-tabs a:hover { background:#ffe0c2; }
h2.section-title { font-size:13px; color:#d1570a; border-bottom:1px dashed #f0c28a; padding-bottom:4px; margin:0 0 12px; }
.card-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.card { border:1px solid #f0c28a; border-radius:8px; padding:8px 10px; background:#fff9f2; height:160px; overflow:auto; }
.card h3 { font-size:12px; margin:0 0 6px; color:#333; }
.card .empty { color:#aaa; font-size:11px; }
.card .row { font-size:11px; color:#555; line-height:1.4; }
.card .meta { color:#aaa; font-size:10px; }
.gb-write textarea { width:100%; height:90px; border:1px solid #f0c28a; border-radius:6px; padding:8px; font-family:inherit; font-size:12px; resize:none; }
.char-count { text-align:right; color:#888; font-size:11px; margin:4px 0; }
.gb-list { margin-top:16px; }
.gb-item { border-bottom:1px dashed #f0c28a; padding:8px 0; }
.gb-item .head { font-size:11px; color:#888; margin-bottom:3px; }
.gb-item .head a { color:#d1570a; }
.gb-item .body { white-space:pre-wrap; font-size:12px; }
.gb-item .del { float:right; font-size:11px; color:#d1570a; cursor:pointer; background:none; border:1px solid #f0c28a; border-radius:4px; padding:1px 8px; }
.gb-item .del:hover { background:#ffe0c2; }
.pagination { margin:12px 0; text-align:center; }
.pagination a, .pagination span { display:inline-block; margin:0 3px; padding:2px 8px; border:1px solid #f0c28a; border-radius:4px; color:#d1570a; text-decoration:none; }
.pagination span.cur { background:#f0841f; color:#fff; border-color:#d1570a; }
.btn { display:inline-block; background:#f0841f; color:#fff; border:1px solid #d1570a; border-radius:6px; padding:5px 14px; font-size:12px; cursor:pointer; font-weight:bold; text-decoration:none; }
.btn:hover { background:#e0760f; }
.btn-sm { padding:2px 10px; font-size:11px; }
.ready { text-align:center; color:#888; padding:60px 0; font-size:13px; }
.error { color:#d00; font-size:11px; margin-top:4px; }
.field { margin-bottom:10px; }
.field label { display:block; font-weight:bold; margin-bottom:3px; color:#555; }
.field input, .field textarea { width:100%; padding:6px; border:1px solid #f0c28a; border-radius:6px; font-family:inherit; font-size:12px; }
.wrap-center { max-width:420px; margin:60px auto; background:#fff; border:1px solid #f0c28a; border-radius:14px; padding:28px; box-shadow:0 4px 16px rgba(0,0,0,0.12); }
.logo { font-size:26px; font-weight:bold; color:#f0841f; letter-spacing:-1px; }
.logo span { color:#d1570a; }
.links a { color:#d1570a; margin-left:10px; font-size:12px; }
.greeting { font-weight:bold; color:#333; }
`;

module.exports = { escapeHtml, escapeAttr, seoulNow, formatNumber, renderHompy };
