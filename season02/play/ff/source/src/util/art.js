'use strict';
const { escapeHtml } = require('./html');

const LOGO_SVG = `<svg class="logo" width="150" height="42" viewBox="0 0 150 42" role="img" aria-label="짭이월드">
  <circle cx="21" cy="21" r="17" fill="#8ecdf0" stroke="#3f7fb5" stroke-width="2"/>
  <circle cx="21" cy="21" r="9" fill="#fff8e6" stroke="#f0913c" stroke-width="2"/>
  <path d="M14 24 q7 6 14 0" fill="none" stroke="#f0913c" stroke-width="2" stroke-linecap="round"/>
  <circle cx="17.5" cy="18.5" r="1.6" fill="#33415a"/>
  <circle cx="24.5" cy="18.5" r="1.6" fill="#33415a"/>
  <text x="45" y="27" font-family="'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif" font-size="19" font-weight="bold" fill="#3f7fb5">짭이월드</text>
  <text x="46" y="38" font-family="'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif" font-size="9" fill="#7d97b4">mini homepy</text>
</svg>`;

const MOOD_COLORS = {
  행복: '#ffd76e',
  설렘: '#ffb3c8',
  졸림: '#c9c2e8',
  평온: '#bfe6c9',
  슬픔: '#a9c7e8',
  화남: '#f3a4a4',
};

function profileArtSvg(nickname) {
  const initial = escapeHtml(String(nickname || '?').slice(0, 1));
  return `<svg width="150" height="150" viewBox="0 0 150 150" role="img" aria-label="기본 프로필 그림">
  <rect x="2" y="2" width="146" height="146" rx="14" fill="#eaf6ff" stroke="#a9cdea" stroke-width="2"/>
  <circle cx="75" cy="58" r="30" fill="#ffffff" stroke="#f0913c" stroke-width="3"/>
  <circle cx="65" cy="54" r="3.2" fill="#33415a"/>
  <circle cx="85" cy="54" r="3.2" fill="#33415a"/>
  <path d="M62 66 q13 10 26 0" fill="none" stroke="#f0913c" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M40 118 q35 -22 70 0 l0 22 l-70 0 z" fill="#8ecdf0" stroke="#3f7fb5" stroke-width="2"/>
  <text x="75" y="96" text-anchor="middle" font-family="'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif" font-size="16" fill="#3f7fb5">${initial}</text>
</svg>`;
}

function moodSwatch(mood) {
  const color = MOOD_COLORS[mood] || '#dfe9f2';
  return `<span class="mood-swatch" style="background:${color}"></span>`;
}

module.exports = { LOGO_SVG, profileArtSvg, moodSwatch };
