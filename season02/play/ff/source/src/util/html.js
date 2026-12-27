'use strict';
const crypto = require('node:crypto');

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nl2br(text) {
  return escapeHtml(text).replace(/\r\n|\r|\n/g, '<br>');
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

module.exports = { escapeHtml, nl2br, formatNumber };
