const { getSession } = require('../auth');
const { escapeHtml } = require('../utils');

function renderMain(userId, nickname, requestCount = 0) {
  if (userId) {
    return `
      <!DOCTYPE html>
      <html lang="ko">
      <head>
        <meta charset="UTF-8">
        <title>짭이월드 - 메인</title>
        <link rel="stylesheet" href="/public/css/style.css">
      </head>
      <body class="main-body">
        <div class="main-container">
          <div class="logo-container">
            <div class="logo">짭이월드</div>
          </div>
          <div class="user-welcome">
            <h2>안녕하세요, ${escapeHtml(nickname)}님!</h2>
            <div class="main-actions">
              <button onclick="window.open('/hompy/me', 'mini', 'width=900,height=600')">내 미니홈피 열기</button>
              <a href="/ilchon" class="ilchon-link">일촌 관리 (${requestCount})</a>
              <a href="/logout" class="logout-link">로그아웃</a>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  } else {
    return `
      <!DOCTYPE html>
      <html lang="ko">
      <head>
        <meta charset="UTF-8">
        <title>짭이월드 - 로그인</title>
        <link rel="stylesheet" href="/public/css/style.css">
      </head>
      <body class="main-body">
        <div class="main-container">
          <div class="logo-container">
            <div class="logo">짭이월드</div>
          </div>
          <div class="login-box">
            <form action="/login" method="POST">
              <div class="input-group">
                <input type="text" name="username" placeholder="아이디" required>
                <input type="password" name="password" placeholder="비밀번호" required>
              </div>
              <button type="submit" class="login-btn">로그인</button>
            </form>
            <div class="login-footer">
              <a href="/signup">회원가입</a>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  }
}

module.exports = {
  renderMain
};
