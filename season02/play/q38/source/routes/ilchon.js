'use strict';

const db = require('../lib/db');
const R = require('../lib/render');
const { parseForm } = require('./auth');

// ---------- 조회 헬퍼 ----------

// viewer 가 ownerId 의 「일촌」 공개 다이어리를 볼 수 있는지.
// 주인은 항상 true. 일촌(쌍방 수락)이면 true. 아니면 false.
function canViewFriends(ownerId, viewerId) {
  if (!viewerId) return false;
  if (viewerId === ownerId) return true;
  const d = db.get();
  const row = d.prepare(
    `SELECT 1 AS x FROM ilchon
     WHERE status = 'accepted' AND ((a_user_id = ? AND b_user_id = ?) OR (a_user_id = ? AND b_user_id = ?))
     LIMIT 1`
  ).get(ownerId, viewerId, viewerId, ownerId);
  return !!row;
}

// viewer 가 특정 다이어리 글의 공개 범위에 맞는지를 검사.
// 반환: true(볼 수 있음) / 'forbidden'(403) / 'notfound'(404)
function checkDiaryAccess(row, ownerId, viewerId) {
  const vis = row && row.visibility ? row.visibility : 'all';
  if (viewerId === ownerId) return true; // 주인은 전부
  if (vis === 'all') return true;
  if (vis === 'none') return 'notfound'; // 비공개: 존재 자체를 숨김
  // vis === 'friends'
  if (canViewFriends(ownerId, viewerId)) return true;
  return 'forbidden';
}

// ownerId 와 viewerId 사이의 일촌 상태: { state, name }
// state: 'none' | 'pending_out'(내가 보냄) | 'pending_in'(나에게 옴) | 'friends'
function ilchonStatus(ownerId, viewerId) {
  if (viewerId === ownerId) return { state: 'self' };
  const d = db.get();
  // 내가 보낸 신청 (a=viewer, b=owner)
  const out = d.prepare(
    "SELECT * FROM ilchon WHERE a_user_id = ? AND b_user_id = ? AND status = 'pending' LIMIT 1"
  ).get(viewerId, ownerId);
  if (out) return { state: 'pending_out', name: out.a_name };
  // 나에게 온 신청 (a=owner, b=viewer)
  const inc = d.prepare(
    "SELECT * FROM ilchon WHERE a_user_id = ? AND b_user_id = ? AND status = 'pending' LIMIT 1"
  ).get(ownerId, viewerId);
  if (inc) return { state: 'pending_in', name: inc.b_name };
  // 쌍방 일촌
  const acc = d.prepare(
    "SELECT * FROM ilchon WHERE status = 'accepted' AND ((a_user_id = ? AND b_user_id = ?) OR (a_user_id = ? AND b_user_id = ?)) LIMIT 1"
  ).get(viewerId, ownerId, ownerId, viewerId);
  if (acc) {
    const name = acc.a_user_id === viewerId ? acc.a_name : acc.b_name;
    return { state: 'friends', name };
  }
  return { state: 'none' };
}

// viewerId 가 받은 대기 신청 수
function pendingInCount(userId) {
  const d = db.get();
  const r = d.prepare(
    "SELECT COUNT(*) AS c FROM ilchon WHERE b_user_id = ? AND status = 'pending'"
  ).get(userId);
  return Number(r.c);
}

// ---------- /ilchon 관리 화면 ----------

function renderPage(user) {
  const d = db.get();
  const received = d.prepare(
    `SELECT i.id, i.a_name, i.b_name, i.message, i.created_at,
            ua.nickname AS req_nick, ua.username AS req_user
     FROM ilchon i JOIN users ua ON ua.id = i.a_user_id
     WHERE i.b_user_id = ? AND i.status = 'pending'
     ORDER BY i.id DESC`
  ).all(user.id);

  const sent = d.prepare(
    `SELECT i.id, i.a_name, i.b_name, i.message, i.created_at,
            ub.nickname AS target_nick, ub.username AS target_user
     FROM ilchon i JOIN users ub ON ub.id = i.b_user_id
     WHERE i.a_user_id = ? AND i.status = 'pending'
     ORDER BY i.id DESC`
  ).all(user.id);

  const friends = d.prepare(
    `SELECT i.id, i.a_name, i.b_name, i.accepted_at,
            u.nickname AS nick, u.username AS uname
     FROM ilchon i JOIN users u ON
       ( (i.a_user_id = ? AND u.id = i.b_user_id) OR (i.b_user_id = ? AND u.id = i.a_user_id) )
     WHERE i.status = 'accepted'
       AND (i.a_user_id = ? OR i.b_user_id = ?)
     ORDER BY i.accepted_at DESC`
  ).all(user.id, user.id, user.id, user.id);

  const recvHtml = received.length ? received.map(r => `
    <div class="ic-item">
      <div class="ic-item-head">
        <a class="ic-link" href="/hompy/${R.escapeHtml(r.req_user)}">${R.escapeHtml(r.req_nick)}</a>
        <span class="ic-sub">(${R.escapeHtml(r.req_user)})</span>
      </div>
      <div class="ic-msg">${R.nl2br(r.message)}</div>
      <div class="ic-names">
        <span>상대가 나를 부를 이름: <b>${R.escapeHtml(r.b_name)}</b></span>
        <span>내가 상대를 부를 이름: <b>${R.escapeHtml(r.a_name)}</b></span>
      </div>
      <div class="ic-item-foot">
        <span class="ic-date">${R.seoulDateTimeStr(new Date(r.created_at))}</span>
        <form method="post" action="/ilchon/respond">
          <input type="hidden" name="id" value="${r.id}">
          <input type="hidden" name="action" value="accept">
          <button type="submit" class="btn btn-orange btn-sm">수락</button>
        </form>
        <form method="post" action="/ilchon/respond" onsubmit="return confirm('거절할까요?')">
          <input type="hidden" name="id" value="${r.id}">
          <input type="hidden" name="action" value="reject">
          <button type="submit" class="btn btn-sm">거절</button>
        </form>
      </div>
    </div>`).join('')
    : '<div class="gb-empty">받은 일촌 신청이 없어요.</div>';

  const sentHtml = sent.length ? sent.map(r => `
    <div class="ic-item ic-sent">
      <div class="ic-item-head">
        <a class="ic-link" href="/hompy/${R.escapeHtml(r.target_user)}">${R.escapeHtml(r.target_nick)}</a>
        <span class="ic-sub">(${R.escapeHtml(r.target_user)})</span>
        <span class="ic-badge">신청 중</span>
      </div>
      <div class="ic-msg">${R.nl2br(r.message)}</div>
      <div class="ic-names">
        <span>상대가 나를 부를 이름: <b>${R.escapeHtml(r.a_name)}</b></span>
      </div>
    </div>`).join('')
    : '<div class="gb-empty">보낸 일촌 신청이 없어요.</div>';

  const friendsHtml = friends.length ? friends.map(r => `
    <div class="ic-item ic-friend">
      <div class="ic-item-head">
        <a class="ic-link" href="/hompy/${R.escapeHtml(r.uname)}">${R.escapeHtml(r.nick)}</a>
        <span class="ic-badge ic-badge-green">일촌 · ${R.escapeHtml(r.a_user_id === user.id ? r.a_name : r.b_name)}</span>
      </div>
      <div class="ic-item-foot">
        <span class="ic-date">매듭: ${r.accepted_at ? R.seoulDateStr(new Date(r.accepted_at)) : ''}</span>
      </div>
    </div>`).join('')
    : '<div class="gb-empty">아직 일촌이 없어요. 남의 홈피에서 「일촌 맺기」를 눌러보세요.</div>';

  return R.mainLayout({
    user,
    page: '일촌 관리',
    body: `<div class="ilchon-page">
      <div class="ilchon-head">
        <h2>일촌 관리</h2>
        <a class="btn" href="/hompy/${R.escapeHtml(user.username)}">내 홈피로</a>
      </div>
      <div class="ilchon-sec">
        <div class="ilchon-sec-title">받은 신청 <span class="ic-count">${received.length}</span></div>
        ${recvHtml}
      </div>
      <div class="ilchon-sec">
        <div class="ilchon-sec-title">보낸 신청 <span class="ic-count">${sent.length}</span></div>
        ${sentHtml}
      </div>
      <div class="ilchon-sec">
        <div class="ilchon-sec-title">일촌 목록 <span class="ic-count">${friends.length}</span></div>
        ${friendsHtml}
      </div>
    </div>`
  });
}

function handlePage(req, res, user) {
  if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(renderPage(user));
}

// ---------- 홈피 좌측 버튼용 상태 (서버에서 계산) ----------
function statusFor(owner, user) {
  return ilchonStatus(owner.id, user.id);
}

// ---------- 일촌 신청 (POST /hompy/<owner>/ilchon/request) ----------
async function handleRequest(req, res, owner, user) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
  const f = await parseForm(req);
  const message = (f.message || '').trim();
  const myName = (f.my_name || '').trim();   // 내가 상대(owner)를 부를 이름
  const theirName = (f.their_name || '').trim(); // 상대(owner)가 나를 부를 이름

  let err = null;
  if (user.id === owner.id) err = '자기 자신에게는 일촌 신청을 할 수 없어요.';
  else {
    const st = ilchonStatus(owner.id, user.id);
    if (st.state === 'friends') err = '이미 일촌이에요.';
    else if (st.state === 'pending_out') err = '이미 신청을 보냈어요. 상대가 수락하는 것을 기다려주세요.';
    else if (st.state === 'pending_in') err = '상대가 이미 나에게 신청을 보냈어요. 일촌 관리 화면에서 수락할 수 있어요.';
  }
  if (!err) {
    if (message.length > 100) err = '메시지는 100자 이하로 적어주세요.';
  }
  if (!err) {
    const myLen = Array.from(myName).length;
    const thLen = Array.from(theirName).length;
    if (myLen < 1 || myLen > 10) err = '내가 상대를 부를 이름은 1~10자로 입력하세요.';
    else if (thLen < 1 || thLen > 10) err = '상대가 나를 부를 이름은 1~10자로 입력하세요.';
  }

  if (err) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(errorPage(owner, user, err));
    return;
  }

  const d = db.get();
  // 동시에 여러 번 보내도 대기 신청은 하나: unique 제약 + INSERT OR IGNORE
  const info = d.prepare(
    `INSERT OR IGNORE INTO ilchon (a_user_id, b_user_id, a_name, b_name, message, status, created_at)
     VALUES (?,?,?,?,?, 'pending', ?)`
  ).run(user.id, owner.id, myName, theirName, message, Date.now());

  if (Number(info.changes) === 0) {
    // 이미 대기/일촌이 생긴 경우
    const st = ilchonStatus(owner.id, user.id);
    if (st.state === 'friends') err = '이미 일촌이에요.';
    else if (st.state === 'pending_in') err = '상대가 이미 나에게 신청을 보냈어요. 일촌 관리 화면에서 수락할 수 있어요.';
    else err = '이미 신청을 보냈어요.';
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(errorPage(owner, user, err));
    return;
  }

  res.writeHead(302, { Location: `/hompy/${encodeURIComponent(owner.username)}` });
  res.end();
}

// ---------- 수락/거절 (POST /ilchon/respond) ----------
async function handleRespond(req, res, user) {
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
  const f = await parseForm(req);
  const id = parseInt(f.id, 10);
  const action = f.action === 'reject' ? 'reject' : 'accept';
  if (!id) { res.writeHead(302, { Location: '/ilchon' }); res.end(); return; }

  const d = db.get();
  const row = d.prepare('SELECT * FROM ilchon WHERE id = ? AND status = \'pending\'').get(id);
  // 받는 사람(b_user_id) 본인만 처리
  if (!row || row.b_user_id !== user.id) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('권한이 없습니다.');
    return;
  }

  if (action === 'reject') {
    d.prepare("DELETE FROM ilchon WHERE id = ? AND status = 'pending'").run(id);
  } else {
    // 수락: 동시에 여러 번 보내도 일촌은 하나 — pending 에서만 accepted 로
    const info = d.prepare(
      "UPDATE ilchon SET status = 'accepted', accepted_at = ? WHERE id = ? AND status = 'pending'"
    ).run(Date.now(), id);
    if (Number(info.changes) === 0) {
      // 이미 처리됨 (동시 수락 등)
      res.writeHead(302, { Location: '/ilchon' });
      res.end();
      return;
    }
  }
  res.writeHead(302, { Location: '/ilchon' });
  res.end();
}

// ---------- 오류 페이지 (홈피 좌측 버튼 컨텍스트) ----------
function errorPage(owner, user, msg) {
  const st = ilchonStatus(owner.id, user.id);
  return R.hompyLayout({
    user, owner, tab: 'home',
    counts: { today: 0, total: 0 },
    content: `<div class="ic-err"><div class="ic-err-box">
      <div class="ic-err-msg">${R.escapeHtml(msg)}</div>
      <a class="btn" href="/hompy/${R.escapeHtml(owner.username)}">닫기</a>
    </div></div>`,
    profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text },
    ilchon: st
  });
}

module.exports = {
  canViewFriends, checkDiaryAccess, ilchonStatus, pendingInCount,
  handlePage, handleRequest, handleRespond, statusFor
};
