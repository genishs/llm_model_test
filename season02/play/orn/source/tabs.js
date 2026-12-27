'use strict';

const { escapeHtml, escapeAttr, seoulNow, formatNumber } = require('./view');
const content = require('./content');

const { diaryListBody, diaryDetailBody, photoListBody, photoDetailBody, boardListBody, boardDetailBody, homeContentCards, ownerWriteForm, CONTENT_CSS, CONTENT_JS } = content;

function readyBody(label) {
  return `<div class="ready">🚧 ${escapeHtml(label)} 준비 중입니다</div>`;
}

function profileBody(user) {
  const created = (user.created_at || '').slice(0, 10).replace(' ', '.');
  const lines = (user.profile_text || '').split('\n').map(l => `<div>${escapeHtml(l)}</div>`).join('');
  return `
  <h2 class="section-title">프로필</h2>
  <div style="text-align:center;">
    <div>${profileFrameSvg()}</div>
    <div style="font-weight:bold; font-size:15px; margin-top:8px;">${escapeHtml(user.nickname)}</div>
    <div style="color:#888;">@${escapeHtml(user.id)}</div>
    <table style="margin:14px auto; font-size:12px;">
      <tr><th>가입일</th><td>${escapeHtml(created)}</td></tr>
      <tr><th>기분</th><td>${escapeHtml(user.mood)}</td></tr>
    </table>
    <div style="text-align:left; border:1px dashed #f0c28a; border-radius:8px; padding:10px; max-width:320px; margin:0 auto; line-height:1.6;">
      <div style="color:#f0841f; font-weight:bold;">프로필 글</div>
      ${lines || '<div style="color:#aaa;">없습니다</div>'}
    </div>
  </div>`;
}

function profileFrameSvg() {
  return `<svg viewBox="0 0 160 160" width="140" height="140" aria-label="프로필 그림">
  <rect x="2" y="2" width="156" height="156" rx="10" fill="#eaf6ff" stroke="#f0841f" stroke-width="2"/>
  <circle cx="80" cy="66" r="30" fill="#ffd9b0"/>
  <path d="M30 150 Q80 96 130 150 Z" fill="#ffd9b0"/>
  <path d="M50 52 Q80 18 110 52 Q95 40 80 42 Q65 40 50 52 Z" fill="#4a3728"/>
</svg>`;
}

function homeBody(user, recent) {
  return `
  <h2 class="section-title">최신 활동</h2>
  ${homeContentCards({ user, me: recent.me, recent })}
  <script>${CONTENT_JS}</script>`;
}

function guestbookBody({ user, me, page, totalPages, posts, error }) {
  const writeForm = `
  <form method="post" action="/hompy/${escapeAttr(user.id)}/guestbook">
    <div class="gb-write">
      <textarea id="gbbody" maxlength="500" placeholder="방명록을 남겨보세요" oninput="updateCount()"></textarea>
    </div>
    <div class="char-count"><span id="cc">0</span>/500</div>
    <button class="btn" type="submit">확인</button>
  </form>`;

  let list = '';
  if (!posts || posts.length === 0) {
    list = '<div class="ready">아직 방명록이 없습니다. 첫 방명록을 남겨보세요!</div>';
  } else {
    const startNo = (page - 1) * 10 + 1;
    list = '<div class="gb-list">' + posts.map((g, i) => {
      const no = (totalPages * 10) - startNo - i + 1;
      const isOwner = me && (g.author_id === me.id || user.id === me.id);
      const delBtn = isOwner
        ? `<button class="del" data-id="${g.id}" onclick="confirmDel(${g.id})">삭제</button>`
        : '';
      return `<div class="gb-item">
        ${delBtn}` +
        `<div class="head">${escapeHtml(g.author_nickname)} · ${escapeHtml(g.created_at)} · #${no}</div>` +
        `<div class="body">${escapeHtml(g.body)}</div>` +
      `</div>`;
    }).join('') + '</div>';
  }

  const paging = renderPagination(page, totalPages, user.id);

  return `
  <h2 class="section-title">방명록</h2>
  ${writeForm}
  ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
  <div class="gb-list">${list}</div>
  ${paging}
  <script>${DEL_JS}</script>`;
}

function renderPagination(page, totalPages, hompyId) {
  if (totalPages <= 1) return '';
  let links = '';
  const maxShow = 5;
  let start = Math.max(1, page - Math.floor(maxShow / 2));
  const end = Math.min(totalPages, start + maxShow - 1);
  start = Math.max(1, end - maxShow + 1);
  for (let p = start; p <= end; p++) {
    if (p === page) links += `<span class="cur">${p}</span>`;
    else links += `<a href="/hompy/${escapeAttr(hompyId)}?tab=guestbook&page=${p}">${p}</a>`;
  }
  return `<div class="pagination">${links}</div>`;
}

const DEL_JS = `
function updateCount(){
  const t=document.getElementById('gbbody');
  document.getElementById('cc').textContent=t.value.length;
}
async function confirmDel(id){
  if(!confirm('삭제할까요?')) return;
  const r=await fetch('/hompy/<HOMPY>/guestbook/'+id,{method:'DELETE'});
  if(r.ok){ location.reload(); }
  else { alert('삭제할 권한이 없습니다.'); }
}`;

module.exports = { homeBody, profileBody, guestbookBody, readyBody, profileFrameSvg, diaryListBody, diaryDetailBody, photoListBody, photoDetailBody, boardListBody, boardDetailBody };
