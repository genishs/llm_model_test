'use strict';

const { layout, logoSvg, wordmark, esc } = require('./common');

// 메인 페이지: 로그인 전(로그인 폼) / 로그인 후(인사말·내 미니홈피 열기·일촌 관리·로그아웃)
function renderMain({ session, user, error = '', username = '', ilchonPending = 0 }) {
  if (session && user) {
    const body = `<div class="card main-card">
  <div class="main-head">
    ${logoSvg()}
    ${wordmark()}
  </div>
  <p class="greeting"><b>${esc(user.nickname)}</b>님, 안녕하세요!</p>
  <div class="main-actions">
    <button type="button" class="btn primary" data-open-hompy="/hompy/${encodeURIComponent(user.username)}?tab=home">내 미니홈피 열기</button>
    <a class="btn" href="/ilchon">일촌 관리</a>
    <form method="post" action="/logout" class="inline-form">
      <button type="submit" class="btn">로그아웃</button>
    </form>
  </div>
  <p class="hint ilchon-count">받은 일촌 신청 ${ilchonPending}건</p>
  <p class="hint">다른 사람의 미니홈피는 주소(/hompy/아이디)나 방명록 작성자 링크로 갈 수 있어요.</p>
</div>`;
    return layout({ title: '짭이월드', bodyClass: 'page-center', body });
  }

  const body = `<div class="card main-card">
  <div class="main-head">
    ${logoSvg()}
    ${wordmark()}
  </div>
  <form method="post" action="/login" class="login-form" autocomplete="off">
    ${error ? `<p class="msg error" role="alert">${esc(error)}</p>` : ''}
    <label class="field">
      <span>아이디</span>
      <input type="text" name="username" maxlength="16" value="${esc(username)}" required>
    </label>
    <label class="field">
      <span>비밀번호</span>
      <input type="password" name="password" maxlength="128" required>
    </label>
    <div class="form-buttons">
      <button type="submit" class="btn primary">로그인</button>
      <a class="btn" href="/signup">회원가입</a>
    </div>
  </form>
</div>`;
  return layout({ title: '짭이월드', bodyClass: 'page-center', body });
}

module.exports = { renderMain };