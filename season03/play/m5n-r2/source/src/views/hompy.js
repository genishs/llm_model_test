import { formatDate, formatDateTime, koreaDateKey } from '../time.js';
import { escapeHtml, layout, profileSvg } from './shared.js';
import { renderRoom } from './room.js';

const moods = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
const diaryVisibilities = ['전체', '일촌', '비공개'];

const tabs = [
  ['home', '홈'],
  ['profile', '프로필'],
  ['diary', '다이어리'],
  ['photo', '사진첩'],
  ['guestbook', '방명록'],
  ['board', '게시판'],
];

function number(value) {
  return Number(value).toLocaleString('en-US');
}

function hompyUrl(ownerId, tab, page) {
  const base = `/hompy/${encodeURIComponent(ownerId)}?tab=${tab}`;
  return page ? `${base}&amp;page=${page}` : base;
}

function detailUrl(ownerId, tab, key, id) {
  return `/hompy/${encodeURIComponent(ownerId)}?tab=${tab}&amp;${key}=${encodeURIComponent(id)}`;
}

function dateKeyLabel(value) {
  return String(value).replaceAll('-', '.');
}

function cellTitle(ownerId, tab, title) {
  return `<h2><a href="${hompyUrl(ownerId, tab)}">${title}</a></h2>`;
}

function excerpt(body) {
  const text = body.replace(/\s+/g, ' ').trim();
  return text.length > 34 ? `${text.slice(0, 34)}…` : text;
}

function homeContentCell(ownerId, tab, title, entries, key, dateField) {
  const items = entries.length ? `<ul class="home-entry-list">${entries.map((entry) => {
    const date = dateField === 'diary_date' ? dateKeyLabel(entry[dateField]) : formatDate(new Date(entry[dateField]));
    const visibility = entry.visibility ? `<span class="visibility">${escapeHtml(entry.visibility)}</span>` : '';
    return `<li class="home-entry"><a class="home-entry-body" href="${detailUrl(ownerId, tab, key, entry.id)}">${escapeHtml(entry.title)}</a>${visibility}<time class="home-entry-date" datetime="${escapeHtml(entry[dateField])}">${date}</time></li>`;
  }).join('')}</ul>` : '<p class="empty">새 글이 없습니다</p>';
  return `<section class="home-cell">${cellTitle(ownerId, tab, title)}${items}</section>`;
}

function homeGuestbookCell(ownerId, entries) {
  const items = entries.length ? `<ul class="home-entry-list">${entries.map((entry) => `<li class="home-entry"><a class="home-entry-body" href="${hompyUrl(ownerId, 'guestbook')}">${escapeHtml(excerpt(entry.body))}</a><time class="home-entry-date" datetime="${escapeHtml(entry.created_at)}">${formatDateTime(new Date(entry.created_at))}</time></li>`).join('')}</ul>` : '<p class="empty">새 글이 없습니다</p>';
  return `<section class="home-cell">${cellTitle(ownerId, 'guestbook', '방명록')}${items}</section>`;
}

function homePanel(owner, currentUser, data) {
  const isOwner = currentUser?.id === owner.id;
  const miniroom = data.miniroom ? `<section class="home-miniroom">
  <div class="home-miniroom-head"><h2>미니룸 <span>540 × 270</span></h2>${isOwner ? '<a href="/miniroom">미니룸 꾸미기</a>' : '<span>오늘의 일촌 방문</span>'}</div>
  ${renderRoom({ owner: owner.id, room: data.miniroom, visitors: data.roomVisitors ?? [] })}
  <p class="home-miniroom-note">${data.roomVisitors?.length ? '앞쪽 아래에 최근 방문한 일촌 미니미가 있습니다.' : '아직 오늘 방문한 일촌이 없습니다.'}</p>
</section>` : '';
  return `<div class="tab-panel tab-panel--home home-panel">
  <div class="home-grid home-grid--with-room">
  ${homeContentCell(owner.id, 'diary', '다이어리', data.homeDiaries, 'diary', 'diary_date')}
  ${homeContentCell(owner.id, 'photo', '사진첩', data.homePhotos, 'photo', 'created_at')}
  ${homeContentCell(owner.id, 'board', '게시판', data.homeBoards, 'board', 'created_at')}
  ${homeGuestbookCell(owner.id, data.homeEntries)}
  </div>${miniroom}</div>`;
}

function profilePanel(owner, currentUser, error, errorFor, values) {
  const isOwner = currentUser.id === owner.id;
  const selectedMood = values.mood ?? owner.mood;
  const form = isOwner ? `<form class="content-form profile-form" method="post" action="/hompy/${encodeURIComponent(owner.id)}/profile">
  <label>홈피 제목<input type="text" name="title" maxlength="20" value="${escapeHtml(values.title ?? owner.title)}" required></label>
  <label>기분<select name="mood">${moods.map((mood) => `<option value="${mood}"${mood === selectedMood ? ' selected' : ''}>${mood}</option>`).join('')}</select></label>
  <label>프로필 글<textarea name="profile_text" maxlength="200">${escapeHtml(values.profile_text ?? owner.profile_text)}</textarea></label>
  ${errorFor === 'profile' && error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
  <button class="button button--primary" type="submit">저장</button>
</form>` : '';
  return `<div class="tab-panel profile-panel">
  <div class="profile-hero">${profileSvg(true)}<h2>${escapeHtml(owner.nickname)}</h2><p>@${escapeHtml(owner.id)}</p></div>
  <dl class="profile-details">
    <div><dt>아이디</dt><dd>${escapeHtml(owner.id)}</dd></div>
    <div><dt>가입일</dt><dd>${formatDate(new Date(owner.created_at))}</dd></div>
    <div><dt>TODAY IS</dt><dd>${escapeHtml(owner.mood)}${owner.mood_message ? ` · ${escapeHtml(owner.mood_message)}` : ''}</dd></div>
  </dl>
  <section class="full-profile"><h3>프로필 글</h3><p>${escapeHtml(owner.profile_text)}</p></section>
  ${form}
</div>`;
}

function deleteForm(action, label = '삭제') {
  return `<form method="post" action="${action}" data-confirm="삭제할까요?"><button class="link-button" type="submit">${label}</button></form>`;
}

function diaryPanel(owner, currentUser, data, error, errorFor, values) {
  const isOwner = currentUser.id === owner.id;
  const ownerPath = `/hompy/${encodeURIComponent(owner.id)}`;
  if (data.diaryDetail) {
    const entry = data.diaryDetail;
    return `<div class="tab-panel content-panel">
  <a class="back-link" href="${hompyUrl(owner.id, 'diary')}">← 다이어리 목록</a>
  <article class="content-detail">
    <h2>${escapeHtml(entry.title)}</h2>
    <div class="content-meta"><time datetime="${escapeHtml(entry.diary_date)}">${dateKeyLabel(entry.diary_date)}</time><span class="visibility">${escapeHtml(entry.visibility)}</span>${isOwner ? deleteForm(`${ownerPath}/diary/${entry.id}/delete`) : ''}</div>
    <p class="content-body">${escapeHtml(entry.body)}</p>
  </article>
</div>`;
  }
  const form = isOwner ? `<details class="write-box" open><summary>다이어리 쓰기</summary>
  <form class="content-form" method="post" action="${ownerPath}/diary">
    <div class="form-row"><label>날짜<input type="date" name="date" value="${escapeHtml(values.date ?? koreaDateKey())}" required></label><label>제목<input type="text" name="title" maxlength="50" value="${escapeHtml(values.title ?? '')}" required></label></div>
    <label>본문<textarea name="body" maxlength="5000" required placeholder="오늘의 이야기를 적어 주세요">${escapeHtml(values.body ?? '')}</textarea></label>
    <label>공개 범위<select name="visibility">${diaryVisibilities.map((visibility) => `<option value="${visibility}"${visibility === (values.visibility ?? '전체') ? ' selected' : ''}>${visibility}</option>`).join('')}</select></label>
    ${errorFor === 'diary' && error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
    <button class="button button--primary" type="submit">확인</button>
  </form></details>` : '';
  const entries = data.diaries.length ? data.diaries.map((entry) => `<details class="content-entry">
  <summary><span>${escapeHtml(entry.title)}</span><span class="visibility">${escapeHtml(entry.visibility)}</span><time datetime="${escapeHtml(entry.diary_date)}">${dateKeyLabel(entry.diary_date)}</time></summary>
  <p class="content-body">${escapeHtml(entry.body)}</p>
  ${isOwner ? deleteForm(`${ownerPath}/diary/${entry.id}/delete`) : ''}
</details>`).join('') : '<p class="empty">아직 다이어리가 없습니다.</p>';
  return `<div class="tab-panel content-panel">${form}<div class="content-list" id="diary-list">${entries}</div></div>`;
}

function boardPanel(owner, currentUser, data, error, errorFor, values) {
  const isOwner = currentUser.id === owner.id;
  const ownerPath = `/hompy/${encodeURIComponent(owner.id)}`;
  if (data.boardDetail) {
    const entry = data.boardDetail;
    return `<div class="tab-panel content-panel">
  <a class="back-link" href="${hompyUrl(owner.id, 'board')}">← 게시판 목록</a>
  <article class="content-detail">
    <h2>${escapeHtml(entry.title)}</h2>
    <div class="content-meta"><time datetime="${escapeHtml(entry.created_at)}">${formatDateTime(new Date(entry.created_at))}</time>${isOwner ? deleteForm(`${ownerPath}/board/${entry.id}/delete`) : ''}</div>
    <p class="content-body">${escapeHtml(entry.body)}</p>
  </article>
</div>`;
  }
  const form = isOwner ? `<details class="write-box" open><summary>게시판 글 쓰기</summary>
  <form class="content-form" method="post" action="${ownerPath}/board">
    <label>제목<input type="text" name="title" maxlength="50" value="${escapeHtml(values.title ?? '')}" required></label>
    <label>본문<textarea name="body" maxlength="3000" required placeholder="이야기를 남겨 주세요">${escapeHtml(values.body ?? '')}</textarea></label>
    ${errorFor === 'board' && error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
    <button class="button button--primary" type="submit">확인</button>
  </form></details>` : '';
  const entries = data.boards.length ? data.boards.map((entry) => `<article class="content-entry board-entry">
  <a class="entry-title" href="${detailUrl(owner.id, 'board', 'board', entry.id)}">${escapeHtml(entry.title)}</a>
  <time datetime="${escapeHtml(entry.created_at)}">${formatDate(new Date(entry.created_at))}</time>
</article>`).join('') : '<p class="empty">아직 게시판 글이 없습니다.</p>';
  return `<div class="tab-panel content-panel">${form}<div class="content-list" id="board-list">${entries}</div></div>`;
}

function photoUploadForm(owner, error, errorFor, values) {
  return `<details class="write-box photo-upload-box" open><summary>사진 올리기</summary>
  <form class="content-form upload-form" method="post" action="/hompy/${encodeURIComponent(owner.id)}/photo" enctype="multipart/form-data">
    <label>사진<input type="file" name="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" required></label>
    <label>제목<input type="text" name="title" maxlength="30" value="${escapeHtml(values.title ?? '')}" required></label>
    <small>PNG·JPEG만, 한 장 200KB 이하</small>
    ${errorFor === 'photo-upload' && error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
    <button class="button button--primary" type="submit">올리기</button>
  </form></details>`;
}

function commentSection(owner, currentUser, photo, error, errorFor, commentDraft) {
  const isOwner = currentUser.id === owner.id;
  const ownerPath = `/hompy/${encodeURIComponent(owner.id)}`;
  const comments = photo.comments.length ? photo.comments.map((comment) => {
    const canDelete = currentUser.id === comment.author_id || isOwner;
    return `<article class="comment-entry">
  <div class="comment-meta"><a class="author-link" href="/hompy/${encodeURIComponent(comment.author_id)}?tab=home">${escapeHtml(comment.nickname)}</a><time datetime="${escapeHtml(comment.created_at)}">${formatDateTime(new Date(comment.created_at))}</time>${canDelete ? deleteForm(`${ownerPath}/photo/${photo.id}/comments/${comment.id}/delete`) : ''}</div>
  <p class="comment-body">${escapeHtml(comment.body)}</p>
</article>`;
  }).join('') : '<p class="empty">아직 댓글이 없습니다.</p>';
  return `<section class="comment-section" id="comments">
  <h3>댓글 <span>[${photo.comments.length}]</span></h3>
  <div class="comment-list">${comments}</div>
  <form class="comment-form" method="post" action="${ownerPath}/photo/${photo.id}/comments">
    <label for="comment-body">댓글 남기기</label>
    <div><input id="comment-body" type="text" name="body" maxlength="100" value="${escapeHtml(commentDraft)}" required placeholder="한 줄 댓글을 남겨 주세요"><button class="button button--primary" type="submit">확인</button></div>
    ${errorFor === 'comment' && error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
  </form>
</section>`;
}

function photoPanel(owner, currentUser, data, error, errorFor, values, commentDraft) {
  const isOwner = currentUser.id === owner.id;
  const ownerPath = `/hompy/${encodeURIComponent(owner.id)}`;
  if (data.photoDetail) {
    const photo = data.photoDetail;
    return `<div class="tab-panel photo-panel">
  <a class="back-link" href="${hompyUrl(owner.id, 'photo')}">← 사진첩 목록</a>
  <article class="photo-detail">
    <img class="photo-large" src="/uploads/${encodeURIComponent(photo.stored_name)}" alt="${escapeHtml(photo.title)}">
    <div class="photo-detail-title"><h2>${escapeHtml(photo.title)}</h2>${isOwner ? deleteForm(`${ownerPath}/photo/${photo.id}/delete`) : ''}</div>
    <time datetime="${escapeHtml(photo.created_at)}">${formatDate(new Date(photo.created_at))}</time>
  </article>
  ${commentSection(owner, currentUser, photo, error, errorFor, commentDraft)}
</div>`;
  }
  const upload = isOwner ? photoUploadForm(owner, error, errorFor, values) : '';
  const photos = data.photos.length ? data.photos.map((photo) => `<article class="photo-card">
  <a class="photo-thumb-link" href="${detailUrl(owner.id, 'photo', 'photo', photo.id)}"><img class="photo-thumb" src="/uploads/${encodeURIComponent(photo.stored_name)}" alt="${escapeHtml(photo.title)}" loading="lazy"></a>
  <div class="photo-card-title"><a href="${detailUrl(owner.id, 'photo', 'photo', photo.id)}">${escapeHtml(photo.title)}</a><span class="comment-count">[${Number(photo.comment_count)}]</span></div>
  <time datetime="${escapeHtml(photo.created_at)}">${formatDate(new Date(photo.created_at))}</time>
</article>`).join('') : '<p class="empty photo-empty">아직 사진이 없습니다.</p>';
  return `<div class="tab-panel photo-panel">${upload}<div class="photo-grid" id="photo-list">${photos}</div></div>`;
}

function guestbookPanel(owner, currentUser, data, error, draft) {
  const canDelete = (entry) => currentUser.id === entry.author_id || currentUser.id === owner.id;
  const entries = data.entries.length ? data.entries.map((entry, index) => `<article class="guestbook-entry">
  <div class="guestbook-meta"><span class="entry-number">${data.totalEntries - data.offset - index}</span><a class="author-link" href="/hompy/${encodeURIComponent(entry.author_id)}?tab=home">${escapeHtml(entry.nickname)}</a><time datetime="${escapeHtml(entry.created_at)}">${formatDateTime(new Date(entry.created_at))}</time>${canDelete(entry) ? `<form method="post" action="/hompy/${encodeURIComponent(owner.id)}/guestbook/${entry.id}/delete" data-confirm="삭제할까요?"><button class="link-button" type="submit">삭제</button></form>` : ''}</div>
  <p class="guestbook-body">${escapeHtml(entry.body)}</p>
</article>`).join('') : '<p class="empty guestbook-empty">아직 방명록이 없습니다.</p>';
  const pages = Array.from({ length: data.pageCount }, (_, index) => index + 1).map((page) => page === data.page
    ? `<span class="page-current" aria-current="page">${page}</span>`
    : `<a href="${hompyUrl(owner.id, 'guestbook', page)}">${page}</a>`).join(' ');
  return `<div class="tab-panel guestbook-panel">
  <form class="guestbook-form" method="post" action="/hompy/${encodeURIComponent(owner.id)}/guestbook">
    <label for="guestbook-body">방명록 남기기</label>
    <textarea id="guestbook-body" name="body" maxlength="500" required placeholder="따뜻한 마음을 남겨 주세요">${escapeHtml(draft)}</textarea>
    <div class="guestbook-form-bottom"><span class="char-count" data-char-count>0/500</span>${error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}<button class="button button--primary" type="submit">확인</button></div>
  </form>
  <div class="guestbook-list" id="guestbook-list">${entries}</div>
  <nav class="pagination" aria-label="방명록 페이지">${pages}</nav>
</div>`;
}

function ilchonArea(owner, currentUser, data, error, errorFor, values) {
  if (!currentUser) return '';
  const ownerPath = `/hompy/${encodeURIComponent(owner.id)}`;
  const message = errorFor === 'ilchon' && error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : '';
  if (currentUser.id === owner.id) {
    return `<section class="ilchon-area"><h3>일촌</h3><a href="/ilchon">일촌 관리</a><span class="ilchon-count">받은 신청 ${Number(data.ilchonIncoming)}</span>${message}</section>`;
  }
  if (data.viewerFriendName) {
    return `<section class="ilchon-area"><h3>일촌</h3><span class="ilchon-friend">일촌 · ${escapeHtml(data.viewerFriendName)}</span>${message}</section>`;
  }
  if (data.pendingRequest) {
    const incoming = data.pendingRequest.recipient_id === currentUser.id;
    return `<section class="ilchon-area"><h3>일촌</h3><span>신청 중</span>${incoming ? '<a href="/ilchon">받은 신청 확인</a>' : ''}${message}</section>`;
  }
  return `<section class="ilchon-area"><h3>일촌</h3><details class="write-box ilchon-box"${errorFor === 'ilchon' ? ' open' : ''}>
  <summary class="button">일촌 맺기</summary>
  <form class="content-form" method="post" action="${ownerPath}/ilchon">
    <label>메시지<textarea name="message" maxlength="100">${escapeHtml(values.message ?? '')}</textarea></label>
    <label>내가 상대를 부를 이름<input type="text" name="sender_name" maxlength="10" value="${escapeHtml(values.sender_name ?? '')}" required></label>
    <label>상대가 나를 부를 이름<input type="text" name="recipient_name" maxlength="10" value="${escapeHtml(values.recipient_name ?? '')}" required></label>
    ${message}
    <button class="button button--primary" type="submit">신청</button>
  </form>
</details></section>`;
}

function waveArea(owner, data) {
  const options = data.ilchonFriends.map((friend) => `<option value="/hompy/${encodeURIComponent(friend.id)}?tab=home">${escapeHtml(friend.nickname)}(${escapeHtml(friend.call_name)})</option>`).join('');
  return `<section class="wave-area"><label><select name="wave" data-wave-select><option value="">일촌 파도타기</option>${options}</select></label>
  <form method="get" action="/hompy/${encodeURIComponent(owner.id)}/random"><button class="button" type="submit">랜덤 파도타기</button></form>
</section>`;
}

function leftColumn(owner, currentUser, data, error, errorFor, ilchonValues) {
  return `<aside class="profile-column">
  <div class="profile-frame">${profileSvg()}</div>
  <p class="mood"><span>TODAY IS</span> <strong>${escapeHtml(owner.mood)}</strong>${owner.mood_message ? ` · ${escapeHtml(owner.mood_message)}` : ''}</p>
  <p class="profile-copy">${escapeHtml(owner.profile_text)}</p>
  <p class="profile-nickname">${escapeHtml(owner.nickname)}</p>
  ${ilchonArea(owner, currentUser, data, error, errorFor, ilchonValues)}
  ${waveArea(owner, data)}
</aside>`;
}

function rightTabs(ownerId, activeTab) {
  return `<nav class="hompy-tabs" aria-label="미니홈피 메뉴">${tabs.map(([key, label]) => `<a class="tab-link${key === activeTab ? ' selected' : ''}"${key === activeTab ? ' aria-current="page"' : ''} href="${hompyUrl(ownerId, key)}">${label}</a>`).join('')}</nav>`;
}

export function renderHompy({ currentUser, owner, data, error = '', errorFor = '', draft = '', values = {}, commentDraft = '', ilchonValues = {} }) {
  let panel;
  if (data.tab === 'home') panel = homePanel(owner, currentUser, data);
  else if (data.tab === 'profile') panel = profilePanel(owner, currentUser, error, errorFor, values);
  else if (data.tab === 'diary') panel = diaryPanel(owner, currentUser, data, error, errorFor, values);
  else if (data.tab === 'photo') panel = photoPanel(owner, currentUser, data, error, errorFor, values, commentDraft);
  else if (data.tab === 'guestbook') panel = guestbookPanel(owner, currentUser, data, error, draft);
  else if (data.tab === 'board') panel = boardPanel(owner, currentUser, data, error, errorFor, values);
  else panel = '<div class="tab-panel ready-panel"><p>준비 중입니다</p></div>';
  const content = `<main class="hompy-window" aria-label="${escapeHtml(owner.title)}">
  <header class="hompy-top">
    <div class="visit-counts"><span>TODAY <strong>${number(data.today)}</strong></span><i>|</i><span>TOTAL <strong>${number(owner.total_visits)}</strong></span></div>
    <h1>${escapeHtml(owner.title)}</h1><span></span>
  </header>
  <div class="hompy-main">
    ${leftColumn(owner, currentUser, data, error, errorFor, ilchonValues)}
    <section class="hompy-content">${panel}</section>
    ${rightTabs(owner.id, data.tab)}
  </div>
</main>`;
  return layout({ title: owner.title, bodyClass: 'hompy-page', content, styles: data.tab === 'home' ? ['/room.css'] : [] });
}
