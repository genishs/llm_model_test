'use strict';
const { basePage } = require('./layout');
const { escapeHtml } = require('../util/html');
const { LOGO_SVG } = require('../util/art');

function ilchonPage({ me, incoming, outgoing, partners, flash }) {
  const incomingRows = incoming.length
    ? incoming
        .map(
          (r) => `<tr class="req-row">
  <td><a href="/hompy/${encodeURIComponent(r.fromUsername)}?tab=home">${escapeHtml(r.fromNickname)}</a><br /><span class="uid">${escapeHtml(r.fromUsername)}</span></td>
  <td class="msg">${escapeHtml(r.message || '')}</td>
  <td>${escapeHtml(r.nameFromSender)} <span class="arrow">→</span> ${escapeHtml(r.nameForSender)}</td>
  <td class="when">${escapeHtml(r.createdAt)}</td>
  <td class="acts">
    <button type="button" class="btn primary tiny ilchon-accept" data-id="${r.id}">수락</button>
    <button type="button" class="btn tiny ilchon-reject" data-id="${r.id}">거절</button>
  </td>
</tr>`
        )
        .join('\n')
    : `<tr><td colspan="5" class="empty">받은 일촌 신청이 없습니다.</td></tr>`;

  const outgoingRows = outgoing.length
    ? outgoing
        .map(
          (r) => `<li>${escapeHtml(r.createdAt)} · <a href="/hompy/${encodeURIComponent(r.toUsername)}?tab=home">${escapeHtml(r.toNickname)}</a>(${escapeHtml(r.toUsername)}) — 신청 메시지「${escapeHtml(r.message || '')}」 일촌명 ${escapeHtml(r.nameFromSender)} → ${escapeHtml(r.nameForSender)} <span class="badge">신청 중</span></li>`
        )
        .join('\n')
    : `<li class="empty">보낸 신청이 없습니다.</li>`;

  const partnerRows = partners.length
    ? partners
        .map(
          (p) => `<li><a href="/hompy/${encodeURIComponent(p.username)}?tab=home">${escapeHtml(p.nickname)}</a>(<strong>${escapeHtml(p.myName)}</strong>) <span class="when">· ${escapeHtml(p.since)} 맺음</span></li>`
        )
        .join('\n')
    : `<li class="empty">일촌 목록이 없습니다.</li>`;

  const content = `<div class="site">
  <header class="site-head">
    ${LOGO_SVG}
    <nav class="site-nav">
      <a class="btn" href="/hompy/${encodeURIComponent(me.username)}?tab=home" onclick="return openHompy(this.href)">내 미니홈피 열기</a>
      <a class="btn primary" href="/ilchon">일촌 관리</a>
      <form method="post" action="/logout" class="inline-form"><button type="submit" class="btn">로그아웃</button></form>
    </nav>
  </header>
  ${flash ? `<p class="flash error">${escapeHtml(flash)}</p>` : ''}
  <section class="site-body ilchon-body">
    <h2>일촌 관리</h2>
    <p class="hint">일촌은 서로 승낙해야 맺어집니다. 남의 홈피 좌측에서 <strong>일촌 맺기</strong>를 눌러 신청할 수 있습니다.</p>
    <div class="ilchon-section">
      <h3>받은 신청 <span class="count">${incoming.length}</span></h3>
      <table class="req-table">
        <thead><tr><th>신청자</th><th>메시지</th><th>일촌명(나→상대)</th><th>신청 시각</th><th>처리</th></tr></thead>
        <tbody>${incomingRows}</tbody>
      </table>
    </div>
    <div class="ilchon-cols">
      <div class="ilchon-section">
        <h3>일촌 목록 <span class="count">${partners.length}</span></h3>
        <ul class="ilchon-list">${partnerRows}</ul>
      </div>
      <div class="ilchon-section">
        <h3>보낸 신청 <span class="count">${outgoing.length}</span></h3>
        <ul class="ilchon-list">${outgoingRows}</ul>
      </div>
    </div>
  </section>
  <footer class="site-foot">짭이월드 · 오마주 시험용 사이트</footer>
</div>`;

  return basePage({
    title: '일촌 관리 · 짭이월드',
    content,
    styles: ['/css/main.css'],
    scripts: ['/js/openhompy.js', '/js/ilchon.js'],
  });
}

module.exports = { ilchonPage };
