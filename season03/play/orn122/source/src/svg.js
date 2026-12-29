'use strict';

// All graphics are hand-drawn with SVG/CSS (no external images).
// A cute pig ("짭이") face used as the default profile picture and logo.

// Default profile picture — a simple friendly pig face in a rounded frame.
function avatarSvg(bg = '#ffd7e6') {
  return `
  <svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="기본 프로필 그림" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="avbg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${bg}"/>
        <stop offset="1" stop-color="#cfe6ff"/>
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="152" height="152" rx="22" fill="url(#avbg)" stroke="#ffffff" stroke-width="4"/>
    <ellipse cx="80" cy="92" rx="46" ry="40" fill="#ffd0dd"/>
    <ellipse cx="52" cy="66" rx="12" ry="15" fill="#ffd0dd"/>
    <ellipse cx="108" cy="66" rx="12" ry="15" fill="#ffd0dd"/>
    <ellipse cx="52" cy="62" rx="6" ry="8" fill="#f6aec2"/>
    <ellipse cx="108" cy="62" rx="6" ry="8" fill="#f6aec2"/>
    <ellipse cx="62" cy="90" rx="5" ry="6" fill="#4a3b45"/>
    <ellipse cx="98" cy="90" rx="5" ry="6" fill="#4a3b45"/>
    <ellipse cx="66" cy="118" rx="30" ry="16" fill="#ff95b8"/>
    <ellipse cx="57" cy="118" rx="4" ry="5" fill="#c96a86"/>
    <ellipse cx="75" cy="118" rx="4" ry="5" fill="#c96a86"/>
    <path d="M60 122 Q80 138 100 122" fill="none" stroke="#c96a86" stroke-width="3" stroke-linecap="round"/>
    <circle cx="52" cy="104" r="8" fill="#ffb3c8" opacity="0.6"/>
    <circle cx="108" cy="104" r="8" fill="#ffb3c8" opacity="0.6"/>
  </svg>`;
}

// Service logo — a small pig face tile used on the main page.
function logoSvg() {
  return `
  <svg viewBox="0 0 64 64" width="52" height="52" role="img" aria-label="짭이월드 로고" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="3" width="58" height="58" rx="14" fill="#ff9a3c" stroke="#fff" stroke-width="3"/>
    <ellipse cx="32" cy="37" rx="20" ry="17" fill="#ffd0dd"/>
    <ellipse cx="20" cy="26" rx="5.5" ry="7" fill="#ffd0dd"/>
    <ellipse cx="44" cy="26" rx="5.5" ry="7" fill="#ffd0dd"/>
    <ellipse cx="26" cy="36" rx="2.4" ry="3" fill="#4a3b45"/>
    <ellipse cx="38" cy="36" rx="2.4" ry="3" fill="#4a3b45"/>
    <ellipse cx="30" cy="47" rx="12" ry="6.5" fill="#ff95b8"/>
    <ellipse cx="26" cy="47" rx="1.8" ry="2.2" fill="#c96a86"/>
    <ellipse cx="34" cy="47" rx="1.8" ry="2.2" fill="#c96a86"/>
    <path d="M24 50 Q32 57 40 50" fill="none" stroke="#c96a86" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

module.exports = { avatarSvg, logoSvg };
