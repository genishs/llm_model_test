'use strict';

const db = require('../lib/db');
const session = require('../lib/session');
const R = require('../lib/render');
const { parseForm } = require('./auth');

const PER_PAGE = 10;

// 탭 렌더: url 에서 page 를 받는다
function renderTabWithPage(owner, user, pageNum, flashMsg) {
  const d = db.get();
  const page = Math.max(1, parseInt(pageNum, 10) || 1);
  const total = Number(d.prepare('SELECT COUNT(*) AS c FROM guestbooks WHERE hompy_user_id = ?').get(owner.id).c);
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const curPage = Math.min(page, totalPages);
  const offset = (curPage - 1) * PER_PAGE;

  const rows = d.prepare(
    'SELECT g.id, g.content, g.created_at, u.nickname AS author_nick, u.username AS author_user FROM guestbooks g JOIN users u ON u.id = g.author_user_id WHERE g.hompy_user_id = ? ORDER BY g.id DESC LIMIT ? OFFSET ?'
  ).all(owner.id, PER_PAGE, offset);

  const items = rows.map((r, i) => {
    const canDelete = user && (user.id === r.author_user_id || user.id === owner.id);
    return `<div class="gb-item" data-id="${r.id}">
      <div class="gb-head">
        <span class="gb-no">No.${total - offset - i}</span>
        <a class="gb-author" href="/hompy/${R.escapeHtml(r.author_user)}?tab=profile">${R.escapeHtml(r.author_nick)}</a>
        <span class="gb-time">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        ${canDelete ? `<button class="btn btn-del" data-del="${r.id}">삭제</button>` : ''}
      </div>
      <div class="gb-content">${R.nl2br(r.content)}</div>
    </div>`;
  }).join('');

  const pager = pagerHtml(curPage, totalPages, owner.username);
  const flash = flashMsg ? `<div class="form-error gb-flash">${R.escapeHtml(flashMsg)}</div>` : '';

  return `<div class="gb-wrap">
    ${flash}
    <form class="gb-form" method="post" action="/hompy/${R.escapeHtml(owner.username)}/guestbook">
      <textarea name="content" maxlength="500" placeholder="방문하신 분에게 인사해보세요" rows="3"></textarea>
      <div class="gb-form-foot">
        <span class="gb-count">0/500</span>
        <button type="submit" class="btn btn-orange">확인</button>
      </div>
    </form>
    <div class="gb-list" id="gbList">
      ${items || '<div class="gb-empty">아직 방명록이 없어요. 첫 인사를 남겨보세요!</div>'}
    </div>
    <div class="gb-pager">${pager}</div>
  </div>`;
}

function pagerHtml(cur, total, username) {
  if (total <= 1) return '';
  let html = '';
  html += cur > 1 ? `<a class="pg" href="/hompy/${R.escapeHtml(username)}?tab=guestbook&page=${cur - 1}">&lt;</a>` : `<span class="pg off">&lt;</span>`;
  const win = 3;
  let start = Math.max(1, cur - win);
  let end = Math.min(total, cur + win);
  for (let i = start; i <= end; i++) {
    html += i === cur ? `<span class="pg cur">${i}</span>` : `<a class="pg" href="/hompy/${R.escapeHtml(username)}?tab=guestbook&page=${i}">${i}</a>`;
  }
  html += cur < total ? `<a class="pg" href="/hompy/${R.escapeHtml(username)}?tab=guestbook&page=${cur + 1}">&gt;</a>` : `<span class="pg off">&gt;</span>`;
  return html;
}

async function handleWrite(req, res, owner, user) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
  const f = await parseForm(req);
  const content = (f.content || '').trim();
  let err = null;
  if (!content) err = '내용을 입력해주세요.';
  else if (content.length > 500) err = '내용은 500자 이하로 작성해주세요.';

  if (err) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(guestbookTabWithFlash(owner, user, '1', err));
    return;
  }
  db.get().prepare(
    'INSERT INTO guestbooks (hompy_user_id, author_user_id, content, created_at) VALUES (?,?,?,?)'
  ).run(owner.id, user.id, content, Date.now());
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=guestbook&page=1` });
  res.end();
}

function guestbookTabWithFlash(owner, user, page, msg) {
  const content = renderTabWithPage(owner, user, page);
  const flash = msg ? `<div class="form-error gb-flash">${R.escapeHtml(msg)}</div>` : '';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${R.escapeHtml(owner.title)}</title>
  <link rel="stylesheet" href="/public/style.css"></head>
  <body class="hompy-bg"><div class="hompy-window" id="hompyWindow">
    <div class="hompy-top"><div class="top-counts"><span class="c">TODAY</span><span class="sep">|</span><span class="c">TOTAL</span></div>
    <div class="top-title">${R.escapeHtml(owner.title)}</div></div>
    <div class="hompy-body"><div class="hompy-left"></div>
    <div class="hompy-content" id="tabContent">${flash}${content}</div>
    <div class="hompy-tabs"></div></div>
  </div><script src="/public/guestbook.js"></script></body></html>`;
}

async function handleDelete(req, res, owner, user) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
  const f = await parseForm(req);
  const id = parseInt(f.id, 10);
  if (!id) { res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=guestbook` }); res.end(); return; }

  const d = db.get();
  const row = d.prepare('SELECT * FROM guestbooks WHERE id = ? AND hompy_user_id = ?').get(id, owner.id);
  // 서버 쪽 권한 검사: 글쓴이 본인 또는 홈피 주인
  const allowed = row && (row.author_user_id === user.id || owner.id === user.id);
  if (!allowed) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('권한이 없습니다.');
    return;
  }
  d.prepare('DELETE FROM guestbooks WHERE id = ?').run(id);
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=guestbook&page=1` });
  res.end();
}

module.exports = { renderTabWithPage, handleWrite, handleDelete, guestbookTabWithFlash, PER_PAGE };
