'use strict';

const db = require('../lib/db');
const session = require('../lib/session');
const R = require('../lib/render');
const guestbook = require('./guestbook');
const diary = require('./diary');
const photo = require('./photo');
const board = require('./board');
const ilchon = require('./ilchon');

const VALID_TABS = ['home', 'profile', 'diary', 'photo', 'guestbook', 'board'];

function countsFor(ownerId, today) {
  const d = db.get();
  const t = d.prepare('SELECT COUNT(DISTINCT visitor_user_id) AS c FROM visits WHERE hompy_user_id = ? AND visit_date = ?').get(ownerId, today);
  const tot = d.prepare('SELECT COUNT(DISTINCT visitor_user_id) AS c FROM visits WHERE hompy_user_id = ?').get(ownerId);
  return { today: Number(t.c), total: Number(tot.c) };
}

// 방문 기록: 로그인한 비주인이 그날 처음 방문이면 TODAY/TOTAL +1
function recordVisit(ownerId, visitorId, today) {
  if (visitorId === ownerId) return;
  const d = db.get();
  const exists = d.prepare(
    'SELECT 1 AS x FROM visits WHERE hompy_user_id = ? AND visitor_user_id = ? AND visit_date = ?'
  ).get(ownerId, visitorId, today);
  if (!exists) {
    d.prepare('INSERT INTO visits (hompy_user_id, visitor_user_id, visit_date) VALUES (?,?,?)')
      .run(ownerId, visitorId, today);
  }
}

function handleHompy(req, res, url) {
  const user = session.getUser(req);
  if (!user) {
    res.writeHead(302, { Location: '/' });
    res.end();
    return;
  }
  const username = url.pathname.split('/')[2];
  const d = db.get();
  const owner = d.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!owner) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(R.mainLayout({ user, page: '오류', body: `<div class="login-wrap"><div class="login-card"><h2>없는 미니홈피입니다</h2><a class="btn" href="/">메인으로</a></div></div>` }));
    return;
  }

  const tab = VALID_TABS.includes(url.searchParams.get('tab')) ? url.searchParams.get('tab') : 'home';
  const today = db.seoulDate();
  recordVisit(owner.id, user.id, today);
  const counts = countsFor(owner.id, today);

  let content;
  if (tab === 'home') content = homeTab(owner, user);
  else if (tab === 'profile') content = profileTab(owner);
  else if (tab === 'guestbook') content = guestbook.renderTabWithPage(owner, user, url.searchParams.get('page') || '1');
  else if (tab === 'diary') content = diary.renderTab(owner, user);
  else if (tab === 'photo') content = photo.renderTab(owner, user);
  else if (tab === 'board') content = board.renderTab(owner, user);
  else content = preparingTab();

  const icStatus = ilchon.statusFor(owner, user);

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(R.hompyLayout({
    user, owner, tab, counts, content,
    profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text },
    ilchon: icStatus
  }));
}

function homeTab(owner, user) {
  const ownerId = owner.id;
  const uname = owner.username;
  const viewerId = user ? user.id : null;
  const d = db.get();

  const gbRows = d.prepare(
    'SELECT g.id, g.content, g.created_at, u.nickname AS author_nick FROM guestbooks g JOIN users u ON u.id = g.author_user_id WHERE g.hompy_user_id = ? ORDER BY g.id DESC LIMIT 3'
  ).all(ownerId);

  // 다이어리: 공개 범위 검사. 볼 수 없는 글은 아예 뺀다.
  const diAll = d.prepare(
    'SELECT id, title, content, created_at, visibility FROM diaries WHERE hompy_user_id = ? ORDER BY id DESC LIMIT 10'
  ).all(ownerId);
  const diRows = diAll.filter(r => ilchon.checkDiaryAccess(r, ownerId, viewerId) === true).slice(0, 3);

  const phRows = d.prepare(
    'SELECT id, title, caption, created_at FROM photos WHERE hompy_user_id = ? ORDER BY id DESC LIMIT 3'
  ).all(ownerId);

  const bdRows = d.prepare(
    'SELECT id, title, content, created_at FROM boards WHERE hompy_user_id = ? ORDER BY id DESC LIMIT 3'
  ).all(ownerId);

  // 방명록 셀: 작성자 표시
  const cellGuestbook = (title, items) => {
    const body = items && items.length
      ? items.map(r => `<div class="recent-item">
          <span class="recent-author">${R.escapeHtml(r.author_nick)}</span>
          <span class="recent-text">${R.escapeHtml(r.content)}</span>
          <span class="recent-date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        </div>`).join('')
      : `<div class="recent-empty">새 글이 없습니다</div>`;
    return `<div class="recent-cell">
      <div class="recent-title">${title}</div>
      <div class="recent-list">${body}</div>
    </div>`;
  };

  // 텍스트 기반 셀: 제목 + 날짜 링크
  const cellText = (title, items, tab, idField, linkSuffix) => {
    const body = items && items.length
      ? items.map(r => `<div class="recent-item">
          <a class="recent-link" href="/hompy/${R.escapeHtml(uname)}${linkSuffix ? '/' + r.id : '?tab=' + tab}">${R.escapeHtml(r.title)}</a>
          <span class="recent-date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        </div>`).join('')
      : `<div class="recent-empty">새 글이 없습니다</div>`;
    return `<div class="recent-cell">
      <div class="recent-title">${title}</div>
      <div class="recent-list">${body}</div>
    </div>`;
  };

  // 사진 셀: 제목 + 날짜 링크
  const cellPhoto = (title, items) => {
    const body = items && items.length
      ? items.map(r => `<div class="recent-item">
          <a class="recent-link" href="/hompy/${R.escapeHtml(uname)}/photo/${r.id}">${R.escapeHtml(r.title)}</a>
          <span class="recent-date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        </div>`).join('')
      : `<div class="recent-empty">새 글이 없습니다</div>`;
    return `<div class="recent-cell">
      <div class="recent-title">${title}</div>
      <div class="recent-list">${body}</div>
    </div>`;
  };

  // 게시판 셀: detail 링크
  const cellBoard = (title, items) => {
    const body = items && items.length
      ? items.map(r => `<div class="recent-item">
          <a class="recent-link" href="/hompy/${R.escapeHtml(uname)}/board/${r.id}">${R.escapeHtml(r.title)}</a>
          <span class="recent-date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        </div>`).join('')
      : `<div class="recent-empty">새 글이 없습니다</div>`;
    return `<div class="recent-cell">
      <div class="recent-title">${title}</div>
      <div class="recent-list">${body}</div>
    </div>`;
  };

  return `<div class="home-grid">
    ${cellText('다이어리', diRows, 'diary')}
    ${cellPhoto('사진첩', phRows)}
    ${cellBoard('게시판', bdRows)}
    ${cellGuestbook('방명록', gbRows)}
  </div>`;
}

function profileTab(owner) {
  return `<div class="profile-tab">
    <div class="profile-big">${R.profileSvg(owner.mood)}</div>
    <div class="profile-fields">
      <div class="pf"><span class="pf-k">닉네임</span><span class="pf-v">${R.escapeHtml(owner.nickname)}</span></div>
      <div class="pf"><span class="pf-k">아이디</span><span class="pf-v">${R.escapeHtml(owner.username)}</span></div>
      <div class="pf"><span class="pf-k">가입일</span><span class="pf-v">${R.seoulDateStr(new Date(owner.created_at))}</span></div>
      <div class="pf"><span class="pf-k">오늘의 기분</span><span class="pf-v">${R.escapeHtml(owner.mood)}${owner.mood_text ? ' · ' + R.escapeHtml(owner.mood_text) : ''}</span></div>
      <div class="pf"><span class="pf-k">프로필 글</span><span class="pf-v profile-full">${R.nl2br(owner.profile_text)}</span></div>
    </div>
  </div>`;
}

function preparingTab() {
  return `<div class="preparing">
    <div class="prep-icon">${prepIcon()}</div>
    <div class="prep-text">준비 중입니다</div>
    <div class="prep-sub">이 탭은 아직 열지 않았어요.</div>
  </div>`;
}

function prepIcon() {
  return `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <circle cx="32" cy="32" r="26" fill="#eaf4fb" stroke="#7ec8f0" stroke-width="2"/>
    <path d="M32 18 v14 l9 6" stroke="#4a9fd6" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="26" fill="none" stroke="#ffd9a8" stroke-width="2" stroke-dasharray="4 5"/>
  </svg>`;
}

module.exports = { handleHompy, countsFor, recordVisit, VALID_TABS };
