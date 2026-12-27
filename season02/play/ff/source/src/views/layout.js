'use strict';
const { escapeHtml } = require('../util/html');
const { LOGO_SVG } = require('../util/art');

function basePage({ title, content, styles = [], scripts = [], bodyClass = '' }) {
  const links = styles.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n');
  const scr = scripts.map((h) => `<script src="${h}" defer></script>`).join('\n');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${links}
</head>
<body class="${bodyClass}">
${content}
${scr}
</body>
</html>`;
}

module.exports = { basePage, LOGO_SVG };
