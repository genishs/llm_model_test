'use strict';

const db = require('../lib/db');
const session = require('../lib/session');
const { hashPassword, verifyPassword } = require('../lib/password');
const R = require('../lib/render');

const USERNAME_RE = /^[a-z0-9_]{4,16}$/;

function validPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return false;
  return /[a-zA-Z]/.test(pw) && /[0-9]/.test(pw);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1e6) { reject(new Error('body too large')); req.destroy(); return; }
      data += chunk;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function parseForm(req) {
  const raw = await readBody(req);
  const out = {};
  for (const pair of raw.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const k = i === -1 ? pair : pair.slice(0, i);
    const v = i === -1 ? '' : pair.slice(i + 1);
    out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return out;
}

// 로그인 폼 (메인)
function loginBody(user) {
  if (user) {
    return `<div class="login-card logged">
      <h2>안녕하세요, ${R.escapeHtml(user.nickname)} 님</h2>
      <p>오늘도 좋은 하루 되세요.</p>
      <div class="actions">
        <a class="btn btn-orange" href="#" id="openMyHompy" data-hompy="/hompy/${R.escapeHtml(user.username)}">내 미니홈피 열기</a>
        <a class="btn" href="/logout">로그아웃</a>
      </div>
    </div>`;
  }
  return `<form class="login-card" method="post" action="/login">
    <h2>로그인</h2>
    <label>아이디
      <input type="text" name="username" autocomplete="username" required>
    </label>
    <label>비밀번호
      <input type="password" name="password" autocomplete="current-password" required>
    </label>
    <div class="actions">
      <button type="submit" class="btn btn-orange">로그인</button>
      <a class="btn" href="/signup">회원가입</a>
    </div>
  </form>`;
}

function mainPage(req, res) {
  const user = session.getUser(req);
  let ilchonPending = 0;
  if (user) {
    try {
      const ilchon = require('./ilchon');
      ilchonPending = ilchon.pendingInCount(user.id);
    } catch (_) {}
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(R.mainLayout({
    user,
    page: '',
    ilchonPending,
    body: `<div class="login-wrap">${loginBody(user)}</div>`
  }));
}

async function handleSignup(req, res) {
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(R.mainLayout({
      user: null, page: '회원가입',
      body: signupForm()
    }));
    return;
  }
  if (req.method !== 'POST') { res.writeHead(405); res.end('Method Not Allowed'); return; }

  const f = await parseForm(req);
  const username = (f.username || '').trim();
  const password = f.password || '';
  const confirm = f.confirm || '';
  const nickname = (f.nickname || '').trim();

  if (!USERNAME_RE.test(username)) {
    return signupError('아이디는 소문자·숫자·밑줄 4~16자로 입력하세요.');
  }
  if (!validPassword(password)) {
    return signupError('비밀번호는 8자 이상, 영문과 숫자를 각각 1자 이상 포함해야 합니다.');
  }
  if (password !== confirm) {
    return signupError('비밀번호가 서로 일치하지 않습니다.');
  }
  const nickLen = Array.from(nickname).length;
  if (nickname.length < 2 || nickLen > 10) {
    return signupError('닉네임은 2~10자로 입력하세요.');
  }
  const d = db.get();
  const exists = d.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    return signupError('이미 사용 중인 아이디입니다.');
  }

  const { hash, salt } = hashPassword(password);
  const now = Date.now();
  const r = d.prepare(
    'INSERT INTO users (username, nickname, password_hash, salt, mood, mood_text, profile_text, title, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  ).run(username, nickname, hash, salt, '평온', '', '안녕하세요!', `${nickname}님의 미니홈피`, now);
  const userId = Number(r.lastInsertRowid);
  const token = session.createSession(userId, session.getToken(req));
  session.setCookie(res, token);

  // 가입하면 바로 로그인된 채로 메인
  const userRow = d.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.writeHead(302, { Location: '/' });
  res.end();

  function signupError(msg) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(R.mainLayout({
      user: null, page: '회원가입',
      body: signupForm(msg)
    }));
  }
}

function signupForm(errorMsg) {
  return `<form class="login-card" method="post" action="/signup">
    <h2>회원가입</h2>
    ${errorMsg ? `<div class="form-error">${R.escapeHtml(errorMsg)}</div>` : ''}
    <label>아이디 <small>(소문자·숫자·밑줄 4~16자)</small>
      <input type="text" name="username" required>
    </label>
    <label>비밀번호 <small>(8자 이상, 영문+숫자)</small>
      <input type="password" name="password" required>
    </label>
    <label>비밀번호 확인
      <input type="password" name="confirm" required>
    </label>
    <label>닉네임 <small>(2~10자)</small>
      <input type="text" name="nickname" required>
    </label>
    <div class="actions">
      <button type="submit" class="btn btn-orange">가입하기</button>
      <a class="btn" href="/">취소</a>
    </div>
  </form>`;
}

async function handleLogin(req, res) {
  if (req.method !== 'POST') {
    // GET 이면 로그인 폼으로
    return mainPage(req, res);
  }
  const f = await parseForm(req);
  const username = (f.username || '').trim();
  const password = f.password || '';
  const oldToken = session.getToken(req);

  const d = db.get();
  const row = USERNAME_RE.test(username)
    ? d.prepare('SELECT * FROM users WHERE username = ?').get(username)
    : null;

  const ok = row && row.password_hash && row.salt
    ? verifyPassword(password, row.password_hash, row.salt)
    : false;
  // row 가 없어도 verifyPassword 는 더미 경로로 같은 시간 소요.
  if (!row) verifyPassword(password, '', '');

  if (!ok) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(R.mainLayout({
      user: null, page: '',
      body: `<div class="login-wrap">${loginFormWithError('아이디 또는 비밀번호가 올바르지 않습니다.')}</div>`
    }));
    return;
  }

  // 성공: 세션 재발급 (로그인 전 세션 폐기)
  const token = session.createSession(row.id, oldToken);
  session.setCookie(res, token);
  res.writeHead(302, { Location: '/' });
  res.end();

  function loginFormWithError(msg) {
    return `<form class="login-card" method="post" action="/login">
      <h2>로그인</h2>
      <div class="form-error">${R.escapeHtml(msg)}</div>
      <label>아이디
        <input type="text" name="username" value="${R.escapeHtml(username)}" autocomplete="username">
      </label>
      <label>비밀번호
        <input type="password" name="password" autocomplete="current-password">
      </label>
      <div class="actions">
        <button type="submit" class="btn btn-orange">로그인</button>
        <a class="btn" href="/signup">회원가입</a>
      </div>
    </form>`;
  }
}

function handleLogout(req, res) {
  const token = session.getToken(req);
  session.destroySession(token);
  session.clearCookie(res);
  res.writeHead(302, { Location: '/' });
  res.end();
}

module.exports = {
  mainPage, handleSignup, handleLogin, handleLogout,
  readBody, parseForm, USERNAME_RE, validPassword, loginBody
};
