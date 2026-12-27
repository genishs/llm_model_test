'use strict';

let _view;
const view = () => (_view ||= require('./view'));
const esc = (fn) => (...a) => view()[fn](...a);
const escapeHtml = esc('escapeHtml');
const escapeAttr = esc('escapeAttr');

function photoThumbSvg(mime) {
  const fill = mime === 'image/png' ? '#cfe8ff' : '#ffe4c4';
  const stroke = mime === 'image/png' ? '#4a90d9' : '#f0841f';
  return (
    '<svg viewBox="0 0 100 100" width="100%" height="100%" aria-label="사진 미리보기">' +
    '<rect x="8" y="8" width="84" height="84" rx="6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="3"/>' +
    '<circle cx="34" cy="34" r="9" fill="' + stroke + '"/>' +
    '<path d="M16 82 L42 56 L60 74 L74 58 L84 70 L84 88 L16 88 Z" fill="' + stroke + '"/>' +
    '</svg>'
  );
}

// ---------- 다이어리 ----------
function diaryListBody({ user, me, entries }) {
  const isOwner = me && me.id === user.id;
  const writeForm = ownerWriteForm('diary', isOwner);
  const rows = entries.map(d => {
    const delBtn = isOwner
      ? `<button class="del" data-kind="diary" data-id="${d.id}" onclick="confirmDel('diary', ${d.id})">삭제</button>`
      : '';
    const badge = d.visibility && d.visibility !== '전체'
      ? `<span class="vis-badge vis-${escapeAttr(d.visibility)}">${escapeHtml(d.visibility)}</span>`
      : '';
    return `<div class="content-row">${delBtn}` +
      `<a class="content-title" href="/hompy/${escapeAttr(user.id)}?tab=diary&detail=${d.id}">${escapeHtml(d.title)} ${badge}</a>` +
      `<div class="content-summary">${escapeHtml(d.body.length > 40 ? d.body.slice(0, 40) + '…' : d.body)}</div>` +
      `<div class="content-meta">${escapeHtml(d.ddate)}</div>` +
    `</div>`;
  }).join('');
  const body = rows || '<div class="empty">다이어리 글이 없습니다</div>';
  return `<h2 class="section-title">다이어리</h2>${writeForm}<div class="content-list">${body}</div><script>${CONTENT_JS}</script>`;
}

function diaryDetailBody({ user, me, entry }) {
  if (!entry) return `<h2 class="section-title">다이어리</h2><div class="empty">글을 찾을 수 없습니다</div>`;
  const isOwner = me && me.id === user.id;
  const delBtn = isOwner
    ? `<button class="del" data-kind="diary" data-id="${entry.id}" onclick="confirmDel('diary', ${entry.id})">삭제</button>`
    : '';
  const lines = (entry.body || '').split('\n').map(l => `<div>${escapeHtml(l)}</div>`).join('');
  return `<h2 class="section-title">다이어리</h2>
    <div class="detail">
      <div class="detail-title">${escapeHtml(entry.title)}</div>
      <div class="detail-meta">${escapeHtml(entry.ddate)}${entry.visibility && entry.visibility !== '전체' ? ` · <span class="vis-badge vis-${escapeAttr(entry.visibility)}">${escapeHtml(entry.visibility)}</span>` : ''}</div>
      ${delBtn}` +
      `<div class="detail-body">${lines}</div>` +
      `<div class="detail-back"><a href="/hompy/${escapeAttr(user.id)}?tab=diary">← 목록</a></div>` +
    `</div>`;
}

// ---------- 사진첩 ----------
function photoListBody({ user, me, entries }) {
  const isOwner = me && me.id === user.id;
  const writeForm = ownerWriteForm('photo', isOwner);
  const cells = entries.map(p => `
    <a class="photo-cell" href="/hompy/${escapeAttr(user.id)}?tab=photo&detail=${p.id}">
      <div class="photo-thumb" style="--aw:${p.width};--ah:${p.height}">${photoThumbSvg(p.mime)}</div>
      <div class="photo-title">${escapeHtml(p.title)}</div>
      <div class="photo-meta">${escapeHtml(p.created_at.slice(0, 10))}</div>
    </a>`).join('');
  const grid = cells || '<div class="empty">찍은 사진이 없습니다</div>';
  return `<h2 class="section-title">사진첩</h2>${writeForm}<div class="photo-grid">${grid}</div><script>${CONTENT_JS}</script>`;
}

function photoDetailBody({ user, me, entry }) {
  if (!entry) return `<h2 class="section-title">사진첩</h2><div class="empty">사진을 찾을 수 없습니다</div>`;
  const isOwner = me && me.id === user.id;
  const delBtn = isOwner
    ? `<button class="del" data-kind="photo" data-id="${entry.id}" onclick="confirmDel('photo', ${entry.id})">삭제</button>`
    : '';
  const dataUrl = 'data:' + entry.mime + ';base64,' + entry.bytes.toString('base64');
  return `<h2 class="section-title">사진첩</h2>
    <div class="photo-detail">
      ${delBtn}` +
      `<img class="photo-big" src="${dataUrl}" alt="${escapeAttr(entry.title)}">` +
      `<div class="photo-title">${escapeHtml(entry.title)}</div>` +
      `<div class="photo-meta">${escapeHtml(entry.created_at.slice(0, 16))}</div>` +
      `<div class="detail-back"><a href="/hompy/${escapeAttr(user.id)}?tab=photo">← 목록</a></div>` +
    `</div>`;
}

// ---------- 게시판 ----------
function boardListBody({ user, me, entries }) {
  const isOwner = me && me.id === user.id;
  const writeForm = ownerWriteForm('board', isOwner);
  const rows = entries.map(b => {
    const isOwner = me && me.id === user.id;
    const delBtn = isOwner
      ? `<button class="del" data-kind="board" data-id="${b.id}" onclick="confirmDel('board', ${b.id})">삭제</button>`
      : '';
    return `<div class="content-row">${delBtn}` +
      `<a class="content-title" href="/hompy/${escapeAttr(user.id)}?tab=board&detail=${b.id}">${escapeHtml(b.title)}</a>` +
      `<div class="content-meta">${escapeHtml(b.created_at.slice(0, 16))}</div>` +
    `</div>`;
  }).join('');
  const body = rows || '<div class="empty">게시판 글이 없습니다</div>';
  return `<h2 class="section-title">게시판</h2>${writeForm}<div class="content-list">${body}</div><script>${CONTENT_JS}</script>`;
}

function boardDetailBody({ user, me, entry }) {
  if (!entry) return `<h2 class="section-title">게시판</h2><div class="empty">글을 찾을 수 없습니다</div>`;
  const isOwner = me && me.id === user.id;
  const delBtn = isOwner
    ? `<button class="del" data-kind="board" data-id="${entry.id}" onclick="confirmDel('board', ${entry.id})">삭제</button>`
    : '';
  const lines = (entry.body || '').split('\n').map(l => `<div>${escapeHtml(l)}</div>`).join('');
  return `<h2 class="section-title">게시판</h2>
    <div class="detail">
      <div class="detail-title">${escapeHtml(entry.title)}</div>
      <div class="detail-meta">${escapeHtml(entry.created_at.slice(0, 16))}</div>
      ${delBtn}` +
      `<div class="detail-body">${lines}</div>` +
      `<div class="detail-back"><a href="/hompy/${escapeAttr(user.id)}?tab=board">← 목록</a></div>` +
    `</div>`;
}

// ---------- 홈 탭 최근 게시물 ----------
function homeContentCards({ user, me, recent }) {
  function card(title, items) {
    const body = items || '<div class="empty">새 글이 없습니다</div>';
    return `<div class="card"><h3>${escapeHtml(title)}</h3>${body}</div>`;
  }
  const diary = (recent.diary || []).map(d =>
    `<div class="row"><a href="/hompy/${escapeAttr(user.id)}?tab=diary&detail=${d.id}">${escapeHtml(d.title.length > 18 ? d.title.slice(0, 18) + '…' : d.title)}</a></div>` +
    `<div class="meta">${escapeHtml(d.ddate)}</div>`
  ).join('');
  const photo = (recent.photo || []).map(p =>
    `<div class="row"><a href="/hompy/${escapeAttr(user.id)}?tab=photo&detail=${p.id}">${escapeHtml(p.title)}</a> · ${escapeHtml(p.created_at.slice(0, 10))}</div>`
  ).join('');
  const board = (recent.board || []).map(b =>
    `<div class="row"><a href="/hompy/${escapeAttr(user.id)}?tab=board&detail=${b.id}">${escapeHtml(b.title.length > 18 ? b.title.slice(0, 18) + '…' : b.title)}</a></div>` +
    `<div class="meta">${escapeHtml(b.created_at.slice(0, 16))}</div>`
  ).join('');
  const gb = (recent.guestbook || []).map(g =>
    `<div class="row"><a href="/hompy/${escapeAttr(user.id)}?tab=guestbook">${escapeHtml(g.body.length > 22 ? g.body.slice(0, 22) + '…' : g.body)}</a></div>` +
    `<div class="meta">${escapeHtml(g.author_nickname)} · ${escapeHtml((g.created_at || '').slice(0, 16))}</div>`
  ).join('');
  return `
  <h2 class="section-title">최신 활동</h2>
  <div class="card-grid">
    ${card('다이어리', diary)}
    ${card('사진첩', photo)}
    ${card('게시판', board)}
    ${card('방명록', gb)}
  </div>`;
}

// ---------- 폼 (주인만 표시) ----------
function ownerWriteForm(kind, isOwner) {
  if (!isOwner) return '';
  const today = view().seoulNow().date;
  if (kind === 'diary') {
    return `
    <div class="write-box">
      <form method="post" action="/hompy/<HOMPY>/diary">
        <div class="field"><label>날짜</label><input name="ddate" type="date" value="${escapeAttr(today)}" required></div>
        <div class="field"><label>제목 (1~50자)</label><input name="title" maxlength="50" required></div>
        <div class="field"><label>본문 (1~5000자)</label><textarea name="body" maxlength="5000" rows="5" oninput="dc(this,5000)" required></textarea><div class="char-count"><span>0</span>/5000</div></div>
        <div class="field"><label>공개 범위</label><select name="visibility"><option value="전체">전체 (모두 공개)</option><option value="일촌">일촌 (일촌 관계 있는 사람만)</option><option value="비공개">비공개 (나만)</option></select></div>
        <button class="btn" type="submit">쓰기</button>
      </form>
    </div>`;
  }
  if (kind === 'photo') {
    return `
    <div class="write-box">
      <form method="post" action="/hompy/<HOMPY>/photo" enctype="multipart/form-data">
        <div class="field"><label>제목 (1~30자)</label><input name="title" maxlength="30" required></div>
        <div class="field"><label>사진 (PNG·JPEG, 200KB 이하)</label><input name="file" type="file" accept="image/png,image/jpeg" required></div>
        <button class="btn" type="submit">올리기</button>
      </form>
      <div class="hint">PNG·JPEG만, 한 장 200KB 이하</div>
    </div>`;
  }
  // board
  return `
    <div class="write-box">
      <form method="post" action="/hompy/<HOMPY>/board">
        <div class="field"><label>제목 (1~50자)</label><input name="title" maxlength="50" required></div>
        <div class="field"><label>본문 (1~3000자)</label><textarea name="body" maxlength="3000" rows="6" oninput="dc(this,3000)" required></textarea><div class="char-count"><span>0</span>/3000</div></div>
        <button class="btn" type="submit">쓰기</button>
      </form>
    </div>`;
}

// ---------- 공통 스타일 / 스크립트 ----------
const CONTENT_CSS = `
.write-box { border:1px dashed #f0c28a; border-radius:8px; padding:12px; margin-bottom:16px; background:#fff9f2; }
.write-box .hint { color:#999; font-size:11px; margin-top:4px; }
.content-list { margin-top:10px; }
.content-row { position:relative; border-bottom:1px dashed #f0c28a; padding:9px 0; }
.content-title { font-weight:bold; color:#333; text-decoration:none; font-size:12px; }
.content-title:hover { color:#f0841f; }
.content-summary { color:#666; font-size:11px; margin-top:2px; }
.content-meta { color:#aaa; font-size:10px; margin-top:2px; }
.detail { border:1px solid #f0c28a; border-radius:8px; padding:14px; background:#fff9f2; }
.detail-title { font-size:15px; font-weight:bold; color:#333; margin-bottom:4px; }
.detail-meta { color:#aaa; font-size:11px; margin-bottom:10px; }
.detail-body { line-height:1.7; font-size:12px; color:#333; }
.detail-back { margin-top:14px; }
.detail .del { position:absolute; top:10px; right:10px; }
.vis-badge { display:inline-block; font-size:9px; padding:1px 5px; border-radius:4px; margin-left:4px; vertical-align:middle; font-weight:bold; }
.vis-일촌 { background:#ffe4c4; color:#a05a10; }
.vis-비공개 { background:#eee; color:#666; }
.vis-전체 { background:#d6f0e0; color:#2e7d32; }
.photo-grid { display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; }
.photo-cell { text-decoration:none; color:#333; display:block; }
.photo-thumb { width:100%; aspect-ratio:1 / 1; border:2px solid #fff; box-shadow:0 0 0 1px #f0841f; border-radius:6px; overflow:hidden; background:#eaf6ff; display:flex; align-items:center; justify-content:center; }
.photo-thumb svg { width:100%; height:100%; display:block; }
.photo-title { font-size:11px; margin-top:3px; font-weight:bold; }
.photo-meta { font-size:10px; color:#aaa; }
.photo-detail { text-align:center; }
.photo-big { max-width:100%; max-height:380px; border:3px solid #fff; box-shadow:0 0 0 1px #f0841f; border-radius:8px; margin:8px 0; }
.photo-detail .del { position:absolute; }
.photo-detail { position:relative; }
`;

const CONTENT_JS = `
function dc(el,max){ const c=el.parentElement.querySelector('.char-count span'); if(c) c.textContent=el.value.length; }
async function confirmDel(kind,id){
  if(!confirm('삭제할까요?')) return;
  const r=await fetch('/hompy/<HOMPY>/'+kind+'/'+id,{method:'DELETE'});
  if(r.ok){ location.reload(); } else { alert('삭제할 권한이 없습니다.'); }
}
`;

module.exports = {
  diaryListBody, diaryDetailBody,
  photoListBody, photoDetailBody,
  boardListBody, boardDetailBody,
  homeContentCards,
  ownerWriteForm,
  CONTENT_CSS, CONTENT_JS,
};
