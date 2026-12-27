const { esc, fmtNum, fmtDate, fmtDateTime, todayKST } = require('./util');
function fmtEntryDate(d) { return String(d || '').replace(/-/g, '.'); }
function deleteForm(action, label = '삭제') { return `<form method="post" action="${esc(action)}" data-confirm class="inline"><button class="btn small" type="submit">${esc(label)}</button></form>`; }

function layout(title, inner, extra = '') {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | 짭이월드</title><link rel="stylesheet" href="/static/style.css"><script src="/static/app.js" defer></script></head><body>${inner}${extra}</body></html>`;
}
function logoSvg() {
  return `<svg class="logo" viewBox="0 0 120 60" role="img" aria-label="짭이월드"><rect x="4" y="10" width="112" height="44" rx="10" fill="#fff" stroke="#f59e0b" stroke-width="3"/><circle cx="34" cy="32" r="11" fill="#7dd3fc"/><path d="M28 31 q3 4 6 0 M38 31 q3 4 6 0 M34 36 q2 2 4 0" stroke="#075985" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M58 44 L58 26 L70 18 L82 26 L82 44 Z" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/><rect x="66" y="34" width="8" height="10" fill="#f59e0b"/><text x="58" y="16" font-size="13" font-weight="bold" fill="#0369a1" text-anchor="middle" font-family="sans-serif">짭이월드</text></svg>`;
}
function avatarSvg(username, size = 160) {
  let h = 0; for (const ch of String(username)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `<svg viewBox="0 0 160 160" width="${size}" height="${size}" role="img" aria-label="기본 프로필 그림"><rect width="160" height="160" fill="hsl(${h} 80% 82%)"/><circle cx="80" cy="72" r="34" fill="#ffdcb8" stroke="#c98d5e" stroke-width="2"/><path d="M46 66 Q46 34 80 34 Q114 34 114 66 Q100 50 80 52 Q60 50 46 66Z" fill="#4a3728"/><circle cx="68" cy="72" r="3.5" fill="#333"/><circle cx="92" cy="72" r="3.5" fill="#333"/><path d="M68 86 Q80 96 92 86" stroke="#b45309" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M36 160 Q36 112 80 112 Q124 112 124 160Z" fill="#f59e0b" stroke="#d97706" stroke-width="2"/><circle cx="80" cy="128" r="5" fill="#fff"/></svg>`;
}
function mainPage(user, users, error = '', ilchonCount = 0) {
  const inner = `<main class="main-wrap"><section class="main-box">
    ${logoSvg()}
    <p class="tagline">2000년대의 추억, 작은 미니홈피</p>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
    ${user ? `
      <p class="hello"><strong>${esc(user.nickname)}</strong>님, 오신 것을 환영합니다.</p>
      <p class="actions"><a class="btn primary" href="/hompy/${esc(user.username)}" data-popup>내 미니홈피 열기</a></p>
      <p><a class="btn" href="/ilchon">일촌 관리</a> <span class="muted">받은 신청 ${Number(ilchonCount) || 0}개</span></p>
      <form method="post" action="/logout"><button class="btn" type="submit">로그아웃</button></form>
    ` : `
      <form method="post" action="/login" class="login-form">
        <label>아이디<input name="username" autocomplete="username" required></label>
        <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
        <button class="btn primary" type="submit">로그인</button>
      </form>
      <p><a href="/signup">회원가입</a></p>
    `}
    <hr>
    <h2>둘러보기</h2>
    <ul class="user-list">${users.map(u => `<li><a href="/hompy/${esc(u.username)}">${esc(u.nickname)}</a> <span class="muted">(${esc(u.username)})</span></li>`).join('')}</ul>
    <p class="muted">미니홈피를 보려면 먼저 로그인하세요.</p>
  </section></main>`;
  return layout('메인', inner);
}
function signupPage(error = '', values = {}) {
  const inner = `<main class="main-wrap"><section class="main-box narrow">
    ${logoSvg()}<h1>회원가입</h1>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
    <form method="post" action="/signup" class="stack">
      <label>아이디 (소문자·숫자·밑줄, 4~16자)<input name="username" value="${esc(values.username || '')}" autocomplete="username"></label>
      <label>닉네임 (2~10자)<input name="nickname" value="${esc(values.nickname || '')}"></label>
      <label>비밀번호 (8자 이상, 영문·숫자 포함)<input name="password" type="password" autocomplete="new-password"></label>
      <label>비밀번호 확인<input name="password2" type="password" autocomplete="new-password"></label>
      <button class="btn primary" type="submit">가입하기</button>
    </form>
    <p><a href="/">로그인으로 돌아가기</a></p>
  </section></main>`;
  return layout('회원가입', inner);
}

const TABS = [['home', '홈'], ['profile', '프로필'], ['diary', '다이어리'], ['photo', '사진첩'], ['guestbook', '방명록'], ['board', '게시판']];

function ilchonLeft(owner, me, ilchon) {
  if (!me || me.id === owner.id) return '';
  if (ilchon && ilchon.type === 'friend') return `<p class="ilchon-status">일촌 · ${esc(ilchon.myCall)}</p>`;
  if (ilchon && ilchon.type === 'sent') return `<p class="ilchon-status">신청 중</p>`;
  if (ilchon && ilchon.type === 'incoming') return `<p class="ilchon-status">신청 받음 <a href="/ilchon">확인</a></p>`;
  return `<button class="btn primary small" type="button" data-ilchon-open>일촌 맺기</button>
  <dialog class="ilchon-dialog" id="ilchon-dialog"><form method="post" action="/hompy/${esc(owner.username)}/ilchon" class="stack">
    <p><strong>${esc(owner.nickname)}</strong>님에게 일촌 신청</p>
    <label>메시지 (0~100자)<textarea name="message" rows="3" maxlength="100"></textarea></label>
    <label>내가 상대를 부를 이름 (1~10자)<input name="name_for_them" maxlength="10"></label>
    <label>상대가 나를 부를 이름 (1~10자)<input name="name_for_me" maxlength="10"></label>
    <button class="btn primary" type="submit">신청</button>
    <button class="btn" type="button" data-ilchon-close>닫기</button>
  </form></dialog>`;
}
function hompyPage({ owner, tab, me, data = {}, error = '', ilchon = null }) {
  const tabsHtml = TABS.map(([id, label]) => `<a class="tab ${tab === id ? 'active' : ''}" href="/hompy/${esc(owner.username)}?tab=${id}">${label}</a>`).join('');
  const moodLine = owner.mood_text ? `${esc(owner.mood)} · ${esc(owner.mood_text)}` : esc(owner.mood);
  const inner = `<div class="hompy" role="main">
    <header class="hompy-top"><span class="counts">TODAY <strong>${fmtNum(owner.today_count)}</strong> &nbsp;|&nbsp; TOTAL <strong>${fmtNum(owner.total_count)}</strong></span><span class="hompy-title">${esc(owner.title)}</span><span class="top-nav"><a href="/">메인</a></span></header>
    <div class="hompy-body">
      <aside class="hompy-left">
        <div class="frame">${avatarSvg(owner.username, 160)}</div>
        <p class="todayis">TODAY IS</p>
        <p class="mood">${moodLine}</p>
        <p class="profile-text">${esc(owner.profile_text)}</p>
        <p class="owner-nick">${esc(owner.nickname)}</p>
        <div class="ilchon-box">${ilchonLeft(owner, me, ilchon)}</div>
      </aside>
      <section class="hompy-center">${tab === 'home' && error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}${tabContent(tab, owner, me, data, error)}</section>
      <nav class="hompy-right">${tabsHtml}</nav>
    </div>
  </div>`;
  return layout(owner.title, inner);
}
function tabContent(tab, owner, me, data, error) {
  if (tab === 'home') {
    const link = (t, id, date) => `<li><a href="/hompy/${esc(owner.username)}?tab=${t}&id=${id}">${esc(date)}</a></li>`;
    const diary = (data.diary || []).map(e => `<li><a href="/hompy/${esc(owner.username)}?tab=diary&id=${e.id}">${esc(e.title)}</a> <span class="muted">${fmtEntryDate(e.entry_date)} ${e.visibility && e.visibility !== '전체' ? esc(e.visibility) : ''}</span></li>`).join('');
    const photo = (data.photos || []).map(e => `<li><a href="/hompy/${esc(owner.username)}?tab=photo&id=${e.id}">${esc(e.title)}</a> <span class="muted">${fmtDate(e.created_at)}</span></li>`).join('');
    const board = (data.board || []).map(e => `<li><a href="/hompy/${esc(owner.username)}?tab=board&id=${e.id}">${esc(e.title)}</a> <span class="muted">${fmtDate(e.created_at)}</span></li>`).join('');
    const gb = (data.guestbook || []).map(e => `<li><span class="muted">${fmtDate(e.created_at)}</span> ${esc(e.body).slice(0, 40)}</li>`).join('');
    const cell = (t, body) => `<div class="cell"><h3>${t}</h3><ul>${body || '<li class="muted">새 글이 없습니다</li>'}</ul></div>`;
    return `<div class="home-grid">${cell('다이어리', diary)}${cell('사진첩', photo)}${cell('게시판', board)}${cell('방명록', gb)}</div>`;
  }
  if (tab === 'diary') {
    if (data.detail) {
      const d = data.detail;
      return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<p><a href="/hompy/${esc(owner.username)}?tab=diary">← 목록</a></p><article class="detail"><h2>${esc(d.title)}</h2><p class="muted">${fmtEntryDate(d.entry_date)} · 공개 범위: ${esc(d.visibility || '전체')}</p><p class="pre">${esc(d.body)}</p>${me && me.id === owner.id ? deleteForm(`/hompy/${esc(owner.username)}/diary/${d.id}/delete`) : ''}</article>`;
    }
    const isOwner = me && me.id === owner.id;
    const form = isOwner ? `<form method="post" action="/hompy/${esc(owner.username)}/diary" class="write-form"><label>날짜<input type="date" name="entry_date" value="${todayKST()}"></label><label>제목 (1~50자)<input name="title" maxlength="50"></label><label>본문 (1~5,000자)<textarea name="body" rows="6" maxlength="5000"></textarea></label><label>공개 범위<select name="visibility"><option selected>전체</option><option>일촌</option><option>비공개</option></select></label><button class="btn primary" type="submit">쓰기</button></form>` : '';
    const items = (data.entries || []).map(e => `<article class="list-item"><header><a href="/hompy/${esc(owner.username)}?tab=diary&id=${e.id}"><strong>${esc(e.title)}</strong></a> <span class="muted">${fmtEntryDate(e.entry_date)} · ${esc(e.visibility || '전체')}</span>${isOwner ? deleteForm(`/hompy/${esc(owner.username)}/diary/${e.id}/delete`) : ''}</header></article>`).join('');
    return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<h2>다이어리</h2>${form}<div class="list">${items || '<p class="muted">새 글이 없습니다</p>'}</div>`;
  }
  if (tab === 'photo') {
    if (data.detail) {
      const p = data.detail;
      return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<p><a href="/hompy/${esc(owner.username)}?tab=photo">← 목록</a></p><article class="detail"><h2>${esc(p.title)}</h2><p class="muted">${fmtDate(p.created_at)}</p><p><img class="photo-big" src="/uploads/${esc(p.filename)}" alt="${esc(p.title)}"></p>${me && me.id === owner.id ? deleteForm(`/hompy/${esc(owner.username)}/photo/${p.id}/delete`) : ''}</article>`;
    }
    const isOwner = me && me.id === owner.id;
    const form = isOwner ? `<form method="post" action="/hompy/${esc(owner.username)}/photo" enctype="multipart/form-data" class="write-form"><label>사진 (PNG·JPEG, 200KB 이하)<input type="file" name="photo" accept="image/png,image/jpeg" required></label><label>제목 (1~30자)<input name="title" maxlength="30"></label><button class="btn primary" type="submit">올리기</button></form>` : '';
    const items = (data.entries || []).map(p => `<figure class="photo-item"><a href="/hompy/${esc(owner.username)}?tab=photo&id=${p.id}"><img src="/uploads/${esc(p.filename)}" alt="${esc(p.title)}"></a><figcaption><a href="/hompy/${esc(owner.username)}?tab=photo&id=${p.id}">${esc(p.title)}</a> <span class="muted">${fmtDate(p.created_at)}</span>${isOwner ? deleteForm(`/hompy/${esc(owner.username)}/photo/${p.id}/delete`) : ''}</figcaption></figure>`).join('');
    return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<h2>사진첩</h2>${form}<div class="photo-grid">${items || '<p class="muted">새 글이 없습니다</p>'}</div>`;
  }
  if (tab === 'board') {
    if (data.detail) {
      const b = data.detail;
      return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<p><a href="/hompy/${esc(owner.username)}?tab=board">← 목록</a></p><article class="detail"><h2>${esc(b.title)}</h2><p class="muted">${fmtDate(b.created_at)}</p><p class="pre">${esc(b.body)}</p>${me && me.id === owner.id ? deleteForm(`/hompy/${esc(owner.username)}/board/${b.id}/delete`) : ''}</article>`;
    }
    const isOwner = me && me.id === owner.id;
    const form = isOwner ? `<form method="post" action="/hompy/${esc(owner.username)}/board" class="write-form"><label>제목 (1~50자)<input name="title" maxlength="50"></label><label>본문 (1~3,000자)<textarea name="body" rows="6" maxlength="3000"></textarea></label><button class="btn primary" type="submit">쓰기</button></form>` : '';
    const items = (data.entries || []).map(e => `<article class="list-item"><header><a href="/hompy/${esc(owner.username)}?tab=board&id=${e.id}"><strong>${esc(e.title)}</strong></a> <span class="muted">${fmtDate(e.created_at)}</span>${isOwner ? deleteForm(`/hompy/${esc(owner.username)}/board/${e.id}/delete`) : ''}</header></article>`).join('');
    return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<h2>게시판</h2>${form}<div class="list">${items || '<p class="muted">새 글이 없습니다</p>'}</div>`;
  }
  if (tab === 'profile') {
    return `<div class="profile-view"><div class="frame big">${avatarSvg(owner.username, 200)}</div>
      <table class="info"><tr><th>닉네임</th><td>${esc(owner.nickname)}</td></tr>
      <tr><th>아이디</th><td>${esc(owner.username)}</td></tr>
      <tr><th>가입일</th><td>${fmtDate(owner.created_at)}</td></tr>
      <tr><th>오늘의 기분</th><td>${esc(owner.mood)}${owner.mood_text ? ` · ${esc(owner.mood_text)}` : ''}</td></tr>
      <tr><th>프로필 글</th><td class="pre">${esc(owner.profile_text)}</td></tr></table></div>`;
  }
  if (tab === 'guestbook') {
    const total = data.total || 0, per = 10, page = data.page || 1, pages = Math.max(1, Math.ceil(total / per));
    const startNo = total - (page - 1) * per;
    const items = (data.entries || []).map((e, i) => {
      const canDelete = me && (me.id === e.author_id || me.id === owner.id);
      return `<article class="gb-item"><header><strong>${startNo - i}</strong> <a href="/hompy/${esc(e.author_username)}">${esc(e.author_nickname)}</a> <span class="muted">${fmtDateTime(e.created_at)}</span>${canDelete ? `<form method="post" action="/hompy/${esc(owner.username)}/guestbook/${e.id}/delete" data-confirm class="inline"><button class="btn small" type="submit">삭제</button></form>` : ''}</header><p class="pre">${esc(e.body)}</p></article>`;
    }).join('');
    let pager = '';
    if (pages > 1) {
      pager = '<nav class="pager">' + Array.from({ length: pages }, (_, i) => i + 1).map(n => n === page ? `<strong>${n}</strong>` : `<a href="/hompy/${esc(owner.username)}?tab=guestbook&page=${n}">${n}</a>`).join(' ') + '</nav>';
    }
    return `${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<form method="post" action="/hompy/${esc(owner.username)}/guestbook" class="gb-form">
      <label>방명록 남기기<textarea name="body" rows="4" maxlength="500" data-counter aria-describedby="gb-count"></textarea></label>
      <span id="gb-count" class="muted">0/500</span>
      <button class="btn primary" type="submit">확인</button></form>
      <div class="gb-list">${items || '<p class="muted">아직 방명록이 없습니다.</p>'}</div>${pager}`;
  }
  return `<div class="coming"><p>준비 중입니다</p><p class="muted">조금만 기다려 주세요.</p></div>`;
}
function ilchonPage(me, received, sent, friends) {
  const recv = (received || []).map((r) => `<article class="list-item"><header><strong>${esc(r.requester_nickname)}</strong> <span class="muted">(${esc(r.requester_username)})</span><span class="muted">${fmtDate(r.created_at)}</span></header>${r.message ? `<p class="pre">${esc(r.message)}</p>` : ''}<p>신청자님이 나를 부를 이름: ${esc(r.name_for_recipient)}<br>내가 신청자를 부를 이름: ${esc(r.name_for_requester)}</p><form method="post" action="/ilchon/${r.id}/accept" class="inline"><button class="btn primary small" type="submit">수락</button></form> <form method="post" action="/ilchon/${r.id}/reject" class="inline"><button class="btn small" type="submit">거절</button></form></article>`).join('');
  const sentHtml = (sent || []).map((r) => `<li><a href="/hompy/${esc(r.recipient_username)}">${esc(r.recipient_nickname)}</a> (${esc(r.recipient_username)}) · 신청 중</li>`).join('');
  const friendsHtml = (friends || []).map((f) => `<li><a href="/hompy/${esc(f.username)}">${esc(f.nickname)}</a> (${esc(f.myCall)}) <span class="muted">${fmtDate(f.created_at)}</span></li>`).join('');
  const inner = `<main class="main-wrap"><section class="main-box">
    <h1>일촌 관리</h1><p><a href="/">메인으로</a></p>
    <h2>받은 신청</h2><div class="list">${recv || '<p class="muted">받은 신청이 없습니다</p>'}</div>
    <h2>보낸 신청</h2><ul>${sentHtml || '<li class="muted">보낸 신청이 없습니다</li>'}</ul>
    <h2>일촌 목록</h2><ul>${friendsHtml || '<li class="muted">아직 일촌이 없습니다</li>'}</ul>
  </section></main>`;
  return layout('일촌 관리', inner);
}
module.exports = { layout, logoSvg, avatarSvg, mainPage, signupPage, hompyPage, ilchonPage, TABS };
