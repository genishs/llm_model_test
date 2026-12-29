const { db } = require('../db');
const { escapeHtml } = require('../utils');

function renderIlchonPage(userId) {
  const receivedRequests = db.prepare(`
    SELECT ir.*, u.nickname as requester_nickname, u.username as requester_username
    FROM ilchon_requests ir
    JOIN users u ON ir.from_user_id = u.id
    WHERE ir.to_user_id = ? AND ir.status = 'pending'
    ORDER BY ir.created_at ASC
  `).all(userId);

  const ilchonList = db.prepare(`
    SELECT i.friend_id, u.nickname, i.nickname as ilchon_name, i.created_at
    FROM ilchon i
    JOIN users u ON i.friend_id = u.id
    WHERE i.user_id = ?
    ORDER BY i.created_at ASC
  `).all(userId);

  const requestsHtml = receivedRequests.map(req => `
    <div class="ilchon-req-item">
      <p><strong>${escapeHtml(req.requester_nickname)}</strong> (${escapeHtml(req.requester_username)})</p>
      <p>메시지: ${escapeHtml(req.message || '없음')}</p>
      <p>나를 부를 이름: ${escapeHtml(req.from_nickname)} / 내가 부를 이름: ${escapeHtml(req.to_nickname)}</p>
      <form action="/ilchon/accept" method="POST" style="display:inline">
        <input type="hidden" name="requestId" value="${req.id}">
        <button type="submit">수락</button>
      </form>
      <form action="/ilchon/reject" method="POST" style="display:inline">
        <input type="hidden" name="requestId" value="${req.id}">
        <button type="submit">거절</button>
      </form>
    </div>
  `).join('') || '<p>받은 신청이 없습니다.</p>';

  const listHtml = ilchonList.map(i => `
    <div class="ilchon-list-item">
      <span>${escapeHtml(i.nickname)}(${escapeHtml(i.ilchon_name)})</span>
      <span class="date">${i.created_at.split('T')[0]}</span>
    </div>
  `).join('') || '<p>일촌이 없습니다.</p>';

  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>짭이월드 - 일촌 관리</title>
      <link rel="stylesheet" href="/public/css/style.css">
    </head>
    <body class="main-body">
      <div class="main-container">
        <div class="logo-container">
          <div class="logo">짭이월드</div>
        </div>
        <div class="ilchon-container">
          <h2>일촌 관리</h2>
          <div class="section">
            <h3>받은 신청</h3>
            <div class="ilchon-req-list">${requestsHtml}</div>
          </div>
          <div class="section">
            <h3>내 일촌 목록</h3>
            <div class="ilchon-list">${listHtml}</div>
          </div>
          <div class="footer">
            <a href="/">메인으로</a>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}

function handleIlchonRequest(req, res, session) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const targetUsername = params.get('targetUsername');
    const message = params.get('message');
    const fromNickname = params.get('fromNickname');
    const toNickname = params.get('toNickname');

    if (!targetUsername || !fromNickname || !toNickname) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('필수 항목을 입력해 주세요.');
    }

    const targetUser = db.prepare('SELECT id FROM users WHERE username = ?').get(targetUsername);
    if (!targetUser) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('상대를 찾을 수 없습니다.');
    }

    const fromUserId = session.userId;
    const toUserId = targetUser.id;

    if (fromUserId === toUserId) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('자기 자신에게는 신청할 수 없습니다.');
    }

    const existingIlchon = db.prepare('SELECT 1 FROM ilchon WHERE user_id = ? AND friend_id = ?').get(fromUserId, toUserId);
    if (existingIlchon) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('이미 일촌인 상대입니다.');
    }

    const existingRequest = db.prepare('SELECT 1 FROM ilchon_requests WHERE ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)) AND status = \'pending\'').get(fromUserId, toUserId, toUserId, fromUserId);
    if (existingRequest) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('이미 신청이 오간 상태입니다.');
    }

    db.prepare(`
      INSERT INTO ilchon_requests (from_user_id, to_user_id, message, from_nickname, to_nickname, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'pending', ?)
    `).run(fromUserId, toUserId, message, fromNickname, toNickname, new Date().toISOString());

    res.writeHead(302, { 'Location': `/hompy/${targetUsername}` });
    res.end();
  });
}

function handleIlchonAccept(req, res, session) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const requestId = params.get('requestId');

    const request = db.prepare('SELECT * FROM ilchon_requests WHERE id = ?').get(requestId);
    if (!request || request.to_user_id !== session.userId || request.status !== 'pending') {
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('권한이 없거나 유효하지 않은 요청입니다.');
    }

    db.prepare('BEGIN TRANSACTION').run();
    try {
      db.prepare('UPDATE ilchon_requests SET status = \'accepted\' WHERE id = ?').run(requestId);
      db.prepare('INSERT INTO ilchon (user_id, friend_id, nickname, created_at) VALUES (?, ?, ?, ?)').run(request.from_user_id, request.to_user_id, request.to_nickname, new Date().toISOString());
      db.prepare('INSERT INTO ilchon (user_id, friend_id, nickname, created_at) VALUES (?, ?, ?, ?)').run(request.to_user_id, request.from_user_id, request.from_nickname, new Date().toISOString());
      db.prepare('COMMIT').run();
      res.writeHead(302, { 'Location': '/ilchon' });
      res.end();
    } catch (e) {
      db.prepare('ROLLBACK').run();
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('서버 오류가 발생했습니다.');
    }
  });
}

function handleIlchonReject(req, res, session) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const requestId = params.get('requestId');

    const request = db.prepare('SELECT * FROM ilchon_requests WHERE id = ?').get(requestId);
    if (!request || request.to_user_id !== session.userId || request.status !== 'pending') {
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('권한이 없거나 유효하지 않은 요청입니다.');
    }

    db.prepare('UPDATE ilchon_requests SET status = \'rejected\' WHERE id = ?').run(requestId);
    res.writeHead(302, { 'Location': '/ilchon' });
    res.end();
  });
}

module.exports = {
  renderIlchonPage,
  handleIlchonRequest,
  handleIlchonAccept,
  handleIlchonReject
};
