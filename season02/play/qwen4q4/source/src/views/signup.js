'use strict';

const { layout, logoSvg, wordmark, esc } = require('./common');

const SIGNUP_ERRORS = {
  username: '아이디는 소문자·숫자·밑줄만 써서 4~16자여야 합니다',
  username_taken: '이미 사용 중인 아이디입니다',
  password: '비밀번호는 8자 이상이고 영문과 숫자를 각각 1자 이상 포함해야 합니다',
  confirm: '비밀번호 확인이 일치하지 않습니다',
  nickname: '닉네임은 2~10자여야 합니다',
};

function renderSignup({ error = '', username = '', nickname = '' }) {
  const msg = error ? (SIGNUP_ERRORS[error] || '회원가입 처리 중 문제가 생겼습니다') : '';
  const body = `<div class="card main-card">
  <div class="main-head">
    ${logoSvg()}
    ${wordmark()}
  </div>
  <form method="post" action="/signup" class="login-form" autocomplete="off">
    <h2 class="form-title">회원가입</h2>
    ${msg ? `<p class="msg error" role="alert">${esc(msg)}</p>` : ''}
    <label class="field">
      <span>아이디 <em>(소문자·숫자·밑줄 4~16자)</em></span>
      <input type="text" name="username" minlength="4" maxlength="16" pattern="[a-z0-9_]{4,16}" value="${esc(username)}" required>
    </label>
    <label class="field">
      <span>비밀번호 <em>(8자 이상, 영문·숫자 각각 1자 이상)</em></span>
      <input type="password" name="password" minlength="8" maxlength="128" required>
    </label>
    <label class="field">
      <span>비밀번호 확인</span>
      <input type="password" name="confirm" minlength="8" maxlength="128" required>
    </label>
    <label class="field">
      <span>닉네임 <em>(2~10자)</em></span>
      <input type="text" name="nickname" minlength="2" maxlength="10" value="${esc(nickname)}" required>
    </label>
    <div class="form-buttons">
      <button type="submit" class="btn primary">가입하기</button>
      <a class="btn" href="/">로그인</a>
    </div>
  </form>
</div>`;
  return layout({ title: '회원가입 - 짭이월드', bodyClass: 'page-center', body });
}

module.exports = { renderSignup };