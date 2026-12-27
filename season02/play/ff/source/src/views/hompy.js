'use strict';
const { basePage } = require('./layout');
const { escapeHtml, nl2br, formatNumber } = require('../util/html');
const { profileArtSvg, moodSwatch } = require('../util/art');
const { kstDateTime } = require('../time');

const TABS = [
  { key: 'home', label: '홈' },
  { key: 'profile', label: '프로필' },
  { key: 'diary', label: '다이어리' },
  { key: 'photo', label: '사진첩' },
  { key: 'guestbook', label: '방명록' },
  { key: 'board', label: '게시판' },
];


function hompyPage({ owner, viewer, tab, flash, data }) {
  const title = `${owner.nickname}님의 미니홈피`;
  const canWrite = Boolean(viewer);
  const isOwner = Boolean(viewer && viewer.id === owner.id);

  const nav = TABS.map(
    (t) =>
      `<a class="tab${t.key === tab ? ' active' : ''}" href="/hompy/${encodeURIComponent(owner.username)}?tab=${t.key}" target="_self">${escapeHtml(t.label)}</a>`
  ).join('\n');

  const body = renderBody({ owner, viewer, tab, flash, canWrite, isOwner, data: data || {} });
  const ilchonBox = ilchonBoxHtml({ owner, viewer, isOwner, status: (data && data.ilchonStatus) || null });

  const content = `<div class="hompy-wrap">
<div class="hompy-window" data-owner="${escapeHtml(owner.username)}" data-logged-in="${viewer ? '1' : '0'}">
  <div class="hw-top">
    <div class="counters"><span>TODAY</span> <strong>${formatNumber(owner.todayVisits)}</strong> <em>|</em> <span>TOTAL</span> <strong>${formatNumber(owner.totalVisits)}</strong></div>
    <h1 class="hw-title">${escapeHtml(title)}</h1>
  </div>
  <div class="hw-main">
    <aside class="hw-left">
      <div class="frame">${profileArtSvg(owner.nickname)}</div>
      <p class="mood-line">${moodSwatch(owner.mood)}<span class="mood-label">TODAY IS</span> ${escapeHtml(owner.mood)}${owner.moodNote ? ` · ${escapeHtml(owner.moodNote)}` : ''}</p>
      <div class="profile-text">${nl2br(owner.profileText)}</div>
      <div class="hw-nick">${escapeHtml(owner.nickname)}</div>
      ${ilchonBox}
    </aside>
    <section class="hw-body">${body}</section>
    <nav class="hw-tabs">${nav}</nav>
  </div>
</div>
${canWrite ? `<div class="ilchon-dialog" id="ilchon-dialog" hidden>
  <form method="post" action="/hompy/${encodeURIComponent(owner.username)}/ilchon">
    <h3>${escapeHtml(owner.nickname)}님께 일촌 신청</h3>
    <label>메시지 <input type="text" name="message" maxlength="100" placeholder="0~100자"></label>
    <label>내가 상대를 부를 이름 <input type="text" name="nameForOther" maxlength="10" required placeholder="예: 단짝"></label>
    <label>상대가 나를 부를 이름 <input type="text" name="nameFromOther" maxlength="10" required placeholder="예: 듬직이"></label>
    <div class="dialog-row"><button type="submit" class="btn primary">신청</button><button type="button" class="btn" id="ilchon-cancel">취소</button></div>
  </form>
</div>` : ''}
</div>`;

  return basePage({
    title,
    content,
    styles: ['/css/hompy.css'],
    scripts: ['/js/hompy.js', '/js/openhompy.js'],
    bodyClass: 'hompy-body',
  });
}

function ilchonBoxHtml({ owner, viewer, isOwner, status }) {
  if (!viewer || isOwner) return '';
  if (!status || status.kind === 'none') {
    return `<div class="ilchon-box"><button type="button" class="btn tiny ilchon-apply" data-owner="${encodeURIComponent(owner.username)}">일촌 맺기</button></div>`;
  }
  if (status.kind === 'ilchon') {
    return `<div class="ilchon-box linked">일촌 · ${escapeHtml(status.myName)}</div>`;
  }
  const label = status.direction === 'sent' ? '신청 중' : '신청 받음';
  return `<div class="ilchon-box pending">${escapeHtml(label)} <a href="/ilchon">일촌 관리</a></div>`;
}

function renderBody({ owner, viewer, tab, flash, canWrite, isOwner, data }) {
  if (tab === 'home') return homePane({ owner, data });
  if (tab === 'profile') return profilePane({ owner });
  if (tab === 'diary') return diaryPane({ owner, viewer, flash, canWrite, isOwner, data });
  if (tab === 'photo') return photoPane({ owner, viewer, flash, canWrite, isOwner, data });
  if (tab === 'board') return boardPane({ owner, viewer, flash, canWrite, isOwner, data });
  if (tab === 'guestbook') return guestbookPane({ owner, viewer, guestbook: data.guestbook, flash, canWrite, isOwner });
  return `<div class="pane coming"><p>준비 중입니다</p></div>`;
}

function flashHtml(flash) {
  return flash ? `<p class="flash error">${escapeHtml(flash)}</p>` : '';
}

function homePane({ owner, data }) {
  const u = (path) => `/hompy/${encodeURIComponent(owner.username)}?tab=${path}`;
  const gbItems = (data.guestbook || [])
    .map((e) => `<li><a href="/hompy/${encodeURIComponent(e.authorUsername)}?tab=home">${escapeHtml(e.authorNickname)}</a> · ${escapeHtml(e.createdAt)}<br /><span class="excerpt">${escapeHtml(e.body.length > 40 ? e.body.slice(0, 40) + '…' : e.body)}</span></li>`)
    .join('');
  const diaryItems = (data.recentDiary || [])
    .map((e) => `<li><a href="${u(`diary&entry=${e.id}`)}">${escapeHtml(e.title)}</a> · ${escapeHtml(e.date)}</li>`)
    .join('');
  const photoItems = (data.recentPhotos || [])
    .map((p) => `<li><a href="${u(`photo&photo=${p.id}`)}">${escapeHtml(p.title)}</a> · ${escapeHtml(p.uploadedAt)}</li>`)
    .join('');
  const boardItems = (data.recentBoard || [])
    .map((p) => `<li><a href="${u(`board&post=${p.id}`)}">${escapeHtml(p.title)}</a> · ${escapeHtml(p.createdAt)}</li>`)
    .join('');
  const cells = [
    { label: '다이어리', items: diaryItems },
    { label: '사진첩', items: photoItems },
    { label: '게시판', items: boardItems },
    { label: '방명록', items: gbItems },
  ];
  return `<div class="pane home-pane"><h2>최근 게시물</h2><div class="grid2">${cells
    .map(
      (c) =>
        `<div class="cell"><h3>${escapeHtml(c.label)}</h3>${c.items ? `<ul class="recent">${c.items}</ul>` : '<p class="empty">새 글이 없습니다</p>'}</div>`
    )
    .join('')}</div></div>`;
}

function profilePane({ owner }) {
  const stamp = kstDateTime(owner.createdAt).slice(0, 10);
  return `<div class="pane profile-pane">
  <div class="big-frame">${profileArtSvg(owner.nickname)}</div>
  <table class="profile-table">
    <tr><th>닉네임</th><td>${escapeHtml(owner.nickname)}</td></tr>
    <tr><th>아이디</th><td>${escapeHtml(owner.username)}</td></tr>
    <tr><th>가입일</th><td>${stamp}</td></tr>
    <tr><th>오늘의 기분</th><td>${moodSwatch(owner.mood)} ${escapeHtml(owner.mood)}${owner.moodNote ? ` · ${escapeHtml(owner.moodNote)}` : ''}</td></tr>
    <tr><th>프로필 글</th><td class="multi">${nl2br(owner.profileText)}</td></tr>
  </table>
</div>`;
}

function guestbookPane({ owner, viewer, guestbook, flash, canWrite, isOwner }) {
  const form = canWrite
    ? `<form class="gb-form" method="post" action="/hompy/${encodeURIComponent(owner.username)}/guestbook">
      <textarea name="body" maxlength="500" rows="4" placeholder="방명록을 남겨 보세요"></textarea>
      <div class="gb-form-row"><span class="counter">0/500</span><button type="submit" class="btn primary">확인</button></div>
    </form>`
    : `<p class="login-required">방명록을 쓰려면 로그인해 주세요.</p>`;

  const flashHtml = flash ? `<p class="flash error">${escapeHtml(flash)}</p>` : '';

  const entries = guestbook.entries
    .map((e) => {
      const mayDelete = viewer && (viewer.id === e.authorUserId || viewer.id === owner.id);
      return `<li class="gb-entry">
        <div class="gb-meta"><span class="gb-no">${e.number}</span>
          <a class="gb-author" href="/hompy/${encodeURIComponent(e.authorUsername)}?tab=home">${escapeHtml(e.authorNickname)}</a>
          <span class="gb-time">${escapeHtml(e.createdAt)}</span>
        </div>
        <div class="gb-body">${nl2br(e.body)}</div>
        ${mayDelete ? `<button type="button" class="btn tiny gb-del" data-entry="${e.id}" data-owner="${encodeURIComponent(owner.username)}">삭제</button>` : ''}
      </li>`;
    })
    .join('');

  const pages = [];
  for (let i = 1; i <= guestbook.pages; i++) {
    pages.push(`<a class="pagenum${i === guestbook.page ? ' active' : ''}" href="/hompy/${encodeURIComponent(owner.username)}?tab=guestbook&page=${i}">${i}</a>`);
  }

  return `<div class="pane gb-pane">
    <h2>방명록</h2>
    ${flashHtml}
    ${form}
    <ul class="gb-list">${entries || '<li class="empty">방명록이 없습니다.</li>'}</ul>
    <div class="pager">${pages.join('')}</div>
  </div>`;
}

function diaryPane({ owner, viewer, flash, canWrite, isOwner, data }) {
  const base = `/hompy/${encodeURIComponent(owner.username)}`;
  if (data.detail) {
    const e = data.detail;
    return `<div class="pane diary-pane">
      <h2>다이어리</h2>
      ${flashHtml(flash)}
      <article class="entry-detail">
        <h3>${escapeHtml(e.title)} <span class="vis vis-${e.visibility}">${escapeHtml(e.visibilityLabel)}</span></h3>
        <p class="meta">${escapeHtml(e.entryDate)} · 작성 ${escapeHtml(e.createdAt)}</p>
        <div class="entry-body">${nl2br(e.body)}</div>
        <a class="btn tiny" href="${base}?tab=diary">목록</a>
      </article>
    </div>`;
  }
  const form = isOwner
    ? `<form class="write-form" method="post" action="${base}/diary">
        <label>날짜 <input type="date" name="date" required></label>
        <label>제목 <input type="text" name="title" maxlength="50" required placeholder="제목"></label>
        <label>공개 범위
          <select name="visibility">
            <option value="public" selected>전체</option>
            <option value="friends">일촌</option>
            <option value="private">비공개</option>
          </select>
        </label>
        <textarea name="body" maxlength="5000" rows="4" placeholder="오늘의 기록을 적어 보세요"></textarea>
        <div class="gb-form-row"><span class="counter">0/5000</span><button type="submit" class="btn primary">저장</button></div>
      </form>`
    : isOwner === false && canWrite
      ? `<p class="login-required">다이어리는 홈피 주인만 쓸 수 있습니다.</p>`
      : `<p class="login-required">다이어리를 쓰려면 로그인해 주세요.</p>`;
  const entries = (data.entries || [])
    .map(
      (e) => `<li class="entry-row">
        <a class="entry-title" href="${base}?tab=diary&entry=${e.id}">${escapeHtml(e.title)}</a>
        <span class="vis vis-${e.visibility}">${escapeHtml(e.visibilityLabel)}</span>
        <span class="entry-date">${escapeHtml(e.entryDate)}</span>
        ${isOwner ? `<button type="button" class="btn tiny del-btn" data-kind="diary" data-id="${e.id}" data-owner="${encodeURIComponent(owner.username)}">삭제</button>` : ''}
      </li>`
    )
    .join('');
  return `<div class="pane diary-pane">
    <h2>다이어리</h2>
    ${flashHtml(flash)}
    ${form}
    <ul class="entry-list">${entries || '<li class="empty">다이어리 글이 없습니다.</li>'}</ul>
  </div>`;
}

function boardPane({ owner, viewer, flash, canWrite, isOwner, data }) {
  const base = `/hompy/${encodeURIComponent(owner.username)}`;
  if (data.detail) {
    const p = data.detail;
    return `<div class="pane board-pane">
      <h2>게시판</h2>
      ${flashHtml(flash)}
      <article class="entry-detail">
        <h3>${escapeHtml(p.title)}</h3>
        <p class="meta">${escapeHtml(p.createdAt)}</p>
        <div class="entry-body">${nl2br(p.body)}</div>
        <a class="btn tiny" href="${base}?tab=board">목록</a>
      </article>
    </div>`;
  }
  const form = isOwner
    ? `<form class="write-form" method="post" action="${base}/board">
        <label>제목 <input type="text" name="title" maxlength="50" required placeholder="제목"></label>
        <textarea name="body" maxlength="3000" rows="4" placeholder="글 내용을 적어 주세요"></textarea>
        <div class="gb-form-row"><span class="counter">0/3000</span><button type="submit" class="btn primary">등록</button></div>
      </form>`
    : canWrite
      ? `<p class="login-required">게시판은 홈피 주인만 쓸 수 있습니다.</p>`
      : `<p class="login-required">로그인 후 열람할 수 있습니다.</p>`;
  const posts = (data.posts || [])
    .map(
      (p) => `<li class="entry-row">
        <a class="entry-title" href="${base}?tab=board&post=${p.id}">${escapeHtml(p.title)}</a>
        <span class="entry-date">${escapeHtml(p.createdAt)}</span>
        ${isOwner ? `<button type="button" class="btn tiny del-btn" data-kind="board" data-id="${p.id}" data-owner="${encodeURIComponent(owner.username)}">삭제</button>` : ''}
      </li>`
    )
    .join('');
  return `<div class="pane board-pane">
    <h2>게시판</h2>
    ${flashHtml(flash)}
    ${form}
    <ul class="entry-list">${posts || '<li class="empty">게시판 글이 없습니다.</li>'}</ul>
  </div>`;
}

function photoPane({ owner, viewer, flash, canWrite, isOwner, data }) {
  const base = `/hompy/${encodeURIComponent(owner.username)}`;
  if (data.detail) {
    const p = data.detail;
    return `<div class="pane photo-pane">
      <h2>사진첩</h2>
      ${flashHtml(flash)}
      <figure class="photo-detail">
        <img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.title)}">
        <figcaption>${escapeHtml(p.title)} · ${escapeHtml(p.createdAt)}</figcaption>
      </figure>
      <a class="btn tiny" href="${base}?tab=photo">목록</a>
    </div>`;
  }
  const form = isOwner
    ? `<form class="upload-form" method="post" action="${base}/photo" enctype="multipart/form-data">
        <label>제목 <input type="text" name="title" maxlength="30" required placeholder="사진 제목"></label>
        <label>파일 <input type="file" name="image" accept="image/png,image/jpeg" required></label>
        <p class="hint">PNG·JPEG · 200KB 이하</p>
        <button type="submit" class="btn primary">올리기</button>
      </form>`
    : canWrite
      ? `<p class="login-required">사진은 홈피 주인만 올릴 수 있습니다.</p>`
      : `<p class="login-required">로그인 후 열람할 수 있습니다.</p>`;
  const grid = (data.photos || [])
    .map(
      (p) => `<li class="photo-cell">
        <a href="${base}?tab=photo&photo=${p.id}"><img class="thumb" src="${escapeHtml(p.url)}" alt="${escapeHtml(p.title)}" loading="lazy"></a>
        <span class="photo-title">${escapeHtml(p.title)}</span>
        ${isOwner ? `<button type="button" class="btn tiny del-btn" data-kind="photo" data-id="${p.id}" data-owner="${encodeURIComponent(owner.username)}">삭제</button>` : ''}
      </li>`
    )
    .join('');
  return `<div class="pane photo-pane">
    <h2>사진첩</h2>
    ${flashHtml(flash)}
    ${form}
    <ul class="photo-grid">${grid || '<li class="empty">올린 사진이 없습니다.</li>'}</ul>
  </div>`;
}

module.exports = { hompyPage, TABS };
