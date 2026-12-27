'use strict';

const db = require('../lib/db');
const R = require('../lib/render');
const { parseForm } = require('./auth');

// 게시판 탭 렌더
function renderTab(owner, user) {
  const d = db.get();
  const rows = d.prepare(
    'SELECT id, title, created_at FROM boards WHERE hompy_user_id = ? ORDER BY id DESC LIMIT 20'
  ).all(owner.id);
  const isOwner = user && user.id === owner.id;

  const form = isOwner ? `<form class="board-form" method="post" action="/hompy/${R.escapeHtml(owner.username)}/board">
    <div class="board-form-row">
      <input type="text" name="title" maxlength="50" placeholder="글 제목" required>
    </div>
    <textarea name="content" maxlength="3000" rows="5" placeholder="내용을 입력해주세요" required></textarea>
    <div class="board-form-foot">
      <span class="gb-count board-count">0/3000</span>
      <button type="submit" class="btn btn-orange">글 쓰기</button>
    </div>
  </form>` : '';

  const rowsHtml = rows.length
    ? `<div class="board-table">
        <div class="board-tr board-th"><span>번호</span><span>제목</span><span>작성일</span>${isOwner ? '<span></span>' : ''}</div>
        ${rows.map((r, i) => `
        <div class="board-tr" data-board-id="${r.id}">
          <span class="no">${rows.length - i}</span>
          <span class="subj"><a href="/hompy/${R.escapeHtml(owner.username)}/board/${r.id}">${R.escapeHtml(r.title)}</a></span>
          <span class="date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
          ${isOwner ? `<span><button class="btn btn-del" data-board-del="${r.id}">삭제</button></span>` : '<span></span>'}
        </div>`).join('')}
      </div>`
    : '<div class="gb-empty">아직 글이 없어요.</div>';

  return `<div class="board-wrap">
    ${form}
    ${rowsHtml}
  </div>`;
}

// 게시판 글 상세 렌더
function renderDetail(owner, user) {
  // hompy.js 에서 owner + row 를 전달
  const d = db.get();
  const isOwner = user && user.id === owner.id;
  const row = d.prepare('SELECT * FROM boards WHERE id = ? AND hompy_user_id = ?').get(owner.boardId, owner.id);
  if (!row) return null;
  return `<div class="board-detail">
    <div class="board-detail-head">${R.escapeHtml(row.title)}</div>
    <div class="board-detail-meta">${R.seoulDateTimeStr(new Date(row.created_at))}</div>
    <div class="board-detail-body">${R.nl2br(row.content)}</div>
    <div class="board-detail-foot">
      <a class="btn" href="/hompy/${R.escapeHtml(owner.username)}?tab=board">목록으로</a>
      ${isOwner ? `<button class="btn btn-del" data-board-del="${row.id}">삭제</button>` : ''}
    </div>
  </div>`;
}

function flashPage(owner, user, msg, counts) {
  const content = renderTab(owner, user);
  const flash = `<div class="form-error board-flash">${R.escapeHtml(msg)}</div>`;
  return R.hompyLayout({
    user, owner, tab: 'board',
    counts: counts || { today: 0, total: 0 },
    content: flash + content,
    profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text }
  });
}

async function handleWrite(req, res, owner, user, counts) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user || user.id !== owner.id) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('권한이 없습니다.');
    return;
  }
  const f = await parseForm(req);
  const title = (f.title || '').trim();
  const content = (f.content || '').trim();
  let err = null;
  if (!title) err = '제목을 입력해주세요.';
  else if (title.length > 50) err = '제목은 50자 이하로 작성해주세요.';
  if (!err && !content) err = '내용을 입력해주세요.';
  else if (!err && content.length > 3000) err = '내용은 3000자 이하로 작성해주세요.';

  if (err) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(flashPage(owner, user, err, counts));
    return;
  }
  db.get().prepare(
    'INSERT INTO boards (hompy_user_id, title, content, created_at) VALUES (?,?,?,?)'
  ).run(owner.id, title, content, Date.now());
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=board` });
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
    res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=board` });
    res.end();
    return;
  }
  const d = db.get();
  const row = d.prepare('SELECT id FROM boards WHERE id = ? AND hompy_user_id = ?').get(id, owner.id);
  if (!row) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('없는 글입니다.');
    return;
  }
  d.prepare('DELETE FROM boards WHERE id = ?').run(id);
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=board` });
  res.end();
}

module.exports = { renderTab, renderDetail, handleWrite, handleDelete };
