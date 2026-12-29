'use strict';

function escapeHtml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

const TABS = [
  { key: 'home', label: '홈' },
  { key: 'profile', label: '프로필' },
  { key: 'diary', label: '다이어리' },
  { key: 'photo', label: '사진첩' },
  { key: 'guestbook', label: '방명록' },
  { key: 'board', label: '게시판' },
];

function layout({ title, bodyClass, content }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/assets/style.css">
</head>
<body class="${escapeHtml(bodyClass || '')}">
${content}
<script src="/assets/common.js"></script>
</body>
</html>`;
}

module.exports = { escapeHtml, formatNumber, TABS, layout };
