'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { getDb } = require('./db');
const config = require('./config');
const { escapeHtml, formatNumber, TABS, layout } = require('./views');
const store = require('./store');
const { seoulDateOnly, seoulDateTime, getUserByUsername, getVisitorsToday, listGuestbook, getLatestGuestbookEntry } = store;

const DEFAULT_PROFILE_SVG = `
<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" class="profile-art" role="img" aria-label="기본 프로필 그림">
  <rect x="0" y="0" width="160" height="160" fill="#eaf4fb"/>
  <circle cx="80" cy="52" r="34" fill="#f7d9b0"/>
  <path d="M20 150c6-40 30-56 60-56s54 16 60 56z" fill="#8fbcd4"/>
  <circle cx="68" cy="48" r="4.5" fill="#4a3b2a"/>
  <circle cx="94" cy="48" r="4.5" fill="#4a3b2a"/>
  <path d="M66 66q14 12 28 0" stroke="#c96b3f" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <circle cx="56" cy="60" r="6" fill="#f4b8ae" opacity=".7"/>
  <circle cx="106" cy="60" r="6" fill="#f4b8ae" opacity=".7"/>
  <path d="M46 22q10-14 22-6" stroke="#8fbcd4" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`;

function miniLogo() {
  return `
<a class="logo" href="/">
  <span class="logo-mark" aria-hidden="true">
    <svg viewBox="0 0 48 48" width="34" height="34">
      <rect x="3" y="9" width="42" height="30" rx="6" fill="#ffffff" stroke="#f0954a" stroke-width="2.5"/>
      <path d="M11 27c5-9 9-9 13 0s8 9 13 0" stroke="#7fb2d4" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <circle cx="16" cy="18" r="3" fill="#f0954a"/>
    </svg>
  </span>
  <span class="logo-text">짭이월드</span>
</a>`;
}

function renderMain({ user, notice }) {
  let content;
  if (!user) {
    content = `
<div class="page">
  <header class="site-head">${miniLogo()}<span class="site-slogan">미니홈피로 만나는 조그만 세상</span></header>
  ${notice ? `<p class="error" role="alert">${escapeHtml(notice)}</p>` : ''}
  <div class="main-cols">
    <section class="box login-box">
      <h2>로그인</h2>
      <form method="post" action="/login" class="stack">
        <label>아이디<input type="text" name="username" maxlength="16" autocomplete="username" required></label>
        <label>비밀번호<input type="password" name="password" maxlength="72" autocomplete="current-password" required></label>
        <div class="row"><button type="submit" class="btn">로그인</button><a class="link" href="/signup">회원가입</a></div>
      </form>
    </section>
    <section class="box intro-box">
      <h2>짭이월드가 뭐예요?</h2>
      <p>나만의 작은 홈페이지를 만들고 기분·프로필 글·방명록을 나눠요.</p>
      <ul class="dots">
        <li>미니홈피 창에서 홈·프로필·방명록을 볼 수 있어요</li>
        <li>친구의 미니홈피 주소는 <code>/hompy/아이디</code> 예입니다</li>
        <li>방명록에는 로그인한 누구나 글을 남길 수 있어요</li>
      </ul>
    </section>
  </div>
  <footer class="site-foot">짭이월드 · 시험용 오마주 화면 · 실제 서비스와 무관</footer>
</div>`;
  } else {
    const incomingCount = store.countIncomingRequests(user.id);
    content = `
<div class="page">
  <header class="site-head">${miniLogo()}
    <span class="head-right"><span class="hello">${escapeHtml(user.nickname)}님, 안녕하세요</span>
      <form method="post" action="/logout" class="inline"><button type="submit" class="btn small">로그아웃</button></form>
    </span>
  </header>
  <div class="main-cols">
    <section class="box intro-box">
      <h2>${escapeHtml(user.nickname)}님의 미니홈피</h2>
      <p>TODAY ${formatNumber(getVisitorsToday(user.id))} | TOTAL ${formatNumber(user.total_visits)}</p>
      <p><button type="button" class="btn primary" data-open-hompy="/hompy/${encodeURIComponent(user.username)}?tab=home">내 미니홈피 열기</button>
        <a class="link" href="/ilchon">일촌 관리${incomingCount ? ` (${incomingCount})` : ''}</a></p>
      <p class="mini-note">새 창(900×600)으로 열립니다. 팝업이 막히면 이 탭에서 열어요.</p>
    </section>
    <section class="box intro-box">
      <h2>둘러보기</h2>
      <ul class="dots">
        ${['minjun', 'soyeon', 'jiho'].map((u) => {
          const person = getUserByUsername(u);
          if (!person) return '';
          return `<li><a href="/hompy/${encodeURIComponent(person.username)}?tab=home">${escapeHtml(person.nickname)}님의 미니홈피</a></li>`;
        }).join('')}
      </ul>
    </section>
  </div>
  <footer class="site-foot">짭이월드 · 시험용 오마주 화면 · 실제 서비스와 무관</footer>
</div>`;
  }
  return layout({ title: '짭이월드', bodyClass: 'page-main', content });
}

function renderSignup({ error, values }) {
  const v = values || {};
  const content = `
<div class="page">
  <header class="site-head">${miniLogo()}<span class="site-slogan">새 미니홈피 만들기</span></header>
  <section class="box login-box wide">
    <h2>회원가입</h2>
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    <form method="post" action="/signup" class="stack">
      <label>아이디(소문자·숫자·밑줄 4~16자)<input type="text" name="username" maxlength="16" value="${escapeHtml(v.username || '')}" required></label>
      <label>닉네임(2~10자)<input type="text" name="nickname" maxlength="10" value="${escapeHtml(v.nickname || '')}" required></label>
      <label>비밀번호(8자 이상, 영문·숫자 각 1자 이상)<input type="password" name="password" maxlength="72" autocomplete="new-password" required></label>
      <label>비밀번호 확인<input type="password" name="passwordConfirm" maxlength="72" autocomplete="new-password" required></label>
      <div class="row"><button type="submit" class="btn primary">가입하기</button><a class="link" href="/">돌아가기</a></div>
    </form>
  </section>
  <footer class="site-foot">짭이월드 · 시험용 오마주 화면</footer>
</div>`;
  return layout({ title: '회원가입 - 짭이월드', bodyClass: 'page-main', content });
}

function renderHompyWindow({ owner, viewer, tab, guestbookPage, error, detailId, notice }) {
  const today = getVisitorsToday(owner.id);
  const activeTab = TABS.some((t) => t.key === tab) ? tab : 'home';
  const tabsHtml = TABS.map(
    (t) => `<a class="tab${t.key === activeTab ? ' active' : ''}" href="/hompy/${encodeURIComponent(owner.username)}?tab=${t.key}">${escapeHtml(t.label)}</a>`
  ).join('');
  const ilchonState = viewer ? store.getIlchonName(owner.id, viewer.id) : null;
  const pending = Boolean(viewer) && (store.hasPendingRequestBetween(owner.id, viewer.id) || store.areIlchon(owner.id, viewer.id));

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${escapeHtml(owner.hompy_title)}</title>
<link rel="stylesheet" href="/assets/hompy.css">
</head>
<body class="hompy-body">
<div class="hompy-window">
  <div class="hw-top">
    <span class="hw-count">TODAY ${formatNumber(today)} <em>|</em> TOTAL ${formatNumber(owner.total_visits)}</span>
    <span class="hw-title">${escapeHtml(owner.hompy_title)}</span>
    <span class="hw-tools"><a href="/" class="mini-link">메인</a>${viewer ? '<a href="/logout" class="mini-link" data-logout>로그아웃</a>' : '<a href="/" class="mini-link">로그인</a>'}</span>
  </div>
  <div class="hw-main">
    <aside class="hw-left">
      <div class="frame">${DEFAULT_PROFILE_SVG}</div>
      <p class="mood"><strong>TODAY IS</strong> ${escapeHtml(owner.mood)}${owner.mood_note ? ` · ${escapeHtml(owner.mood_note)}` : ''}</p>
      <p class="profile-text">${escapeHtml(owner.profile_text)}</p>
      <p class="nick">${escapeHtml(owner.nickname)}</p>
      ${renderIlchonCorner({ owner, viewer, ilchonState, pending })}
      ${renderWaveBox({ owner, viewer })}
    </aside>
    <section class="hw-content" data-owner="${escapeHtml(owner.username)}" data-tab="${escapeHtml(activeTab)}">
      ${renderTabContent({ owner, viewer, tab: activeTab, guestbookPage, error, detailId, notice })}
    </section>
    <nav class="hw-tabs">${tabsHtml}</nav>
  </div>
</div>
<script src="/assets/hompy.js"></script>
</body>
</html>`;
}

function renderIlchonCorner({ owner, viewer, ilchonState, pending }) {
  if (!viewer) return '';
  if (viewer.id === owner.id) {
    const incoming = store.countIncomingRequests(owner.id);
    return `<p class="ilchon-corner self"><a class="btn small" href="/ilchon">일촌 관리${incoming ? ` (${incoming})` : ''}</a></p>`;
  }
  if (ilchonState) {
    return `<p class="ilchon-corner"><span class="ilchon-on">일촌 · ${escapeHtml(ilchonState)}</span> <a class="mini-link" href="/ilchon">일촌 관리</a></p>`;
  }
  if (pending) {
    return `<p class="ilchon-corner"><span class="ilchon-wait">신청 중</span> <a class="mini-link" href="/ilchon">일촌 관리</a></p>`;
  }
  return `<p class="ilchon-corner">
    <button type="button" class="btn small primary" data-ilchon-open>일촌 맺기</button>
    <a class="mini-link" href="/ilchon">일촌 관리</a>
    <span class="ilchon-form" hidden>
      <form method="post" action="/hompy/${encodeURIComponent(owner.username)}/ilchon" class="stack">
        <label>메시지(100자까지)<input type="text" name="message" maxlength="100"></label>
        <label>내가 상대를 부를 이름(1~10자)<input type="text" name="from_name" maxlength="10" required></label>
        <label>상대가 나를 부를 이름(1~10자)<input type="text" name="to_name" maxlength="10" required></label>
        <div class="row end"><button type="submit" class="btn small primary">신청</button></div>
      </form>
    </span>
  </p>`;
}

function renderWaveBox({ owner, viewer }) {
  const relations = store.listIlchon(owner.id);
  const options = relations
    .filter((r) => !viewer || r.other_id !== viewer.id)
    .map((r) => `<option value="/hompy/${encodeURIComponent(r.username)}?tab=home">${escapeHtml(`${r.nickname}(${r.my_name})`)}</option>`)
    .join('');
  const randomTarget = `/hompy/${encodeURIComponent(owner.username)}/random`;
  return `<div class="wave-box">
    <select id="wave-select" aria-label="일촌 파도타기">
      <option value="">일촌 파도타기</option>${options}
    </select>
    <button type="button" class="btn tiny" id="wave-random" data-wave-url="${escapeHtml(randomTarget)}">랜덤 파도타기</button>
  </div>`;
}

function renderTabContent({ owner, viewer, tab, guestbookPage, error, detailId, notice }) {
  if (tab === 'profile') return renderProfileTab({ owner, viewer, error });
  if (tab === 'guestbook') return renderGuestbookTab({ owner, viewer, page: guestbookPage, error });
  if (tab === 'home') return renderHomeTab({ owner, viewer, error, notice });
  if (tab === 'diary') return renderDiaryTab({ owner, viewer, error, notice, detailId });
  if (tab === 'photo') return renderPhotoTab({ owner, viewer, error, notice, detailId });
  if (tab === 'board') return renderBoardTab({ owner, viewer, error, notice, detailId });
  return `<div class="soon"><h3>${escapeHtml(labelOf(tab))}</h3><p>준비 중입니다</p></div>`;
}

function labelOf(key) {
  const found = TABS.find((t) => t.key === key);
  return found ? found.label : key;
}

function renderHomeTab({ owner, viewer, error, notice }) {
  const ilchon = viewer ? store.areIlchon(owner.id, viewer.id) : false;
  const diaries = store.listRecentDiary(owner.id).filter((d) => store.canSeeDiary(d, viewer ? viewer.id : null, ilchon));
  const photos = store.listRecentPhotos(owner.id);
  const posts = store.listRecentBoard(owner.id);
  const guestbook = listGuestbook(owner.id, 1).entries;

  const linesOf = (rows, tab, link) => {
    if (!rows.length) return ['새 글이 없습니다'];
    return rows.map((row) => `<a href="/hompy/${encodeURIComponent(owner.username)}?tab=${tab}&id=${row.id}">${escapeHtml(row.title)}</a> <span class="cell-meta-inline">${escapeHtml(link(row))}</span>`);
  };

  const cells = [
    { title: '다이어리', lines: linesOf(diaries, 'diary', (d) => `${seoulDateOnly(d.created_at).replace(/-/g, '.')}`) },
    { title: '사진첩', lines: linesOf(photos, 'photo', (p) => `${seoulDateOnly(p.created_at).replace(/-/g, '.')}`) },
    { title: '게시판', lines: linesOf(posts, 'board', (b) => `${seoulDateTime(b.created_at)}`) },
    {
      title: '방명록',
      lines: guestbook.length
        ? guestbook.slice(0, 3).map((g) => `<a href="/hompy/${encodeURIComponent(owner.username)}?tab=guestbook">${escapeHtml(g.body.split('\n')[0])}</a> <span class="cell-meta-inline">${seoulDateTime(g.created_at)} · ${escapeHtml(g.author_nickname)}</span>`)
        : ['새 글이 없습니다'],
    },
  ];
  const cellsHtml = cells
    .map(
      (c) => `<div class="mini-cell"><h4>${escapeHtml(c.title)}</h4><ul class="cell-list">${c.lines
        .map((line) => `<li>${line}</li>`)
        .join('')}</ul></div>`
    )
    .join('');
  return `${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}<div class="home-grid">${cellsHtml}</div>`;
}

function renderProfileTab({ owner, viewer, error }) {
  const isOwner = Boolean(viewer && viewer.id === owner.id);
  const moodOptions = config.moods
    .map((m) => `<option value="${escapeHtml(m)}"${m === owner.mood ? ' selected' : ''}>${escapeHtml(m)}</option>`)
    .join('');
  const editForm = isOwner
    ? `<form method="post" action="/hompy/${encodeURIComponent(owner.username)}/profile" class="write-form">
        <div class="write-grid">
          <label>홈피 제목(1~20자)<input type="text" name="hompy_title" maxlength="20" value="${escapeHtml(owner.hompy_title)}" required></label>
          <label>기분<select name="mood">${moodOptions}</select></label>
        </div>
        <label class="block">프로필 글(0~200자)<textarea name="profile_text" rows="4" maxlength="200">${escapeHtml(owner.profile_text)}</textarea></label>
        <div class="row end"><button type="submit" class="btn primary small">저장</button></div>
      </form>`
    : '';
  return `<div class="profile-wrap">
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${editForm}
    <div class="profile-tab">
    <div class="frame big">${DEFAULT_PROFILE_SVG}</div>
    <table class="info-table"><tbody>
      <tr><th>닉네임</th><td>${escapeHtml(owner.nickname)}</td></tr>
      <tr><th>아이디</th><td>${escapeHtml(owner.username)}</td></tr>
      <tr><th>가입일</th><td>${escapeHtml(seoulDateOnly(owner.created_at).replace(/-/g, '.'))}</td></tr>
      <tr><th>오늘의 기분</th><td>${escapeHtml(owner.mood)}${owner.mood_note ? ` · ${escapeHtml(owner.mood_note)}` : ''}</td></tr>
      <tr><th>홈피 제목</th><td>${escapeHtml(owner.hompy_title)}</td></tr>
    </tbody></table>
    <div class="profile-full"><h4>프로필 글</h4><p class="keep-newline">${escapeHtml(owner.profile_text)}</p></div>
  </div>`;
}

function renderGuestbookTab({ owner, viewer, page, error }) {
  const result = listGuestbook(owner.id, page);
  const form = viewer
    ? `<form method="post" action="/hompy/${encodeURIComponent(owner.username)}/guestbook" class="gb-form">
        <textarea name="body" maxlength="500" rows="4" placeholder="방명록에 글을 남겨 주세요" data-counter></textarea>
        <div class="row between"><span class="counter" data-counter-view>0/500</span>
        <button type="submit" class="btn primary small">확인</button></div>
      </form>`
    : `<p class="mini-note">방명록에 글을 남기려면 <a href="/">로그인</a>해 주세요.</p>`;

  const pagesHtml = Array.from({ length: result.pages }, (_, i) => {
    const p = i + 1;
    return `<a class="page-link${p === result.page ? ' current' : ''}" href="/hompy/${encodeURIComponent(owner.username)}?tab=guestbook&page=${p}">${p}</a>`;
  }).join('');

  const items = result.entries.length
    ? result.entries
        .map((entry, index) => {
          const number = result.total - ((result.page - 1) * 10 + index);
          const canDelete = viewer && (viewer.id === entry.author_user_id || viewer.id === owner.id);
          return `<div class="gb-item">
            <p class="gb-meta"><span class="gb-no">${number}</span>
              <a class="author-link" href="/hompy/${encodeURIComponent(entry.author_username)}?tab=home">${escapeHtml(entry.author_nickname)}</a>
              <span class="gb-time">${seoulDateTime(entry.created_at)}</span></p>
            <p class="gb-body keep-newline">${escapeHtml(entry.body)}</p>
            ${canDelete ? `<p class="gb-actions"><button type="button" class="btn tiny danger" data-delete-entry="${entry.id}">삭제</button></p>` : ''}
          </div>`;
        })
        .join('')
    : '<p class="mini-note">방명록에 아직 글이 없습니다.</p>';

  return `<div class="gb-wrap">
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${form}
    <div class="gb-list">${items}</div>
    <div class="pager">${pagesHtml}</div>
  </div>`;
}

function dotDate(iso) {
  return seoulDateOnly(iso).replace(/-/g, '.');
}

function ownerOnlyForm({ owner, viewer, action, fields, submitLabel }) {
  if (viewer && viewer.id === owner.id) {
    return `<form method="post" action="${action}" class="write-form">${fields}
      <div class="row end"><button type="submit" class="btn primary small">${escapeHtml(submitLabel)}</button></div></form>`;
  }
  return `<p class="mini-note">이 홈피의 주인만 ${escapeHtml(submitLabel.toLowerCase())} 수 있어요.</p>`;
}

function renderDiaryTab({ owner, viewer, error, notice, detailId }) {
  const isOwner = Boolean(viewer && viewer.id === owner.id);
  const ilchon = viewer ? store.areIlchon(owner.id, viewer.id) : false;
  const entries = store.listDiary(owner.id).filter((e) => store.canSeeDiary(e, viewer ? viewer.id : null, ilchon));
  const today = store.seoulDateParts();
  const form = ownerOnlyForm({
    owner,
    viewer,
    action: `/hompy/${encodeURIComponent(owner.username)}/diary`,
    submitLabel: '저장',
    fields: `<div class="write-grid">
      <label>날짜<input type="date" name="entry_date" value="${escapeHtml(today)}" required></label>
      <label>제목(1~50자)<input type="text" name="title" maxlength="50" required></label>
      <label>공개 범위<select name="visibility">
        <option value="전체">전체</option><option value="일촌">일촌</option><option value="비공개">비공개</option>
      </select></label>
    </div>
    <label class="block">본문(1~5,000자)<textarea name="body" rows="6" maxlength="5000" required></textarea>`,
  });

  const items = entries.length
    ? entries
        .map((entry) => {
          const canDelete = viewer && viewer.id === owner.id;
          const open = detailId && Number(detailId) === entry.id;
          return `<div class="entry-item${open ? ' open' : ''}">
            <p class="entry-meta"><span class="entry-date">${escapeHtml(entry.entry_date.replace(/-/g, '.'))}</span>
              <a class="entry-title" href="/hompy/${encodeURIComponent(owner.username)}?tab=diary&id=${entry.id}">${escapeHtml(entry.title)}</a>
              <span class="vis-badge">${escapeHtml(entry.visibility || '전체')}</span>
              <span class="gb-time">${dotDate(entry.created_at)}</span></p>
            ${open ? `<p class="entry-body keep-newline">${escapeHtml(entry.body)}</p>` : ''}
            ${canDelete ? `<p class="gb-actions"><button type="button" class="btn tiny danger" data-delete-url="/diary/${entry.id}/delete">삭제</button></p>` : ''}
          </div>`;
        })
        .join('')
    : '<p class="mini-note">새 글이 없습니다</p>';

  return `<div class="tab-wrap">
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}
    ${form}
    <div class="entry-list">${items}</div>
  </div>`;
}

function renderPhotoTab({ owner, viewer, error, notice, detailId }) {
  if (detailId) {
    const photo = store.getPhoto(Number(detailId));
    if (photo && photo.hompy_user_id === owner.id) return renderPhotoDetail({ owner, viewer, photo, error, notice });
  }
  const photos = store.listPhotos(owner.id);
  const form = ownerOnlyForm({
    owner,
    viewer,
    action: `/hompy/${encodeURIComponent(owner.username)}/photo`,
    submitLabel: '올리기',
    fields: `<div class="write-grid">
      <label>제목(1~30자)<input type="text" name="title" maxlength="30" required></label>
      <label>파일(PNG·JPEG, 200KB 이하)<input type="file" name="photo_file" accept="image/png,image/jpeg" required></label>
    </div>`,
  });

  const grid = photos.length
    ? `<div class="photo-grid">${photos
        .map((photo) => `<figure class="photo-cell">
            <a href="/hompy/${encodeURIComponent(owner.username)}?tab=photo&id=${photo.id}"><img src="/photo-file/${photo.id}" alt="${escapeHtml(photo.title)}"></a>
            <figcaption><a class="entry-title" href="/hompy/${encodeURIComponent(owner.username)}?tab=photo&id=${photo.id}">${escapeHtml(photo.title)}</a>
              <span class="photo-count">[${photo.comment_count}]</span>
              <span class="gb-time">${dotDate(photo.created_at)}</span></figcaption>
          </figure>`)
        .join('')}</div>`
    : '<p class="mini-note">올린 사진이 없습니다</p>';

  return `<div class="tab-wrap">
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}
    ${form}
    ${grid}
  </div>`;
}

function renderPhotoDetail({ owner, viewer, photo, error, notice }) {
  const comments = store.listPhotoComments(photo.id);
  const canDeletePhoto = viewer && viewer.id === owner.id;
  const commentForm = viewer
    ? `<form method="post" action="/photo/${photo.id}/comment" class="gb-form">
        <input type="text" name="body" maxlength="100" placeholder="한 줄 댓글(100자까지)" data-comment-counter required>
        <div class="row between"><span class="counter" data-comment-view>0/100</span>
        <button type="submit" class="btn primary small">확인</button></div>
      </form>`
    : `<p class="mini-note">댓글을 쓰려면 <a href="/">로그인</a>해 주세요.</p>`;

  const list = comments.length
    ? comments
        .map((c) => {
          const canDelete = viewer && (viewer.id === c.author_user_id || viewer.id === owner.id);
          return `<div class="gb-item">
            <p class="gb-meta"><a class="author-link" href="/hompy/${encodeURIComponent(c.author_username)}?tab=home">${escapeHtml(c.author_nickname)}</a>
              <span class="gb-time">${seoulDateTime(c.created_at)}</span></p>
            <p class="gb-body keep-newline">${escapeHtml(c.body)}</p>
            ${canDelete ? `<p class="gb-actions"><button type="button" class="btn tiny danger" data-delete-url="/photo-comment/${c.id}/delete">삭제</button></p>` : ''}
          </div>`;
        })
        .join('')
    : '<p class="mini-note">아직 댓글이 없습니다.</p>';

  return `<div class="tab-wrap photo-detail">
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}
    <p class="mini-note"><a class="link" href="/hompy/${encodeURIComponent(owner.username)}?tab=photo">사진첩 목록으로</a></p>
    <div class="photo-large"><img src="/photo-file/${photo.id}" alt="${escapeHtml(photo.title)}"></div>
    <h3 class="photo-title">${escapeHtml(photo.title)}</h3>
    <p class="photo-meta">올린 날 ${dotDate(photo.created_at)} · 댓글 ${photo.comment_count}개</p>
    ${canDeletePhoto ? `<p class="gb-actions left"><button type="button" class="btn tiny danger" data-delete-url="/photo/${photo.id}/delete">사진 삭제</button></p>` : ''}
    <h4 class="section-title">댓글</h4>
    ${commentForm}
    <div class="gb-list">${list}</div>
  </div>`;
}

function renderBoardTab({ owner, viewer, error, notice, detailId }) {
  if (detailId) {
    const post = store.getBoardPost(Number(detailId));
    if (post && post.hompy_user_id === owner.id) return renderBoardDetail({ owner, viewer, post, notice });
  }
  const posts = store.listBoard(owner.id);
  const form = ownerOnlyForm({
    owner,
    viewer,
    action: `/hompy/${encodeURIComponent(owner.username)}/board`,
    submitLabel: '저장',
    fields: `<label class="block">제목(1~50자)<input type="text" name="title" maxlength="50" required></label>
    <label class="block">본문(1~3,000자)<textarea name="body" rows="6" maxlength="3000" required></textarea>`,
  });

  const items = posts.length
    ? `<div class="entry-list board-list"><table><tbody>${posts
        .map((post) => `<tr>
          <td class="board-title"><a class="entry-title" href="/hompy/${encodeURIComponent(owner.username)}?tab=board&id=${post.id}">${escapeHtml(post.title)}</a></td>
          <td class="gb-time">${seoulDateTime(post.created_at)}</td>
        </tr>`)
        .join('')}</tbody></table></div>`
    : '<p class="mini-note">새 글이 없습니다</p>';

  return `<div class="tab-wrap">
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}
    ${form}
    ${items}
  </div>`;
}

function renderBoardDetail({ owner, viewer, post, notice }) {
  const canDelete = viewer && viewer.id === owner.id;
  return `<div class="tab-wrap">
    ${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}
    <p class="mini-note"><a class="link" href="/hompy/${encodeURIComponent(owner.username)}?tab=board">게시판 목록으로</a></p>
    <h3 class="photo-title">${escapeHtml(post.title)}</h3>
    <p class="photo-meta">작성일 ${seoulDateTime(post.created_at)}</p>
    <div class="entry-body keep-newline board-body">${escapeHtml(post.body)}</div>
    ${canDelete ? `<p class="gb-actions left"><button type="button" class="btn tiny danger" data-delete-url="/board/${post.id}/delete">삭제</button></p>` : ''}
  </div>`;
}

function renderIlchonPage({ user, error, notice }) {
  const incoming = store.listIncomingRequests(user.id);
  const outgoingIds = new Set(store.listOutgoingRequestUserIds(user.id));
  const relations = store.listIlchon(user.id);

  const incomingHtml = incoming.length
    ? incoming
        .map(
          (req) => `<div class="gb-item">
            <p class="gb-meta"><a class="author-link" href="/hompy/${encodeURIComponent(req.from_username)}?tab=home">${escapeHtml(req.from_nickname)}</a>
              <span class="gb-time">${escapeHtml(req.from_username)}</span>
              <span class="gb-time">${seoulDateTime(req.created_at)}</span></p>
            <p class="gb-body keep-newline">${escapeHtml(req.message || '(메시지 없음)')}</p>
            <p class="gb-meta"><span class="vis-badge">내가 부를 이름 ${escapeHtml(req.from_name)}</span>
              <span class="vis-badge">상대가 부를 이름 ${escapeHtml(req.to_name)}</span></p>
            <p class="gb-actions">
              <button type="submit" class="btn tiny primary" form="accept-${req.id}">수락</button>
              <button type="submit" class="btn tiny danger" form="reject-${req.id}">거절</button>
            </p>
            <form id="accept-${req.id}" method="post" action="/ilchon/request/${req.id}/accept" class="inline"></form>
            <form id="reject-${req.id}" method="post" action="/ilchon/request/${req.id}/reject" class="inline"></form>
          </div>`
        )
        .join('')
    : '<p class="mini-note">받은 신청이 없습니다.</p>';

  const relationHtml = relations.length
    ? `<table class="info-table"><tbody>${relations
        .map(
          (r) => `<tr>
            <td><a class="author-link" href="/hompy/${encodeURIComponent(r.username)}?tab=home">${escapeHtml(`${r.nickname}(${r.my_name})`)}</a></td>
            <td>${escapeHtml(r.their_name)}</td>
            <td>${dotDate(r.created_at)}</td>
          </tr>`
        )
        .join('')}</tbody></table>`
    : '<p class="mini-note">아직 일촌이 없습니다.</p>';

  const outgoingHtml = outgoingIds.size
    ? `<p class="mini-note">보낸 신청: ${[...outgoingIds]
        .map((id) => {
          const person = getDb().prepare('SELECT username, nickname FROM users WHERE id = ?').get(id);
          return person ? `<a class="link" href="/hompy/${encodeURIComponent(person.username)}?tab=home">${escapeHtml(person.nickname)}</a>` : '';
        })
        .join(', ')}</p>`
    : '';

  const content = `
<div class="page">
  <header class="site-head">${miniLogo()}<span class="site-slogan">일촌 관리</span>
    <span class="head-right"><span class="hello">${escapeHtml(user.nickname)}님</span>
      <a class="link" href="/hompy/${encodeURIComponent(user.username)}?tab=home">내 미니홈피</a></span>
  </header>
  <section class="box login-box wide">
    <h2>받은 신청 ${incoming.length ? `(${incoming.length})` : ''}</h2>
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    ${notice ? `<p class="notice">${escapeHtml(notice)}</p>` : ''}
    <div class="gb-list">${incomingHtml}</div>
    ${outgoingHtml}
  </section>
  <section class="box login-box wide">
    <h2>일촌 목록 (${relations.length})</h2>
    ${relationHtml}
  </section>
  <footer class="site-foot">짭이월드 · 일촌 관리</footer>
</div>`;
  return layout({ title: '일촌 관리 - 짭이월드', bodyClass: 'page-main', content });
}

module.exports = { renderMain, renderSignup, renderHompyWindow, renderIlchonPage, DEFAULT_PROFILE_SVG };
