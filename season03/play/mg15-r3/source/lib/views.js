'use strict';
const { escapeHtml, fmtDate, fmtDateTime, formatNum } = require('./util');
const MR = require('./miniroom');

function itemSvg(it) {
  return MR.isMinimiKind(it.kind) ? MR.minimiSvg(it.kind) : MR.furnitureSvg(it.kind);
}
function roomHtml(owner, room, visitors = []) {
  if (!room) return '';
  const pct = (v, total) => `${(v / total * 100).toFixed(4)}%`;
  const items = (room.items || []).map((it, i) => {
    const d = MR.BY_KIND.get(it.kind); if (!d) return '';
    const flip = it.flip ? ' data-flip="1"' : '';
    const inner = `<div class="room-item-inner${it.flip ? ' flipped' : ''}">${itemSvg(it)}</div>`;
    return `<div class="room-item" data-item="${i}" data-kind="${escapeHtml(it.kind)}"${flip} style="left:${pct(it.x, MR.ROOM_W)};top:${pct(it.y, MR.ROOM_H)};width:${pct(d.w, MR.ROOM_W)};height:${pct(d.h, MR.ROOM_H)}">${inner}</div>`;
  }).join('');
  let bubble = '';
  const mi = (room.items || []).findIndex((it) => MR.isMinimiKind(it.kind));
  if (room.message && mi >= 0) {
    const it = room.items[mi];
    const bl = Math.max(4, Math.min(MR.ROOM_W - 168, it.x));
    const bt = it.y >= 72 ? Math.max(4, it.y - 42) : Math.min(MR.ROOM_H - 44, it.y + (MR.BY_KIND.get(it.kind)?.h || 64) + 6);
    bubble = `<div class="speech-bubble" data-message style="left:${pct(bl, MR.ROOM_W)};top:${pct(bt, MR.ROOM_H)};width:${pct(168, MR.ROOM_W)}">${escapeHtml(room.message)}</div>`;
  }
  const vis = (visitors || []).map((v, idx) => {
    const d = MR.BY_KIND.get(v.kind) || MR.MINIMIS[0];
    const left = 18 + idx * 54;
    const top = MR.ROOM_H - d.h - 20;
    return `<div class="room-visitor" data-visitor="${escapeHtml(v.username)}" style="left:${pct(left, MR.ROOM_W)};top:${pct(top, MR.ROOM_H)};width:${pct(d.w + 8, MR.ROOM_W)};height:${pct(d.h + 18, MR.ROOM_H)}"><div class="visitor-svg">${MR.minimiSvg(v.kind)}</div><span class="visitor-name">${escapeHtml(v.nickname)}</span></div>`;
  }).join('');
  return `<div class="room wall-${escapeHtml(room.wall)}" data-room="${escapeHtml(owner.username)}">
    <div class="room-floor floor-${escapeHtml(room.floor)}"></div>
    <div class="room-layer">${items}${bubble}${vis}</div>
  </div>`;
}
function miniroomEditorPage(user) {
  return layout(`<main class="editor-wrap"><div class="editor-box">
    <header class="editor-head"><h1>미니룸 꾸미기</h1><p class="sub"><a href="/hompy/${escapeHtml(user.username)}?tab=home">내 미니홈피 홈으로</a> · <a href="/">메인으로</a></p></header>
    <div class="editor-stage" id="editorStage">
      <div class="room wall-wall-1" data-room="${escapeHtml(user.username)}"><div class="room-floor floor-floor-1"></div><div class="room-layer" id="roomLayer"></div></div>
    </div>
    <p class="editor-status"><span data-status>불러오는 중…</span></p>
    <section class="editor-panel">
      <h2>벽지</h2><div class="pick-row" id="wallRow"></div>
      <h2>바닥</h2><div class="pick-row" id="floorRow"></div>
      <h2>미니미</h2><div class="pick-row" id="minimiRow"></div>
      <h2>가구 놓기</h2><div class="pick-row" id="furnitureRow"></div>
    </section>
    <section class="editor-panel">
      <h2>선택한 것</h2>
      <div class="btn-row wrap">
        <button type="button" class="btn small" data-act="front">앞으로</button>
        <button type="button" class="btn small" data-act="back">뒤로</button>
        <button type="button" class="btn small" data-act="flip">좌우 뒤집기</button>
        <button type="button" class="btn small" data-act="remove">빼기</button>
        <button type="button" class="btn small" data-act="undo">되돌리기</button>
        <button type="button" class="btn small" data-act="redo">다시 실행</button>
      </div>
      <label class="msg-label">미니미 말풍선 (40자 이하)<input type="text" name="message" id="messageInput" maxlength="40"></label>
      <div class="btn-row"><button type="button" class="btn primary" data-act="save">저장</button><button type="button" class="btn" data-act="cancel">취소</button></div>
    </section>
  </div></main><script src="/static/miniroom.js" defer></script>`, '미니룸 꾸미기 | 짭이월드');
}

function logoSvg() {
  return `<svg class="logo-svg" viewBox="0 0 220 72" role="img" aria-label="짭이월드 로고" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="110" cy="38" rx="104" ry="32" fill="#fff" stroke="#8ec9f0" stroke-width="2"/>
    <circle cx="48" cy="30" r="13" fill="#ff9f2e"/>
    <circle cx="48" cy="30" r="7" fill="#ffcf7a"/>
    <g fill="#7ec3ee"><circle cx="84" cy="26" r="9"/><circle cx="97" cy="22" r="11"/><circle cx="110" cy="26" r="9"/></g>
    <text x="122" y="45" font-family="'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif" font-size="30" font-weight="bold" fill="#1f7ab8">짭이</text>
    <text x="168" y="45" font-family="'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif" font-size="30" font-weight="bold" fill="#ff8a1e">월드</text>
  </svg>`;
}
function profileSvg(username, sizeClass = 'profile-pic') {
  let hash = 0;
  for (const c of String(username)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const skins = ['#ffe0bd', '#ffd9b3', '#f7cfae', '#ffdfc4'];
  const hairs = ['#4a3222', '#222', '#7a4a21', '#b08d57', '#333'];
  const shirts = ['#7ec3ee', '#ffb3c7', '#a8d8a8', '#ffd166', '#c3aed6'];
  const skin = skins[hash % skins.length];
  const hair = hairs[Math.floor(hash / 7) % hairs.length];
  const shirt = shirts[Math.floor(hash / 13) % shirts.length];
  return `<svg class="${sizeClass}" viewBox="0 0 160 160" role="img" aria-label="프로필 그림" xmlns="http://www.w3.org/2000/svg">
    <rect width="160" height="160" fill="#dff1fd"/>
    <circle cx="80" cy="58" r="38" fill="${skin}"/>
    <path d="M38 62 Q36 18 80 16 Q126 18 124 62 Q118 38 102 36 Q108 52 94 46 Q80 34 64 46 Q50 52 58 36 Q42 38 38 62 Z" fill="${hair}"/>
    <circle cx="66" cy="58" r="4" fill="#333"/><circle cx="94" cy="58" r="4" fill="#333"/>
    <path d="M68 78 Q80 86 92 78" stroke="#c47a5a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M22 160 Q24 118 80 116 Q136 118 138 160 Z" fill="${shirt}"/>
    <circle cx="80" cy="128" r="5" fill="#fff"/>
  </svg>`;
}
function layout(body, title = '짭이월드') {
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><link rel="stylesheet" href="/static/style.css"></head>
<body>${body}<script src="/static/app.js" defer></script></body></html>`;
}
function mainPage(user, error = '', pendingCount = 0) {
  const inner = user
    ? `<div class="main-card">
        <p class="welcome">${escapeHtml(user.nickname)}님, 안녕하세요!</p>
        <p class="sub">오늘도 짭이월드에서 좋은 하루 보내세요.</p>
        <div class="btn-row">
          <button type="button" class="btn primary" data-open-hompy="/hompy/${escapeHtml(user.username)}">내 미니홈피 열기</button>
          <form method="post" action="/logout"><button class="btn" type="submit">로그아웃</button></form>
        </div>
        <p class="hint"><a href="/ilchon">일촌 관리</a> · 받은 신청 ${Number(pendingCount || 0)}개</p>
        <p class="hint">다른 사람의 미니홈피는 주소 <code>/hompy/아이디</code> 로 갈 수 있어요.</p>
      </div>`
    : `<form class="main-card" method="post" action="/login">
        ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
        <label>아이디<input name="username" type="text" autocomplete="username" required></label>
        <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
        <button class="btn primary" type="submit">로그인</button>
        <p class="hint"><a href="/signup">회원가입</a></p>
      </form>`;
  return layout(`<main class="main-wrap"><div class="main-box">${logoSvg()}${inner}</div></main>`);
}
function signupPage(error = '', values = {}) {
  return layout(`<main class="main-wrap"><div class="main-box">${logoSvg()}
    <form class="main-card" method="post" action="/signup">
      ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
      <label>아이디 (소문자·숫자·밑줄 4~16자)<input name="username" type="text" value="${escapeHtml(values.username || '')}" autocomplete="username" required></label>
      <label>닉네임 (2~10자)<input name="nickname" type="text" value="${escapeHtml(values.nickname || '')}" required></label>
      <label>비밀번호 (8자 이상, 영문·숫자 포함)<input name="password" type="password" autocomplete="new-password" required></label>
      <label>비밀번호 확인<input name="password2" type="password" autocomplete="new-password" required></label>
      <button class="btn primary" type="submit">회원가입</button>
      <p class="hint"><a href="/">로그인으로 돌아가기</a></p>
    </form></div></main>`, '회원가입 | 짭이월드');
}

const TABS = [
  ['home', '홈'], ['profile', '프로필'], ['diary', '다이어리'],
  ['photo', '사진첩'], ['guestbook', '방명록'], ['board', '게시판'],
];

function hompyPage(owner, viewer, tab, data) {
  const displayToday = owner.today_date === data.todayDate ? owner.today : 0;
  const tabsHtml = TABS.map(([key, label]) =>
    `<a class="tab ${key === tab ? 'active' : ''}" href="/hompy/${escapeHtml(owner.username)}?tab=${key}"${key === tab ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  const moodLine = owner.mood_text
    ? `TODAY IS <strong>${escapeHtml(owner.mood)}</strong> · ${escapeHtml(owner.mood_text)}`
    : `TODAY IS <strong>${escapeHtml(owner.mood)}</strong>`;
  const enc = escapeHtml(owner.username);
  const st = data.ilchon || { state: 'none' };
  let ilchonHtml = '';
  if (viewer && st.state === 'friends') ilchonHtml = `<p class="ilchon-state">일촌 · ${escapeHtml(st.myName)}</p>`;
  else if (viewer && st.state === 'pending') ilchonHtml = `<p class="ilchon-state">신청 중</p>`;
  else if (viewer && st.state === 'none') ilchonHtml = `<details class="ilchon-popup"><summary class="btn small">일촌 맺기</summary>
    <form class="ilchon-form" method="post" action="/hompy/${enc}/ilchon">
      <label>메시지<textarea name="message" rows="3" maxlength="100"></textarea></label>
      <label>내가 상대를 부를 이름<input type="text" name="name_for_target" maxlength="10" required></label>
      <label>상대가 나를 부를 이름<input type="text" name="name_for_me" maxlength="10" required></label>
      <button class="btn primary small" type="submit">신청</button>
    </form></details>`;
  const waveOptions = (data.waveFriends || []).map((f) => `<option value="/hompy/${escapeHtml(f.username)}">${escapeHtml(f.nickname)}(${escapeHtml(f.name)})</option>`).join('');
  const left = `<aside class="hompy-left">
      <div class="frame">${profileSvg(owner.username)}</div>
      <p class="mood">${moodLine}</p>
      <div class="profile-text">${escapeHtml(owner.profile_text)}</div>
      <p class="nickname">${escapeHtml(owner.nickname)}</p>
      ${ilchonHtml}
      <div class="wave-box">
        <form class="wave-form" method="get" action="/hompy/${enc}">
          <select name="target" data-wave-select aria-label="일촌 파도타기"><option value="">일촌 파도타기</option>${waveOptions}</select>
        </form>
        <a class="btn small" href="/hompy/${enc}/random">랜덤 파도타기</a>
      </div>
    </aside>`;
  return layout(`<main class="sky">
    <div class="hompy">
      <header class="hompy-top">
        <span class="counts">TODAY <strong>${formatNum(displayToday)}</strong> | TOTAL <strong>${formatNum(owner.total)}</strong></span>
        <span class="hompy-title">${escapeHtml(owner.title)}</span>
        <span class="top-user">${viewer ? `<a href="/hompy/${escapeHtml(viewer.username)}">${escapeHtml(viewer.nickname)}</a> 님` : ''}</span>
      </header>
      <div class="hompy-body">${left}
        <section class="hompy-main">${renderTab(owner, viewer, tab, data)}</section>
        <nav class="hompy-tabs" aria-label="미니홈피 탭">${tabsHtml}</nav>
      </div>
    </div></main>`, `${owner.title} | 짭이월드`);
}

function fmtYmd(d) { return String(d || '').replaceAll('-', '.'); }
function errHtml(data) { return data && data.error ? `<p class="error" role="alert">${escapeHtml(data.error)}</p>` : ''; }
function deleteForm(action) {
  return `<form method="post" action="${escapeHtml(action)}" data-confirm="삭제할까요?"><button class="btn small" type="submit">삭제</button></form>`;
}
function renderTab(owner, viewer, tab, data) {
  if (data.diaryDetail) return renderDiaryDetail(owner, viewer, data);
  if (data.photoDetail) return renderPhotoDetail(owner, viewer, data);
  if (data.boardDetail) return renderBoardDetail(owner, viewer, data);
  if (tab === 'diary') return renderDiary(owner, viewer, data);
  if (tab === 'photo') return renderPhotoList(owner, viewer, data);
  if (tab === 'board') return renderBoard(owner, viewer, data);
  if (tab === 'profile') {
    const isOwner = viewer && viewer.id === owner.id;
    const draft = data.profileDraft || {};
    const dTitle = draft.title ?? owner.title;
    const dMood = draft.mood ?? owner.mood;
    const dText = draft.profileText ?? owner.profile_text;
    const moods = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
    const moodOpts = moods.map((m) => `<option value="${m}"${m === dMood ? ' selected' : ''}>${m}</option>`).join('');
    return `<div class="tab-page profile-page">
      <div class="frame big">${profileSvg(owner.username, 'profile-pic big')}</div>
      <h2>${escapeHtml(owner.nickname)}</h2>
      <dl class="kv">
        <div><dt>아이디</dt><dd>${escapeHtml(owner.username)}</dd></div>
        <div><dt>가입일</dt><dd>${fmtDate(owner.created_at)}</dd></div>
        <div><dt>오늘의 기분</dt><dd>${escapeHtml(owner.mood)}${owner.mood_text ? ` · ${escapeHtml(owner.mood_text)}` : ''}</dd></div>
      </dl>
      ${isOwner ? `<form class="write-form" method="post" action="/hompy/${escapeHtml(owner.username)}/profile">${errHtml(data)}
        <label>홈피 제목<input type="text" name="title" maxlength="20" value="${escapeHtml(dTitle)}" required></label>
        <label>기분<select name="mood">${moodOpts}</select></label>
        <label>프로필 글<textarea name="profile_text" rows="5" maxlength="200" data-counter data-max="200">${escapeHtml(dText)}</textarea></label>
        <div class="gb-form-foot"><span data-count>0/200</span><button class="btn primary" type="submit">저장</button></div>
      </form>` : `<h3>프로필 글</h3><p class="pre">${escapeHtml(owner.profile_text)}</p>`}
    </div>`;
  }
  if (tab === 'guestbook') return renderGuestbook(owner, viewer, data);
  if (tab === 'home' && data.room) {
    return `${errHtml(data)}${data.notice ? `<p class="notice" role="status">${escapeHtml(data.notice)}</p>` : ''}
    <div class="home-grid compact">
      ${homeCell('다이어리', data.recentDiary || [])}${homeCell('사진첩', data.recentPhotos || [])}${homeCell('게시판', data.recentBoard || [])}
      ${homeCell('방명록', data.recentGuestbook || [])}
    </div>
    <h2 class="miniroom-title">미니룸</h2>
    ${roomHtml(owner, data.room, data.roomVisitors || [])}
    ${viewer && viewer.id === owner.id ? `<p class="miniroom-edit"><a href="/miniroom">미니룸 꾸미기</a></p>` : ''}`;
  }
  return renderHome(data);
}

function homeCell(title, rows) {
  return `<div class="home-cell"><h3>${title}</h3>
    ${rows.length ? rows.map((r) => `<p class="home-row"><span class="home-body">${r.href ? `<a href="${escapeHtml(r.href)}">${escapeHtml(r.text)}</a>` : escapeHtml(r.text)}</span> <span class="date">${r.dateText || fmtDate(r.created_at)}</span></p>`).join('') : '<p class="empty">새 글이 없습니다</p>'}
  </div>`;
}
function renderHome(data) {
  return `${errHtml(data)}${data.notice ? `<p class="notice" role="status">${escapeHtml(data.notice)}</p>` : ''}
  <div class="home-grid">
    ${homeCell('다이어리', data.recentDiary || [])}${homeCell('사진첩', data.recentPhotos || [])}${homeCell('게시판', data.recentBoard || [])}
    ${homeCell('방명록', data.recentGuestbook || [])}
  </div>`;
}

function renderDiary(owner, viewer, data) {
  const isOwner = viewer && viewer.id === owner.id;
  const visBadge = (e) => (e.visibility && e.visibility !== '전체') ? `<span class="vis">${escapeHtml(e.visibility)}</span>` : '';
  const entries = (data.diary || []).map((e) => `<article class="entry">
    <header><a href="/hompy/${escapeHtml(owner.username)}/diary/${e.id}"><strong>${escapeHtml(e.title)}</strong></a>
    <time>${fmtYmd(e.diary_date)}</time>${visBadge(e)}
    ${isOwner ? deleteForm(`/hompy/${escapeHtml(owner.username)}/diary/${e.id}/delete`) : ''}</header>
    <p class="pre">${escapeHtml(e.body)}</p></article>`).join('');
  return `<div class="tab-page diary"><h2>다이어리</h2>${errHtml(data)}
    ${isOwner ? `<form class="write-form" method="post" action="/hompy/${escapeHtml(owner.username)}/diary">
      <label>날짜<input type="date" name="date" value="${escapeHtml(data.todayDate || '')}" required></label>
      <label>제목<input type="text" name="title" maxlength="50" required></label>
      <label>공개 범위<select name="visibility"><option value="전체">전체</option><option value="일촌">일촌</option><option value="비공개">비공개</option></select></label>
      <textarea name="body" rows="6" maxlength="5000" data-counter data-max="5000" required></textarea>
      <div class="gb-form-foot"><span data-count>0/5000</span><button class="btn primary" type="submit">쓰기</button></div>
    </form>` : ''}
    <div class="entry-list">${entries || '<p class="empty">아직 다이어리가 없습니다</p>'}</div></div>`;
}
function renderDiaryDetail(owner, viewer, data) {
  const e = data.diaryDetail;
  const isOwner = viewer && viewer.id === owner.id;
  return `<div class="tab-page diary"><p><a href="/hompy/${escapeHtml(owner.username)}?tab=diary">← 다이어리 목록</a></p>
    <h2>${escapeHtml(e.title)}</h2><p class="meta">${fmtYmd(e.diary_date)} · ${fmtDateTime(e.created_at)}${e.visibility ? ` · ${escapeHtml(e.visibility)}` : ''}</p>
    <p class="pre">${escapeHtml(e.body)}</p>
    ${isOwner ? deleteForm(`/hompy/${escapeHtml(owner.username)}/diary/${e.id}/delete`) : ''}</div>`;
}
function renderPhotoList(owner, viewer, data) {
  const isOwner = viewer && viewer.id === owner.id;
  const items = (data.photos || []).map((p) => `<div class="photo-item">
    <a href="/hompy/${escapeHtml(owner.username)}/photo/${p.id}"><img src="/photos/${p.id}" alt="${escapeHtml(p.title)}" loading="lazy"></a>
    <p class="photo-meta"><a href="/hompy/${escapeHtml(owner.username)}/photo/${p.id}">${escapeHtml(p.title)}</a> [${p.comment_count || 0}]</p>
    <p class="date">${fmtDate(p.created_at)}</p></div>`).join('');
  return `<div class="tab-page photo"><h2>사진첩</h2>${errHtml(data)}
    ${isOwner ? `<form class="write-form" method="post" action="/hompy/${escapeHtml(owner.username)}/photo" enctype="multipart/form-data">
      <label>제목<input type="text" name="title" maxlength="30" required></label>
      <label>사진 (PNG·JPEG, 200KB 이하)<input type="file" name="photo" accept=".png,.jpg,.jpeg,image/png,image/jpeg" required></label>
      <button class="btn primary" type="submit">올리기</button></form>` : ''}
    <div class="photo-grid">${items || '<p class="empty">아직 사진이 없습니다</p>'}</div></div>`;
}
function renderPhotoDetail(owner, viewer, data) {
  const p = data.photoDetail;
  const isOwner = viewer && viewer.id === owner.id;
  const comments = (data.comments || []).map((c) => {
    const canDelete = viewer && (viewer.id === c.author_id || viewer.id === owner.id);
    return `<div class="comment"><header><a href="/hompy/${escapeHtml(c.author_username)}">${escapeHtml(c.author_nickname)}</a>
      <time>${fmtDateTime(c.created_at)}</time>
      ${canDelete ? deleteForm(`/hompy/${escapeHtml(owner.username)}/photo/${p.id}/comments/${c.id}/delete`) : ''}</header>
      <p class="pre">${escapeHtml(c.body)}</p></div>`;
  }).join('');
  return `<div class="tab-page photo-detail"><p><a href="/hompy/${escapeHtml(owner.username)}?tab=photo">← 사진첩 목록</a></p>
    <img class="photo-big" src="/photos/${p.id}" alt="${escapeHtml(p.title)}">
    <h2>${escapeHtml(p.title)}</h2><p class="meta">${fmtDate(p.created_at)} · ${fmtDateTime(p.created_at)}</p>
    ${isOwner ? deleteForm(`/hompy/${escapeHtml(owner.username)}/photo/${p.id}/delete`) : ''}
    <h3>댓글</h3><div class="comment-list">${comments || '<p class="empty">아직 댓글이 없습니다</p>'}</div>
    ${viewer ? `<form class="comment-form" method="post" action="/hompy/${escapeHtml(owner.username)}/photo/${p.id}/comments">
      ${errHtml(data)}<input type="text" name="body" maxlength="100" data-counter data-max="100" placeholder="댓글을 입력해 주세요" required>
      <span data-count>0/100</span><button class="btn primary" type="submit">확인</button></form>` : '<p class="empty">로그인한 사용자만 댓글을 쓸 수 있습니다</p>'}</div>`;
}
function renderBoard(owner, viewer, data) {
  const isOwner = viewer && viewer.id === owner.id;
  const entries = (data.board || []).map((e) => `<article class="entry">
    <header><a href="/hompy/${escapeHtml(owner.username)}/board/${e.id}"><strong>${escapeHtml(e.title)}</strong></a>
    <time>${fmtDate(e.created_at)}</time>
    ${isOwner ? deleteForm(`/hompy/${escapeHtml(owner.username)}/board/${e.id}/delete`) : ''}</header></article>`).join('');
  return `<div class="tab-page board"><h2>게시판</h2>${errHtml(data)}
    ${isOwner ? `<form class="write-form" method="post" action="/hompy/${escapeHtml(owner.username)}/board">
      <label>제목<input type="text" name="title" maxlength="50" required></label>
      <textarea name="body" rows="6" maxlength="3000" data-counter data-max="3000" required></textarea>
      <div class="gb-form-foot"><span data-count>0/3000</span><button class="btn primary" type="submit">쓰기</button></div>
    </form>` : ''}
    <div class="entry-list">${entries || '<p class="empty">아직 게시물이 없습니다</p>'}</div></div>`;
}
function renderBoardDetail(owner, viewer, data) {
  const e = data.boardDetail;
  const isOwner = viewer && viewer.id === owner.id;
  return `<div class="tab-page board"><p><a href="/hompy/${escapeHtml(owner.username)}?tab=board">← 게시판 목록</a></p>
    <h2>${escapeHtml(e.title)}</h2><p class="meta">${fmtDate(e.created_at)} · ${fmtDateTime(e.created_at)}</p>
    <p class="pre">${escapeHtml(e.body)}</p>
    ${isOwner ? deleteForm(`/hompy/${escapeHtml(owner.username)}/board/${e.id}/delete`) : ''}</div>`;
}

function renderGuestbook(owner, viewer, data) {
  const { entries, total, page, totalPages } = data.guestbook;
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    pages.push(`<a class="page ${i === page ? 'current' : ''}" href="/hompy/${escapeHtml(owner.username)}?tab=guestbook&page=${i}">${i}</a>`);
  }
  const rows = entries.map((e, idx) => {
    const num = total - ((page - 1) * 10 + idx);
    const canDelete = viewer && (viewer.id === e.author_id || viewer.id === owner.id);
    return `<article class="gb-entry">
      <header><span class="gb-num">${num}</span>
      <a href="/hompy/${escapeHtml(e.author_username)}">${escapeHtml(e.author_nickname)}</a>
      <time>${fmtDateTime(e.created_at)}</time>
      ${canDelete ? `<form method="post" action="/hompy/${escapeHtml(owner.username)}/guestbook/${e.id}/delete" data-confirm="삭제할까요?"><button class="btn small" type="submit">삭제</button></form>` : ''}
      </header>
      <p class="pre">${escapeHtml(e.body)}</p>
    </article>`;
  }).join('');
  return `<div class="tab-page guestbook">
    <h2>방명록</h2>
    <form class="gb-form" method="post" action="/hompy/${escapeHtml(owner.username)}/guestbook">
      ${data.error ? `<p class="error" role="alert">${escapeHtml(data.error)}</p>` : ''}
      <textarea name="body" rows="4" maxlength="500" placeholder="방명록을 남겨 주세요" data-counter></textarea>
      <div class="gb-form-foot"><span data-count>0/500</span><button class="btn primary" type="submit">확인</button></div>
    </form>
    <div class="gb-list">${rows || '<p class="empty">아직 방명록이 없습니다</p>'}</div>
    ${total ? `<nav class="pager">${pages.join('')}</nav>` : ''}
  </div>`;
}
function ilchonPage(user, received, friends) {
  const reqs = received.map((r) => `<div class="ilchon-req">
    <p><strong><a href="/hompy/${escapeHtml(r.from_username)}">${escapeHtml(r.from_nickname)}</a></strong> (${escapeHtml(r.from_username)}) · ${fmtDateTime(r.created_at)}</p>
    <p class="pre">${escapeHtml(r.message)}</p>
    <p>신청자가 나를 부르는 이름: ${escapeHtml(r.name_for_to_by_from)}<br>내가 신청자를 부르는 이름: ${escapeHtml(r.name_for_from_by_to)}</p>
    <div class="btn-row">
      <form method="post" action="/ilchon/requests/${r.id}/accept"><button class="btn primary small" type="submit">수락</button></form>
      <form method="post" action="/ilchon/requests/${r.id}/reject" data-confirm="거절할까요?"><button class="btn small" type="submit">거절</button></form>
    </div></div>`).join('');
  const list = friends.map((f) => `<li><a href="/hompy/${escapeHtml(f.friend.username)}">${escapeHtml(f.friend.nickname)}(${escapeHtml(f.my_name)})</a> · 맺은 날 ${fmtDate(f.created_at)}</li>`).join('');
  return layout(`<main class="main-wrap"><div class="main-box">${logoSvg()}
    <h2>일촌 관리</h2>
    <h3>받은 신청</h3>${reqs || '<p class="empty">받은 신청이 없습니다</p>'}
    <h3>일촌 목록</h3>${list ? `<ul>${list}</ul>` : '<p class="empty">일촌이 없습니다</p>'}
    <p class="hint"><a href="/">메인으로</a></p>
  </div></main>`, '일촌 관리 | 짭이월드');
}
module.exports = { layout, mainPage, signupPage, hompyPage, ilchonPage, TABS, roomHtml, miniroomEditorPage };
