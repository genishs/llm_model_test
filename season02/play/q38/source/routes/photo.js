'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../lib/db');
const R = require('../lib/render');
const { parseForm } = require('./auth');

const MAX_SIZE = 200 * 1024; // 200KB
const ALLOWED = {
  'image/png': 'png',
  'image/jpeg': 'jpg'
};

// DATA_DIR/photos
function photoDir() {
  const dir = process.env.DATA_DIR || './data';
  const p = path.join(dir, 'photos');
  fs.mkdirSync(p, { recursive: true });
  return p;
}

// PNG 또는 JPEG 마법 바이트 검사
function detectImage(buf) {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf.length >= 8 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
      buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    return 'jpg';
  }
  return null;
}

function renderTab(owner, user) {
  const d = db.get();
  const rows = d.prepare(
    'SELECT id, filename, title, caption, created_at FROM photos WHERE hompy_user_id = ? ORDER BY id DESC LIMIT 30'
  ).all(owner.id);
  const isOwner = user && user.id === owner.id;

  const form = isOwner ? `<form class="photo-form" method="post" action="/hompy/${R.escapeHtml(owner.username)}/photo" enctype="multipart/form-data">
    <div class="photo-form-row">
      <input type="text" name="title" maxlength="30" placeholder="사진 제목" required>
    </div>
    <input type="file" name="file" accept="image/png,image/jpeg" required>
    <input type="text" name="caption" maxlength="200" placeholder="설명이란 (선택)">
    <div class="photo-form-foot">
      <span class="hint">PNG / JPEG &middot; 200KB 이하</span>
      <button type="submit" class="btn btn-orange">사진 올리기</button>
    </div>
  </form>` : '';

  const items = rows.length
    ? `<div class="photo-grid">
        ${rows.map(r => `
        <a class="photo-card" href="/hompy/${R.escapeHtml(owner.username)}/photo/${r.id}">
          <img src="/photos/${r.filename}" alt="${R.escapeHtml(r.title)}" loading="lazy">
          <div class="photo-cap">${R.escapeHtml(r.title)}</div>
        </a>`).join('')}
      </div>`
    : '<div class="gb-empty">아직 사진이 없어요.</div>';

  return `<div class="photo-wrap">
    ${form}
    ${items}
  </div>`;
}

function renderDetail(owner, user) {
  const d = db.get();
  const row = d.prepare('SELECT * FROM photos WHERE id = ? AND hompy_user_id = ?').get(owner.photoId, owner.id);
  if (!row) return null;
  const isOwner = user && user.id === owner.id;
  return `<div class="photo-detail">
    <div class="photo-detail-img"><img src="/photos/${row.filename}" alt="${R.escapeHtml(row.title)}"></div>
    <div class="photo-detail-title">${R.escapeHtml(row.title)}</div>
    ${row.caption ? `<div class="photo-detail-cap">${R.escapeHtml(row.caption)}</div>` : ''}
    <div class="photo-detail-meta">${R.seoulDateTimeStr(new Date(row.created_at))}</div>
    <div class="photo-detail-foot">
      <a class="btn" href="/hompy/${R.escapeHtml(owner.username)}?tab=photo">목록으로</a>
      ${isOwner ? `<button class="btn btn-del" data-photo-del="${row.id}">삭제</button>` : ''}
    </div>
  </div>`;
}

function flashPage(owner, user, msg, counts) {
  const content = renderTab(owner, user);
  const flash = `<div class="form-error photo-flash">${R.escapeHtml(msg)}</div>`;
  return R.hompyLayout({
    user, owner, tab: 'photo',
    counts: counts || { today: 0, total: 0 },
    content: flash + content,
    profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text }
  });
}

// multipart/form-data 파싱 (file 필드 추출). 간단 구현.
function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let aborted = false;
    req.on('data', c => {
      if (aborted) return;
      size += c.length;
      if (size > MAX_SIZE + 1024 * 64) { // 헤더 포함 여유
        aborted = true;
        req.destroy();
        reject(new Error('too_large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (aborted) return;
      const buf = Buffer.concat(chunks);
      const ct = (req.headers['content-type'] || '');
      const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
      if (!m) return reject(new Error('no_boundary'));
      const boundary = '--' + (m[1] || m[2]);
      const fields = {};
      const bIdx = buf.indexOf(boundary);
      let start = bIdx;
      while (start !== -1) {
        start += boundary.length;
        // -- 접두 종료 확인
        if (buf.slice(start, start + 2).toString() === '--') break;
        // CRLF 스킵
        if (buf.slice(start, start + 2).toString() === '\r\n') start += 2;
        const next = buf.indexOf(boundary, start);
        if (next === -1) break;
        // 이 파트 내용 (마지막 CRLF 제외)
        let part = buf.slice(start, next);
        if (part.slice(-2).toString() === '\r\n') part = part.slice(0, -2);
        const headerEnd = part.indexOf('\r\n\r\n');
        if (headerEnd !== -1) {
          const headerStr = part.slice(0, headerEnd).toString();
          const body = part.slice(headerEnd + 4);
          const nameM = /name="([^"]*)"/i.exec(headerStr);
          const filenameM = /filename="([^"]*)"/i.exec(headerStr);
          if (nameM) {
            if (filenameM) {
              fields[nameM[1]] = { filename: filenameM[1], data: body };
            } else {
              fields[nameM[1]] = body.toString('utf8');
            }
          }
        }
        start = next;
      }
      resolve(fields);
    });
    req.on('error', reject);
  });
}

async function handleUpload(req, res, owner, user, counts) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user || user.id !== owner.id) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('권한이 없습니다.');
    return;
  }
  const ct = (req.headers['content-type'] || '');
  if (!/multipart\/form-data/i.test(ct)) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('multipart/form-data 가 필요합니다.');
    return;
  }

  let fields;
  try {
    fields = await parseMultipart(req);
  } catch (e) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(flashPage(owner, user, '파일 업로드 중 오류가 발생했어요.', counts));
    return;
  }

  const title = String(fields.title || '').trim();
  const caption = String(fields.caption || '').trim();
  const file = fields.file;

  let err = null;
  if (!title) err = '사진 제목을 입력해주세요.';
  else if (title.length > 30) err = '제목은 30자 이하로 작성해주세요.';
  if (!err && caption.length > 200) err = '설명은 200자 이하로 작성해주세요.';
  if (!err && (!file || typeof file === 'string')) err = '파일을 선택해주세요.';
  if (!err && file.data.length === 0) err = '파일이 비어 있어요.';
  if (!err && file.data.length > MAX_SIZE) err = '파일이 200KB 를 초과해요.';

  let ext = null;
  if (!err) {
    ext = detectImage(file.data);
    if (!ext) err = 'PNG 또는 JPEG 파일만 올릴 수 있어요.';
  }

  if (err) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(flashPage(owner, user, err, counts));
    return;
  }

  const filename = `${owner.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const dir = photoDir();
  fs.writeFileSync(path.join(dir, filename), file.data);

  db.get().prepare(
    'INSERT INTO photos (hompy_user_id, filename, title, caption, created_at) VALUES (?,?,?,?,?)'
  ).run(owner.id, filename, title, caption, Date.now());

  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=photo` });
  res.end();
}

async function handleDelete(req, res, owner, user) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user || user.id !== owner.id) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('권한이 없습니다.');
    return;
  }
  const f = await parseForm(req);
  const id = parseInt(f.id, 10);
  if (!id) {
    res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=photo` });
    res.end();
    return;
  }
  const d = db.get();
  const row = d.prepare('SELECT * FROM photos WHERE id = ? AND hompy_user_id = ?').get(id, owner.id);
  if (!row) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('없는 사진입니다.');
    return;
  }
  d.prepare('DELETE FROM photos WHERE id = ?').run(id);
  // 파일 삭제 (실패해도 무시)
  try {
    fs.unlinkSync(path.join(photoDir(), row.filename));
  } catch (_) {}
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=photo` });
  res.end();
}

module.exports = { renderTab, renderDetail, handleUpload, handleDelete, photoDir };
