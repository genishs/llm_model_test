'use strict';

const util = require('../util');
const esc = util.escapeHtml;

function layout({ title, bodyClass = '', body, scripts = '' }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/public/style.css">
</head>
<body class="${bodyClass}">
${body}
<script src="/public/app.js"></script>
${scripts}
</body>
</html>`;
}

// 짭이월드 로고: 구름 + 집 + 미소 (직접 그린 SVG)
function logoSvg() {
  return `<svg class="logo-svg" width="150" height="92" viewBox="0 0 150 92" role="img" aria-label="짭이월드 로고">
  <ellipse cx="75" cy="84" rx="58" ry="7" fill="#cde9f9"/>
  <g fill="#ffffff" stroke="#a9d7ef" stroke-width="2">
    <circle cx="26" cy="20" r="10"/>
    <circle cx="40" cy="15" r="12"/>
    <circle cx="53" cy="22" r="9"/>
    <rect x="24" y="20" width="31" height="10" rx="5" stroke="none" fill="#ffffff"/>
  </g>
  <polygon points="95,16 133,48 57,48" fill="#ff9d5c" stroke="#e8823c" stroke-width="2" stroke-linejoin="round"/>
  <rect x="66" y="48" width="58" height="32" rx="4" fill="#fff7ee" stroke="#e8823c" stroke-width="2"/>
  <rect x="88" y="60" width="14" height="20" rx="2" fill="#8ecae6" stroke="#5fa8cd" stroke-width="2"/>
  <circle cx="76" cy="58" r="3" fill="#5b4636"/>
  <circle cx="114" cy="58" r="3" fill="#5b4636"/>
  <path d="M88 66 q7 6 14 0" transform="translate(6,-2)" fill="none" stroke="#5b4636" stroke-width="2" stroke-linecap="round"/>
  <g fill="#ffd166" stroke="#eab308" stroke-width="1">
    <path d="M133 22 l2.4 4.9 5.4 .8 -3.9 3.8 .9 5.4 -4.8 -2.5 -4.8 2.5 .9 -5.4 -3.9 -3.8 5.4 -.8 z"/>
  </g>
</svg>`;
}

function wordmark() {
  return `<div class="wordmark">짭이월드</div>`;
}

function notFound() {
  return layout({
    title: '페이지를 찾을 수 없습니다 - 짭이월드',
    bodyClass: 'page-center',
    body: `<div class="card small-card">
  ${logoSvg()}
  <p class="msg error">요청하신 페이지를 찾을 수 없습니다.</p>
  <p><a class="btn" href="/">메인으로</a></p>
</div>`,
  });
}

// 권한 없음(SPEC v3 §B): 내용 자체는 노출하지 않는다
function forbidden() {
  return layout({
    title: '권한이 없습니다 - 짭이월드',
    bodyClass: 'page-center',
    body: `<div class="card small-card">
  ${logoSvg()}
  <p class="msg error">이 내용을 볼 수 있는 권한이 없습니다.</p>
  <p><a class="btn" href="/">메인으로</a></p>
</div>`,
  });
}

module.exports = { layout, logoSvg, wordmark, notFound, forbidden, esc };