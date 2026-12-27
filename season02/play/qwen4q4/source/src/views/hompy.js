'use strict';

const util = require('../util');
const config = require('../config');
const { layout, esc } = require('./common');

const TABS = [
  ['home', '홈'],
  ['profile', '프로필'],
  ['diary', '다이어리'],
  ['photo', '사진첩'],
  ['guestbook', '방명록'],
  ['board', '게시판'],
];
const TAB_IDS = TABS.map(([id]) => id);

const GUESTBOOK_ERRORS = {
  empty: '방명록 내용을 입력해 주세요',
  toolong: '방명록은 500자 이내여야 합니다',
  deleted: '이미 삭제된 방명록입니다',
  nopermission: '삭제 권한이 없습니다',
};

const DIARY_ERRORS = {
  notitle: '제목을 입력해 주세요',
  titletoolong: '제목은 50자 이내여야 합니다',
  nocontent: '내용을 입력해 주세요',
  contenttoolong: '내용은 5,000자 이내여야 합니다',
  baddate: '날짜를 다시 확인해 주세요',
  badvisibility: '공개 범위를 다시 확인해 주세요',
  nopermission: '홈피 주인만 할 수 있습니다',
  deleted: '이미 삭제된 글입니다',
  badbody: '요청을 처리하지 못했습니다',
  badjson: '요청 형식이 올바르지 않습니다',
};

// 일촌 신청 결과 메시지(SPEC v3 §A)
const ILCHON_ERRORS = {
  self: '자기 자신에게는 일촌 신청을 보낼 수 없습니다',
  already: '이미 일촌입니다',
  sent: '이미 신청을 보냈습니다. 수락을 기다리는 중입니다',
  received: '상대가 먼저 신청을 보냈습니다. 일촌 관리에서 확인해 주세요',
  noname: '일촌명은 필수입니다',
  nametoolong: '일촌명은 10자 이내여야 합니다',
  messagetoolong: '메시지는 100자 이내여야 합니다',
  failed: '요청을 처리하지 못했습니다',
};

const PHOTO_ERRORS = {
  notitle: '제목을 입력해 주세요',
  titletoolong: '제목은 30자 이내여야 합니다',
  nofile: '사진 파일을 선택해 주세요',
  toobig: '사진은 200KB 이하여야 합니다',
  notimage: 'PNG 또는 JPEG 사진만 올릴 수 있습니다',
  nopermission: '홈피 주인만 할 수 있습니다',
  deleted: '이미 삭제된 사진입니다',
  badbody: '요청을 처리하지 못했습니다',
  badjson: '요청 형식이 올바르지 않습니다',
};

const BOARD_ERRORS = {
  notitle: '제목을 입력해 주세요',
  titletoolong: '제목은 50자 이내여야 합니다',
  nocontent: '내용을 입력해 주세요',
  contenttoolong: '내용은 3,000자 이내여야 합니다',
  nopermission: '홈피 주인만 할 수 있습니다',
  deleted: '이미 삭제된 글입니다',
  badbody: '요청을 처리하지 못했습니다',
  badjson: '요청 형식이 올바르지 않습니다',
};

function tabUrl(username, tab, page) {
  let url = `/hompy/${encodeURIComponent(username)}?tab=${tab}`;
  if (page && page > 1) url += `&page=${page}`;
  return url;
}

function detailUrl(username, kind, id) {
  return `/hompy/${encodeURIComponent(username)}/${kind}/${id}`;
}

// 저장 시각(KST)을 YYYY.MM.DD 로 보여 준다
function dayText(iso) {
  return util.formatKst(iso, false);
}

// 다이어리 날짜(2026-12-19)를 점 표시(2026.12.19)로 바꾼다
function dateText(value) {
  return String(value).replaceAll('-', '.');
}

function errorMsg(key, map) {
  if (!key) return '';
  return map[key] || '요청을 처리하지 못했습니다';
}

function renderTopbar(owner, stats) {
  return `<header class="topbar">
  <div class="visitors">TODAY <b>${util.comma(stats.today)}</b><span class="sep">|</span>TOTAL <b>${util.comma(stats.total)}</b></div>
  <div class="hompy-title">${esc(owner.title)}</div>
  <div class="topbar-right" aria-hidden="true"></div>
</header>`;
}

function renderLeftColumn(owner, ilchon, ilchonError, ilchonMsg) {
  const moodLine = owner.mood_text
    ? `${esc(owner.mood)} · ${esc(owner.mood_text)}`
    : esc(owner.mood);
  return `<aside class="left-col">
  <div class="avatar-frame">
    <img src="/public/avatar.svg" alt="프로필 그림" width="160" height="160">
  </div>
  <div class="today-is"><span class="today-label">TODAY IS</span><span class="mood-text">${moodLine}</span></div>
  <div class="profile-text" title="${esc(owner.profile_text)}">${esc(owner.profile_text)}</div>
  <div class="nickname">${esc(owner.nickname)}</div>
${renderIlchonBox(owner, ilchon, ilchonError, ilchonMsg)}
</aside>`;
}

// 일촌 상태 박스(SPEC v3 §A): 일촌이면 서로의 일촌명, 아니면 신청 버튼.
// 내 홈피에는 표시하지 않는다.
function renderIlchonBox(owner, ilchon, ilchonError, ilchonMsg) {
  if (!ilchon || ilchon.isOwner) return '';
  const u = owner.username;
  const errorText = ilchonError ? (ILCHON_ERRORS[ilchonError] || ILCHON_ERRORS.failed) : '';
  const msgText = ilchonError ? '' : (ilchonMsg === 'sent' ? '일촌 신청을 보냈습니다' : '');

  let stateHtml;
  if (ilchon.isIlcheon) {
    stateHtml = `<p class="ilchon-state">일촌 &middot; <b>${esc(ilchon.myName)}</b></p>`;
  } else if (ilchon.sentPending) {
    stateHtml = '<p class="ilchon-state ilchon-pending">신청 완료 &middot; 수락 대기 중</p>';
  } else if (ilchon.receivedPending) {
    stateHtml = `<p class="ilchon-state ilchon-pending">상대방이 일촌 신청을 보냈어요<br><a class="ilchon-link" href="/ilchon">일촌 관리에서 확인</a></p>`;
  } else {
    stateHtml = `<button type="button" class="btn primary ilchon-btn" data-ilchon-open="/hompy/${encodeURIComponent(u)}">일촌 맺기</button>`;
  }

  return `<div class="ilchon-box">
  <h3 class="ilchon-box-title">일촌</h3>
  ${stateHtml}
  ${msgText ? `<p class="ilchon-msg">${esc(msgText)}</p>` : ''}
  ${errorText ? `<p class="ilchon-msg ilchon-error" role="alert">${esc(errorText)}</p>` : ''}
</div>`;
}

function renderTabs(owner, activeTab) {
  const links = TABS.map(([id, label]) => {
    const active = id === activeTab ? ' active' : '';
    return `<a class="tab${active}" href="${tabUrl(owner.username, id)}"${id === activeTab ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join('\n');
  return `<nav class="tabs" aria-label="미니홈피 메뉴">\n${links}\n</nav>`;
}

// ── 홈 탭: 네 게시판의 최근 3개 (SPEC §D) ──
function renderMiniRows(items, toRow) {
  if (!items.length) return '<p class="mini-empty">새 글이 없습니다</p>';
  return items.map(toRow).join('\n');
}

function renderMiniRow(href, title, dateTextValue) {
  return `<div class="mini-row">
  <a class="mini-link" href="${href}" title="${esc(title)}">${esc(title)}</a>
  <span class="mini-date">${esc(dateTextValue)}</span>
</div>`;
}

function renderHomeTab(owner, recent) {
  const u = owner.username;
  const diaryRows = renderMiniRows(recent.diaryRecent, (d) =>
    renderMiniRow(detailUrl(u, 'diary', d.id), d.title, dayText(d.created_at)));
  const photoRows = renderMiniRows(recent.photoRecent, (p) =>
    renderMiniRow(detailUrl(u, 'photo', p.id), p.title, dayText(p.created_at)));
  const boardRows = renderMiniRows(recent.boardRecent, (b) =>
    renderMiniRow(detailUrl(u, 'board', b.id), b.title, dayText(b.created_at)));
  const gbRows = renderMiniRows(recent.gbRecent, (g) => {
    const summary = g.content.replace(/\s+/g, ' ').trim().slice(0, 40);
    return renderMiniRow(tabUrl(u, 'guestbook'), summary, dayText(g.created_at));
  });
  return `<div class="home-grid">
  <section class="box">
    <h3 class="box-title">다이어리</h3>
    <div class="box-body">${diaryRows}</div>
  </section>
  <section class="box">
    <h3 class="box-title">사진첩</h3>
    <div class="box-body">${photoRows}</div>
  </section>
  <section class="box">
    <h3 class="box-title">게시판</h3>
    <div class="box-body">${boardRows}</div>
  </section>
  <section class="box">
    <h3 class="box-title">방명록</h3>
    <div class="box-body">${gbRows}</div>
  </section>
</div>`;
}

// ── 프로필 탭 (읽기 전용) ──
function renderProfileTab(owner) {
  return `<div class="profile-view">
  <div class="profile-avatar">
    <img src="/public/avatar.svg" alt="프로필 그림" width="200" height="200">
  </div>
  <table class="profile-table">
    <tr><th>닉네임</th><td>${esc(owner.nickname)}</td></tr>
    <tr><th>아이디</th><td>${esc(owner.username)}</td></tr>
    <tr><th>가입일</th><td>${dayText(owner.created_at)}</td></tr>
    <tr><th>오늘의 기분</th><td>${esc(owner.mood)}${owner.mood_text ? ` · ${esc(owner.mood_text)}` : ''}</td></tr>
    <tr><th class="top-cell">프로필 글</th><td class="top-cell pre-wrap">${esc(owner.profile_text)}</td></tr>
  </table>
</div>`;
}

// ── 방명록 탭 ──
function renderGuestbookTab(owner, gb, session, errorKey) {
  const msg = errorMsg(errorKey, GUESTBOOK_ERRORS);
  const items = gb.items.map((g, idx) => {
    const no = gb.total - (gb.page - 1) * config.guestbookPageSize - idx;
    const canDelete = session && (session.userId === g.author_id || session.userId === owner.id);
    const deleteForm = canDelete
      ? `<form method="post" action="/hompy/${encodeURIComponent(owner.username)}/guestbook/${g.id}/delete" class="inline-form" data-confirm="삭제할까요?">
           <input type="hidden" name="page" value="${gb.page}">
           <button type="submit" class="btn tiny delete-btn">삭제</button>
         </form>`
      : '';
    return `<article class="gb-item">
  <header class="gb-head">
    <span class="gb-no">${no}</span>
    <a class="gb-author" href="/hompy/${encodeURIComponent(g.username)}?tab=home">${esc(g.nickname)}</a>
    <time class="gb-time" datetime="${esc(g.created_at)}">${util.formatKst(g.created_at)}</time>
    ${deleteForm}
  </header>
  <p class="gb-content">${esc(g.content)}</p>
</article>`;
  }).join('\n');

  const list = gb.items.length
    ? items
    : '<p class="mini-empty gb-empty">방명록이 없습니다. 첫 번째 방명록을 남겨 보세요!</p>';

  let pager = '';
  if (gb.pages > 1) {
    const links = [];
    for (let p = 1; p <= gb.pages; p++) {
      if (p === gb.page) {
        links.push(`<span class="page current" aria-current="page">${p}</span>`);
      } else {
        links.push(`<a class="page" href="${tabUrl(owner.username, 'guestbook', p)}">${p}</a>`);
      }
    }
    pager = `<nav class="pagination" aria-label="방명록 쪽">${links.join('\n')}</nav>`;
  }

  return `<div class="guestbook-view">
  <form method="post" action="/hompy/${encodeURIComponent(owner.username)}/guestbook" class="gb-form" data-counter-form data-max="500">
    ${msg ? `<p class="msg error" role="alert">${esc(msg)}</p>` : ''}
    <label class="gb-label" for="gb-content">방명록 남기기</label>
    <textarea id="gb-content" name="content" maxlength="500" rows="3" placeholder="인사를 남기고 창을 닫아도 됩니다"></textarea>
    <div class="gb-form-row">
      <span class="counter" data-counter>0/500</span>
      <button type="submit" class="btn primary">확인</button>
    </div>
  </form>
  <div class="gb-list">
${list}
  </div>
${pager}
</div>`;
}

// ── 목록/상세 공통 조각 ──
function renderBackLink(username, kind) {
  return `<a class="back-link" href="${tabUrl(username, kind)}">&larr; 목록으로</a>`;
}

function renderDeleteForm(username, kind, id) {
  return `<form method="post" action="/hompy/${encodeURIComponent(username)}/${kind}/${id}/delete" class="inline-form" data-confirm="삭제할까요?">
  <button type="submit" class="btn tiny delete-btn">삭제</button>
</form>`;
}

function renderDetailShell({ username, kind, title, dateLabel, bodyHtml, isOwner, id, tagHtml = '' }) {
  return `<div class="detail-view">
  ${renderBackLink(username, kind)}
  <article class="detail-card">
    <header class="detail-head">
      <h3 class="detail-title">${esc(title)}</h3>
      ${tagHtml}
      <span class="detail-date">${esc(dateLabel)}</span>
      ${isOwner ? renderDeleteForm(username, kind, id) : ''}
    </header>
    <div class="detail-body pre-wrap">${bodyHtml}</div>
  </article>
</div>`;
}

// ── 다이어리 탭 ──
// 공개 범위(SPEC v3 §B): 전체(public) / 일촌(ilcheon) / 비공개(private)
const VISIBILITY_OPTIONS = [
  ['public', '전체'],
  ['ilcheon', '일촌'],
  ['private', '비공개'],
];

function visTag(visibility) {
  const opt = VISIBILITY_OPTIONS.find(([v]) => v === visibility);
  if (!opt) return '';
  const cls = visibility === 'public' ? '' : ` vis-tag-${visibility}`;
  return `<span class="vis-tag${cls}">${esc(opt[1])}</span>`;
}

function renderDiaryForm(username, todayKey) {
  const options = VISIBILITY_OPTIONS.map(([v, label]) =>
    `<option value="${v}"${v === 'public' ? ' selected' : ''}>${label}</option>`).join('\n');
  return `<form method="post" action="/hompy/${encodeURIComponent(username)}/diary" class="content-form" data-counter-form data-max="5000">
  <span class="content-form-title">다이어리 쓰기</span>
  <div class="form-row">
    <label for="diary-date">날짜</label>
    <input type="date" id="diary-date" name="diary_date" value="${esc(todayKey)}">
  </div>
  <div class="form-row">
    <label for="diary-title">제목</label>
    <input type="text" id="diary-title" name="title" maxlength="50" placeholder="제목을 입력해 주세요">
  </div>
  <div class="form-row">
    <label for="diary-visibility">공개 범위</label>
    <select id="diary-visibility" name="visibility">
${options}
    </select>
  </div>
  <textarea id="diary-content" name="content" maxlength="5000" rows="5" placeholder="내용을 입력해 주세요"></textarea>
  <div class="form-row form-row-end">
    <span class="counter" data-counter>0/5000</span>
    <button type="submit" class="btn primary">등록</button>
  </div>
</form>`;
}

function renderDiaryTab({ owner, isOwner, diary, detail, errorKey }) {
  const u = owner.username;
  if (detail && detail.kind === 'diary') {
    const item = detail.item;
    return renderDetailShell({
      username: u,
      kind: 'diary',
      title: item.title,
      dateLabel: `${dateText(item.diary_date)} · ${util.formatKst(item.created_at)}`,
      bodyHtml: esc(item.content),
      isOwner,
      id: item.id,
      tagHtml: isOwner ? visTag(item.visibility) : '',
    });
  }
  const msg = errorMsg(errorKey, DIARY_ERRORS);
  const rows = diary.map((d) => `<tr>
  <td class="list-date">${dateText(d.diary_date)}</td>
  <td><a class="list-link" href="${detailUrl(u, 'diary', d.id)}">${esc(d.title)}</a>${isOwner ? ` ${visTag(d.visibility)}` : ''}</td>
</tr>`).join('\n');
  const list = diary.length
    ? `<table class="list-table">
  <thead><tr><th scope="col">날짜</th><th scope="col">제목</th></tr></thead>
  <tbody>
${rows}
  </tbody>
</table>`
    : '<p class="mini-empty content-empty">등록된 다이어리가 없습니다</p>';
  return `<div class="content-view">
  ${isOwner ? renderDiaryForm(u, util.kstTodayKey()) : ''}
  ${msg ? `<p class="msg error" role="alert">${esc(msg)}</p>` : ''}
  <div class="content-list">${list}</div>
</div>`;
}

// ── 사진첩 탭 ──
function renderPhotoForm(username) {
  return `<form method="post" action="/hompy/${encodeURIComponent(username)}/photo" class="content-form" enctype="multipart/form-data">
  <span class="content-form-title">사진 올리기</span>
  <div class="form-row">
    <label for="photo-title">제목</label>
    <input type="text" id="photo-title" name="title" maxlength="30" placeholder="제목을 입력해 주세요">
  </div>
  <div class="form-row">
    <label for="photo-file">사진</label>
    <input type="file" id="photo-file" name="file" accept="image/png,image/jpeg">
  </div>
  <p class="form-hint">PNG 또는 JPEG, 200KB 이하</p>
  <div class="form-row form-row-end">
    <button type="submit" class="btn primary">올리기</button>
  </div>
</form>`;
}

function renderPhotoTab({ owner, isOwner, photos, detail, errorKey }) {
  const u = owner.username;
  if (detail && detail.kind === 'photo') {
    const item = detail.item;
    return `<div class="detail-view">
  ${renderBackLink(u, 'photo')}
  <article class="detail-card photo-detail">
    <header class="detail-head">
      <h3 class="detail-title">${esc(item.title)}</h3>
      <span class="detail-date">${dayText(item.created_at)}</span>
      ${isOwner ? renderDeleteForm(u, 'photo', item.id) : ''}
    </header>
    <div class="photo-frame">
      <img src="/photo/${esc(item.filename)}" alt="${esc(item.title)}">
    </div>
  </article>
</div>`;
  }
  const msg = errorMsg(errorKey, PHOTO_ERRORS);
  const cards = photos.map((p) => `<figure class="photo-card">
  <a class="photo-thumb" href="${detailUrl(u, 'photo', p.id)}"><img src="/photo/${esc(p.filename)}" alt="${esc(p.title)}" loading="lazy"></a>
  <figcaption class="photo-card-cap">
    <span class="photo-card-title" title="${esc(p.title)}">${esc(p.title)}</span>
    <span class="photo-card-date">${dayText(p.created_at)}</span>
  </figcaption>
</figure>`).join('\n');
  const grid = photos.length
    ? `<div class="photo-grid">\n${cards}\n</div>`
    : '<p class="mini-empty content-empty">등록된 사진이 없습니다</p>';
  return `<div class="content-view">
  ${isOwner ? renderPhotoForm(u) : ''}
  ${msg ? `<p class="msg error" role="alert">${esc(msg)}</p>` : ''}
  <div class="content-list">${grid}</div>
</div>`;
}

// ── 게시판 탭 ──
function renderBoardForm(username) {
  return `<form method="post" action="/hompy/${encodeURIComponent(username)}/board" class="content-form" data-counter-form data-max="3000">
  <span class="content-form-title">게시판 쓰기</span>
  <div class="form-row">
    <label for="board-title">제목</label>
    <input type="text" id="board-title" name="title" maxlength="50" placeholder="제목을 입력해 주세요">
  </div>
  <textarea id="board-content" name="content" maxlength="3000" rows="5" placeholder="내용을 입력해 주세요"></textarea>
  <div class="form-row form-row-end">
    <span class="counter" data-counter>0/3000</span>
    <button type="submit" class="btn primary">등록</button>
  </div>
</form>`;
}

function renderBoardTab({ owner, isOwner, board, detail, errorKey }) {
  const u = owner.username;
  if (detail && detail.kind === 'board') {
    const item = detail.item;
    return renderDetailShell({
      username: u,
      kind: 'board',
      title: item.title,
      dateLabel: util.formatKst(item.created_at),
      bodyHtml: esc(item.content),
      isOwner,
      id: item.id,
    });
  }
  const msg = errorMsg(errorKey, BOARD_ERRORS);
  const rows = board.map((b) => `<tr>
  <td><a class="list-link" href="${detailUrl(u, 'board', b.id)}">${esc(b.title)}</a></td>
  <td class="list-date">${dayText(b.created_at)}</td>
</tr>`).join('\n');
  const list = board.length
    ? `<table class="list-table">
  <thead><tr><th scope="col">제목</th><th scope="col">작성일</th></tr></thead>
  <tbody>
${rows}
  </tbody>
</table>`
    : '<p class="mini-empty content-empty">등록된 글이 없습니다</p>';
  return `<div class="content-view">
  ${isOwner ? renderBoardForm(u) : ''}
  ${msg ? `<p class="msg error" role="alert">${esc(msg)}</p>` : ''}
  <div class="content-list">${list}</div>
</div>`;
}

// ── 미니홈피 창 전체 ──
function renderHompy({
  session, owner, stats, ilchon, ilchonError = '', ilchonMsg = '', tab,
  gb, diary, photos, board, detail,
  gbError, diaryError, photoError, boardError,
  gbRecent, diaryRecent, photoRecent, boardRecent,
}) {
  const isOwner = Boolean(session && session.userId === owner.id);
  let content;
  if (tab === 'home') {
    content = renderHomeTab(owner, { gbRecent, diaryRecent, photoRecent, boardRecent });
  } else if (tab === 'profile') {
    content = renderProfileTab(owner);
  } else if (tab === 'guestbook') {
    content = renderGuestbookTab(owner, gb, session, gbError);
  } else if (tab === 'diary') {
    content = renderDiaryTab({ owner, isOwner, diary, detail, errorKey: diaryError });
  } else if (tab === 'photo') {
    content = renderPhotoTab({ owner, isOwner, photos, detail, errorKey: photoError });
  } else {
    content = renderBoardTab({ owner, isOwner, board, detail, errorKey: boardError });
  }

  const showIlchonModal = Boolean(ilchon) && !ilchon.isOwner && !ilchon.isIlcheon && !ilchon.sentPending && !ilchon.receivedPending;
  const body = `<div class="window" role="application" aria-label="미니홈피 창">
${renderTopbar(owner, stats)}
<div class="body-row">
${renderLeftColumn(owner, ilchon, ilchonError, ilchonMsg)}
<main class="content" id="content">
${content}
</main>
${renderTabs(owner, tab)}
</div>
</div>
${showIlchonModal ? renderIlchonModal(owner) : ''}`;
  return layout({ title: `${owner.title} - 짭이월드`, bodyClass: 'hompy-body', body });
}

// 일촌 신청 모달(SPEC v3 §A): 남의 홈피에서만, 일촌 신청 버튼으로 연다.
function renderIlchonModal(owner) {
  return `<div class="ilchon-modal" data-ilchon-modal hidden>
  <div class="ilchon-modal-inner">
    <h3 class="ilchon-modal-title">${esc(owner.nickname)}님과 일촌 맺기</h3>
    <form method="post" action="/hompy/${encodeURIComponent(owner.username)}/ilcheon/request" class="ilchon-form" data-ilchon-close-target>
      <label class="ilchon-modal-field">
        <span>내가 상대를 부르는 이름 (필수, 10자 이내)</span>
        <input type="text" name="my_name" maxlength="10" placeholder="예: 단짝" required>
      </label>
      <label class="ilchon-modal-field">
        <span>상대가 나를 부르는 이름 (필수, 10자 이내)</span>
        <input type="text" name="their_name" maxlength="10" placeholder="예: 짝꿍" required>
      </label>
      <label class="ilchon-modal-field">
        <span>신청 메시지 (선택, 100자 이내)</span>
        <textarea name="message" maxlength="100" rows="3" placeholder="인사를 남겨 보세요"></textarea>
      </label>
      <div class="ilchon-modal-buttons">
        <button type="submit" class="btn primary">신청 보내기</button>
        <button type="button" class="btn" data-ilchon-close>취소</button>
      </div>
    </form>
  </div>
</div>`;
}

module.exports = { renderHompy, TAB_IDS };