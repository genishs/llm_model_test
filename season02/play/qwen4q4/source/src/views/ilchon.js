'use strict';

const util = require('../util');
const { layout, logoSvg, wordmark, esc } = require('./common');

// 일촌 관리 페이지(SPEC v3 §A): 받은 신청(수락/거절) + 내 일촌 목록.
const ILCHON_PAGE_ERRORS = {
  accepted: '일촌 신청을 수락했습니다',
  rejected: '일촌 신청을 거절했습니다',
  nopermission: '신청을 받은 사람에게만 할 수 있습니다',
  notfound: '신청을 찾을 수 없습니다. 이미 처리된 신청일 수 있습니다',
  failed: '요청을 처리하지 못했습니다',
};

function dayText(iso) {
  return util.formatKst(iso, false);
}

function renderRequestCard(r) {
  return `<article class="ilchon-card">
  <header class="ilchon-card-head">
    <a class="list-link" href="/hompy/${encodeURIComponent(r.username)}?tab=home">${esc(r.nickname)}</a>
    <span class="ilchon-names">${esc(r.from_name)} &rarr; ${esc(r.to_name)}</span>
    <span class="ilchon-card-date">${dayText(r.created_at)}</span>
  </header>
  ${r.message ? `<p class="ilchon-card-message pre-wrap">${esc(r.message)}</p>` : ''}
  <div class="ilchon-card-actions">
    <form method="post" action="/ilchon/${r.id}/accept" class="inline-form">
      <button type="submit" class="btn primary tiny">수락</button>
    </form>
    <form method="post" action="/ilchon/${r.id}/reject" class="inline-form">
      <button type="submit" class="btn tiny">거절</button>
    </form>
  </div>
</article>`;
}

function renderIlchonRow(i) {
  const myName = i.user_low === i.myId ? i.low_name : i.high_name;
  return `<tr>
  <td><a class="list-link" href="/hompy/${encodeURIComponent(i.other_username)}?tab=home">${esc(i.other_nickname)}</a></td>
  <td>${esc(myName)}</td>
  <td class="list-date">${dayText(i.created_at)}</td>
</tr>`;
}

function renderIlchon({ user, requests = [], ilchons = [], error = '', msg = '' }) {
  const errorText = error ? (ILCHON_PAGE_ERRORS[error] || ILCHON_PAGE_ERRORS.failed) : '';
  const msgText = msg ? (ILCHON_PAGE_ERRORS[msg] || '') : '';

  const requestList = requests.length
    ? `<div class="ilchon-list">
${requests.map(renderRequestCard).join('\n')}
</div>`
    : '<p class="mini-empty content-empty">받은 일촌 신청이 없습니다</p>';

  const ilchonList = ilchons.length
    ? `<table class="list-table ilchon-table">
  <thead><tr><th scope="col">일촌</th><th scope="col">부르는 이름</th><th scope="col">맺은 날</th></tr></thead>
  <tbody>
${ilchons.map((i) => renderIlchonRow({ ...i, myId: user.id })).join('\n')}
  </tbody>
</table>`
    : '<p class="mini-empty content-empty">아직 일촌이 없습니다. 상대의 홈피에서 일촌 신청을 보내 보세요!</p>';

  const body = `<div class="card main-card ilchon-page">
  <div class="main-head">
    ${logoSvg()}
    ${wordmark()}
  </div>
  <div class="ilchon-page-head">
    <h2 class="form-title">일촌 관리</h2>
    <a class="btn" href="/">메인</a>
  </div>
  ${errorText ? `<p class="msg error" role="alert">${esc(errorText)}</p>` : ''}
  ${msgText ? `<p class="msg ok">${esc(msgText)}</p>` : ''}
  <section class="ilchon-section">
    <h3 class="ilchon-section-title">받은 일촌 신청 <span class="ilchon-count-badge">${requests.length}</span></h3>
    ${requestList}
  </section>
  <section class="ilchon-section">
    <h3 class="ilchon-section-title">내 일촌 <span class="ilchon-count-badge">${ilchons.length}</span></h3>
    ${ilchonList}
  </section>
</div>`;
  return layout({ title: '일촌 관리 - 짭이월드', bodyClass: 'page-center', body });
}

module.exports = { renderIlchon };