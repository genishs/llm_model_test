import { formatDate, formatDateTime } from '../time.js';
import { escapeHtml, layout, logoSvg } from './shared.js';

export function renderIlchon({ user, received, sent, friends }) {
  const receivedItems = received.length ? received.map((request) => `<article class="ilchon-request">
  <div class="request-meta"><a href="/hompy/${encodeURIComponent(request.sender_id)}?tab=home">${escapeHtml(request.sender_nickname)}</a><span>@${escapeHtml(request.sender_id)}</span><time datetime="${escapeHtml(request.created_at)}">${formatDateTime(new Date(request.created_at))}</time></div>
  <p class="request-message">${escapeHtml(request.message)}</p>
  <p class="request-names">${escapeHtml(request.sender_nickname)} → ${escapeHtml(user.nickname)}: ${escapeHtml(request.sender_name)} / ${escapeHtml(user.nickname)} → ${escapeHtml(request.sender_nickname)}: ${escapeHtml(request.recipient_name)}</p>
  <div class="request-actions">
    <form method="post" action="/ilchon/requests/${request.id}/accept"><button class="button button--primary" type="submit">수락</button></form>
    <form method="post" action="/ilchon/requests/${request.id}/reject"><button class="button" type="submit">거절</button></form>
  </div>
</article>`).join('') : '<p class="empty">받은 일촌 신청이 없습니다.</p>';
  const friendItems = friends.length ? friends.map((friend) => `<li><a href="/hompy/${encodeURIComponent(friend.id)}?tab=home">${escapeHtml(friend.nickname)}(${escapeHtml(friend.call_name)})</a><span>@${escapeHtml(friend.id)}</span><time datetime="${escapeHtml(friend.created_at)}">${formatDate(new Date(friend.created_at))}</time></li>`).join('') : '<li class="empty">아직 일촌이 없습니다.</li>';
  const sentItems = sent.length ? `<section class="ilchon-sent"><h2>보낸 신청</h2>${sent.map((request) => `<article class="sent-request"><a href="/hompy/${encodeURIComponent(request.recipient_id)}?tab=home">${escapeHtml(request.recipient_nickname)}</a><span>@${escapeHtml(request.recipient_id)}</span><span>신청 중</span><p>${escapeHtml(request.message)}</p></article>`).join('')}</section>` : '';
  const content = `<main class="main-card ilchon-card">
  <div class="brand">${logoSvg()}<h1>일촌 관리</h1><p>${escapeHtml(user.nickname)}님의 일촌</p></div>
  <p class="ilchon-home-link"><a href="/hompy/${encodeURIComponent(user.id)}?tab=home">내 미니홈피로 돌아가기</a></p>
  <section class="ilchon-section"><h2>받은 신청 <span>[${received.length}]</span></h2><div class="ilchon-request-list">${receivedItems}</div></section>
  ${sentItems}
  <section class="ilchon-section"><h2>일촌 목록 <span>[${friends.length}]</span></h2><ul class="ilchon-friend-list">${friendItems}</ul></section>
</main>`;
  return layout({ title: '일촌 관리', bodyClass: 'main-page ilchon-page', content });
}
