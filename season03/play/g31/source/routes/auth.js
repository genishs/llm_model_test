const { db } = require('../db');
const { hashPassword, generateSalt, comparePasswords, createSession } = require('../auth');
const { escapeHtml } = require('../utils');

function handleSignup(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const username = params.get('username');
    const password = params.get('password');
    const passwordConfirm = params.get('passwordConfirm');
    const nickname = params.get('nickname');

    if (!username || !password || !passwordConfirm || !nickname) {
      return sendError(res, '모든 필드를 입력해 주세요.', 400);
    }

    if (password !== passwordConfirm) {
      return sendError(res, '비밀번호가 일치하지 않습니다.', 400);
    }

    if (!/^[a-z0-9_]{4,16}$/.test(username)) {
      return sendError(res, '아이디는 소문자, 숫자, 밑줄 조합으로 4~16자여야 합니다.', 400);
    }

    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      return sendError(res, '비밀번호는 8자 이상이며 영문과 숫자를 각각 1자 이상 포함해야 합니다.', 400);
    }

    if (nickname.length < 2 || nickname.length > 10) {
      return sendError(res, '닉네임은 2~10자여야 합니다.', 400);
    }

    try {
      const salt = generateSalt();
      const hash = hashPassword(password, salt);
      const now = new Date().toISOString();
      
      db.prepare(`
        INSERT INTO users (username, password_hash, salt, nickname, mood, mood_text, profile_text, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(username, hash, salt, nickname, '평온', '', '안녕하세요!', now);

      const sessionId = createSession(db.prepare('SELECT id FROM users WHERE username = ?').get(username).id);
      
      res.writeHead(302, { 
        'Set-Cookie': `sessionId=${sessionId}; HttpOnly; SameSite=Lax; Path=/`,
        'Location': '/' 
      });
      res.end();
    } catch (e) {
      if (e.message.includes('UNIQUE constraint failed: users.username')) {
        sendError(res, '이미 사용 중인 아이디입니다.', 400);
      } else {
        sendError(res, '서버 오류가 발생했습니다.', 500);
      }
    }
  });
}

function handleLogin(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const username = params.get('username');
    const password = params.get('password');

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    
    // Check for lockout
    const attempt = db.prepare('SELECT * FROM login_attempts WHERE username = ?').get(username);
    if (attempt && attempt.lock_until) {
      if (new Date(attempt.lock_until) > new Date()) {
        return sendError(res, '로그인 시도 횟수 초과로 5분간 잠금되었습니다.', 429);
      } else {
        db.prepare('UPDATE login_attempts SET lock_until = NULL, attempts = 0 WHERE username = ?').run(username);
      }
    }

    // Constant time comparison and avoid timing attacks
    let isValid = false;
    if (user) {
      isValid = comparePasswords(user.password_hash, password, user.salt);
    } else {
      comparePasswords('0000000000000000000000000000000000000000000000000000000000000000', 'dummy', 'dummy');
    }

    if (!isValid) {
      if (username) {
        db.prepare(`
          INSERT INTO login_attempts (username, attempts) 
          VALUES (?, 1) 
          ON CONFLICT(username) DO UPDATE SET attempts = attempts + 1
        `).run(username);
        
        const updated = db.prepare('SELECT attempts FROM login_attempts WHERE username = ?').get(username);
        if (updated && updated.attempts >= 5) {
          const lockUntil = new Date(Date.now() + 5 * 60 * 1000).toISOString();
          db.prepare('UPDATE login_attempts SET lock_until = ? WHERE username = ?').run(lockUntil, username);
        }
      }
      return sendError(res, '아이디 또는 비밀번호가 올바르지 않습니다.', 401);
    }

    // Success: reset attempts
    db.prepare('DELETE FROM login_attempts WHERE username = ?').run(username);

    const sessionId = createSession(user.id);
    
    // Session regeneration: destroy old session if exists
    const cookies = req.headers.cookie || '';
    const oldSessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
    if (oldSessionId) {
      const { destroySession } = require('../auth');
      destroySession(oldSessionId);
    }

    res.writeHead(302, { 
      'Set-Cookie': `sessionId=${sessionId}; HttpOnly; SameSite=Lax; Path=/`,
      'Location': '/' 
    });
    res.end();
  });
}

function handleLogout(req, res) {
  const cookies = req.headers.cookie || '';
  const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
  if (sessionId) {
    const { destroySession } = require('../auth');
    destroySession(sessionId);
  }
  res.writeHead(302, { 
    'Set-Cookie': 'sessionId=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
    'Location': '/' 
  });
  res.end();
}

function renderSignup() {
  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>짭이월드 - 회원가입</title>
      <link rel="stylesheet" href="/public/css/style.css">
    </head>
    <body class="main-body">
      <div class="main-container">
        <div class="logo-container">
          <div class="logo">짭이월드</div>
        </div>
        <div class="signup-box">
          <form action="/signup" method="POST">
             <div class="input-group">
               <input type="text" name="username" placeholder="아이디(4~16자)" required>
               <input type="password" name="password" placeholder="비밀번호(8자 이상)" required>
               <input type="password" name="passwordConfirm" placeholder="비밀번호 확인" required>
               <input type="text" name="nickname" placeholder="닉네임(2~10자)" required>
             </div>
            <button type="submit" class="signup-btn">가입하기</button>
          </form>
          <div class="signup-footer">
            <a href="/">로그인 화면으로</a>
          </div>
        </div>
      </body>
      </html>
    `;
}

function sendError(res, message, statusCode) {
  res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>오류 - 짭이월드</title>
      <link rel="stylesheet" href="/public/css/style.css">
    </head>
    <body class="main-body">
      <div class="main-container">
        <div class="error-box">
          <p>${escapeHtml(message)}</p>
          <a href="javascript:history.back()">돌아가기</a>
        </div>
      </div>
    </body>
    </html>
  `);
}

module.exports = {
  handleSignup,
  handleLogin,
  handleLogout,
  renderSignup,
  sendError
};
