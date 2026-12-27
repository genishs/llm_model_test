'use strict';

const db = require('../lib/db');
const R = require('../lib/render');
const { parseForm } = require('./auth');
const ilchon = require('./ilchon');

// 공개 범위 라벨
const VIS_LABEL = { all: '', friends: '일촌', none: '비공개' };
const VIS_LABEL_CLS = { all: 'vis-all', friends: 'vis-friends', none: 'vis-none' };

function visTag(row) {
  const v = row && row.visibility ? row.visibility : 'all';
  if (v === 'all') return '';
  return `<span class="diary-vis ${VIS_LABEL_CLS[v]}">${VIS_LABEL[v]}</span>`;
}

// 다이어리 탭 렌더. user = 현재 로그인한 사용자.
// 볼 수 없는 글은(제목도 쪽 수도) 목록에서 아예 뺀다.
function renderTab(owner, user) {
  const d = db.get();
  const rows = d.prepare(
    'SELECT id, title, content, created_at, visibility FROM diaries WHERE hompy_user_id = ? ORDER BY id DESC LIMIT 20'
  ).all(owner.id);
  const isOwner = user && user.id === owner.id;

  const form = isOwner ? `<form class="diary-form" method="post" action="/hompy/${R.escapeHtml(owner.username)}/diary">
    <div class="diary-form-row">
      <input type="text" name="title" maxlength="50" placeholder="제목" required>
    </div>
    <textarea name="content" maxlength="5000" rows="4" placeholder="오늘의 이야기를 적어보세요" required></textarea>
    <div class="diary-vis-row">
      <label class="diary-vis-label">공개 범위
        <select name="visibility">
          <option value="all" selected>전체</option>
          <option value="friends">일촌</option>
          <option value="none">비공개</option>
        </select>
      </label>
    </div>
    <div class="diary-form-foot">
      <span class="gb-count diary-count">0/5000</span>
      <button type="submit" class="btn btn-orange">쓰기</button>
    </div>
  </form>` : '';

  const visible = rows.filter(r => ilchon.checkDiaryAccess(r, owner.id, user ? user.id : null) === true);

  const items = visible.map(r => `
    <div class="diary-item">
      <div class="diary-head">
        <a class="diary-title" href="/hompy/${R.escapeHtml(owner.username)}/diary/${r.id}">${R.escapeHtml(r.title)}</a>
        ${visTag(r)}
        <span class="diary-date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        ${isOwner ? `<button class="btn btn-del" data-diary-del="${r.id}">삭제</button>` : ''}
      </div>
      <div class="diary-content">${R.nl2br(r.content)}</div>
    </div>`).join('');

  return `<div class="diary-wrap">
    ${form}
    <div class="diary-list">
      ${items || '<div class="gb-empty">아직 다이어리가 없어요.</div>'}
    </div>
  </div>`;
}

// 다이어리 상세 렌더. 접근 불가면 null 은 반환하지 않고,
// 반환값: { html } 또는 { code: 403|404 }
function renderDetail(owner, user, diaryId) {
  const d = db.get();
  const row = d.prepare('SELECT * FROM diaries WHERE id = ? AND hompy_user_id = ?').get(diaryId, owner.id);
  if (!row) return { code: 404 };
  const access = ilchon.checkDiaryAccess(row, owner.id, user ? user.id : null);
  if (access === 'notfound') return { code: 404 };
  if (access === 'forbidden') return { code: 403 };
  const isOwner = user && user.id === owner.id;
  return {
    html: `<div class="diary-detail">
      <div class="diary-detail-head">
        <span>${R.escapeHtml(row.title)}</span>
        ${visTag(row)}
      </div>
      <div class="diary-detail-meta">${R.seoulDateTimeStr(new Date(row.created_at))}</div>
      <div class="diary-detail-body">${R.nl2br(row.content)}</div>
      <div class="diary-detail-foot">
        <a class="btn" href="/hompy/${R.escapeHtml(owner.username)}?tab=diary">목록으로</a>
        ${isOwner ? `<button class="btn btn-del" data-diary-del="${row.id}">삭제</button>` : ''}
      </div>
    </div>`
  };
}

// 에러 플래시 + 탭 전체를 다시 렌더한 전체 페이지
function flashPage(owner, user, msg, counts) {
  const content = renderTab(owner, user);
  const flash = `<div class="form-error diary-flash">${R.escapeHtml(msg)}</div>`;
  return R.hompyLayout({
    user, owner, tab: 'diary',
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
  let visibility = f.visibility;
  if (visibility !== 'friends' && visibility !== 'none') visibility = 'all';
  let err = null;
  if (!title) err = '제목을 입력해주세요.';
  else if (title.length > 50) err = '제목은 50자 이하로 작성해주세요.';
  if (!err && !content) err = '내용을 입력해주세요.';
  else if (!err && content.length > 5000) err = '내용은 5000자 이하로 작성해주세요.';

  if (err) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(flashPage(owner, user, err, counts));
    return;
  }
  db.get().prepare(
    'INSERT INTO diaries (hompy_user_id, title, content, visibility, created_at) VALUES (?,?,?,?,?)'
  ).run(owner.id, title, content, visibility, Date.now());
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=diary` });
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
    res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=diary` });
    res.end();
    return;
  }
  const d = db.get();
  const row = d.prepare('SELECT id FROM diaries WHERE id = ? AND hompy_user_id = ?').get(id, owner.id);
  if (!row) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('없는 다이어리입니다.');
    return;
  }
  d.prepare('DELETE FROM diaries WHERE id = ?').run(id);
  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}?tab=diary` });
  res.end();
}

module.exports = { renderTab, renderDetail, handleWrite, handleDelete, VIS_LABEL };
