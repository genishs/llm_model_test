export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function layout({ title, bodyClass = '', content, styles = [], scripts = [] }) {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'">
  <title>${escapeHtml(title)} | 짭이월드</title>
  <link rel="stylesheet" href="/style.css">
  ${styles.map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`).join('')}
  <script src="/app.js" defer></script>
  ${scripts.map((script) => `<script src="${escapeHtml(script.src)}" type="${escapeHtml(script.type ?? 'text/javascript')}" defer></script>`).join('')}
</head>
<body class="${escapeHtml(bodyClass)}">
${content}
</body>
</html>`;
}

export function logoSvg() {
  return `<svg class="service-logo" viewBox="0 0 72 72" role="img" aria-label="짭이월드 로고">
  <rect x="2" y="2" width="68" height="68" rx="20" fill="#91d5ee" stroke="#4b9fc5" stroke-width="2"/>
  <circle cx="54" cy="17" r="6" fill="#fff2ae"/>
  <path d="M17 35 36 20 55 35v21H17Z" fill="#fff" stroke="#4b9fc5" stroke-width="2" stroke-linejoin="round"/>
  <path d="m13 36 23-19 23 19" fill="none" stroke="#f2a65a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="31" y="40" width="10" height="16" rx="3" fill="#f7bd7d"/>
</svg>`;
}

export function profileSvg(large = false) {
  return `<svg class="${large ? 'profile-large' : 'profile-image'}" viewBox="0 0 150 150" role="img" aria-label="기본 프로필 그림">
  <rect width="150" height="150" fill="#e8f6fb"/>
  <circle cx="119" cy="28" r="13" fill="#fff0a8"/>
  <path d="M0 112Q35 82 70 110t80-4v44H0Z" fill="#c9e9d5"/>
  <path d="M0 126q42-25 79-4t71-2v30H0Z" fill="#a9d9c2"/>
  <path d="M39 150q3-45 36-45t38 45Z" fill="#f2a65a" stroke="#d88c47" stroke-width="2"/>
  <rect x="65" y="91" width="20" height="20" rx="8" fill="#f4c7a5"/>
  <ellipse cx="75" cy="69" rx="31" ry="35" fill="#f7d4b8" stroke="#d9a98b" stroke-width="2"/>
  <path d="M43 69q-4-39 31-42 34 0 34 38-13-4-23-20-12 17-42 24Z" fill="#6b5548"/>
  <circle cx="63" cy="70" r="2.5" fill="#4c4540"/>
  <circle cx="88" cy="70" r="2.5" fill="#4c4540"/>
  <path d="M68 84q7 6 14 0" fill="none" stroke="#c77f72" stroke-width="2" stroke-linecap="round"/>
</svg>`;
}
