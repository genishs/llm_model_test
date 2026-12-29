'use strict';
function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
function kstParts(date) {
  const d = new Date(new Date(date).getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return {
    year: d.getUTCFullYear(),
    month: p(d.getUTCMonth() + 1),
    day: p(d.getUTCDate()),
    hour: p(d.getUTCHours()),
    minute: p(d.getUTCMinutes()),
  };
}
function fmtDate(value) {
  const p = kstParts(value);
  return `${p.year}.${p.month}.${p.day}`;
}
function fmtDateTime(value) {
  const p = kstParts(value);
  return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`;
}
function todayKst() {
  const p = kstParts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}
function formatNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}
function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponentSafe(part.slice(idx + 1).trim());
  }
  return out;
}
function decodeURIComponentSafe(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 100000) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function readRawBody(req, limit = 1048576) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function parseForm(text) {
  const params = new URLSearchParams(text);
  const out = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}
function sendHtml(res, status, html, headers = {}) {
  const body = Buffer.from(html, 'utf8');
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
}
function sendText(res, status, text) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
function redirect(res, location, headers = {}) {
  res.writeHead(303, { Location: location, 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end();
}
function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
module.exports = { escapeHtml, kstParts, fmtDate, fmtDateTime, todayKst, formatNum, parseCookies, readBody, readRawBody, parseForm, sendHtml, sendText, redirect, sendJson };
