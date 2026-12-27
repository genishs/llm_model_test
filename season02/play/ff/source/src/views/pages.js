'use strict';
const { basePage } = require('./layout');
const { LOGO_SVG } = require('../util/art');
const { escapeHtml } = require('../util/html');
const ilchon = require('../ilchon');

function mainPage({ user, flash }) {
  let content;
  if (user) {
    const incoming = ilchon.countIncoming(user.id);
    content = `<div class="site">
  <header class="site-head">
    ${LOGO_SVG}
    <nav class="site-nav">
      <a class="btn" href="/hompy/${encodeURIComponent(user.username)}?tab=home" onclick="return openHompy(this.href)">내 미니홈피 열기</a>
      <a class="btn primary" href="/ilchon">일촌 관리${incoming ? ` (${incoming})` : ''}</a>
      <form method="post" action="/logout" class="inline-form"><button type="submit" class="btn">로그아웃</button></form>
    </nav>
  </header>
  ${flash ? `<p class="flash">${escapeHtml(flash)}</p>` : ''}
  <section class="site-body">
    <p class="greeting">${escapeHtml(user.nickname)}님, 어서 오세요.${incoming ? ` 새로 받은 일촌 신청이 <strong>${incoming}</strong>건 있습니다. <a href="/ilchon">일촌 관리</a>` : ''}</p>
    <p class="hint">미니홈피는 작은 팝업 창으로 열립니다. 다른 사람의 미니홈피는 <code>/hompy/아이디</code> 주소로 갈 수 있습니다.</p>
    <ul class="demo-links">
      <li><a href="/hompy/minjun?tab=home" onclick="return openHompy(this.href)">민준님의 미니홈피</a></li>
      <li><a href="/hompy/soyeon?tab=guestbook" onclick="return openHompy(this.href)">소연님의 미니홈피</a></li>
      <li><a href="/hompy/jiho?tab=home" onclick="return openHompy(this.href)">지호님의 미니홈피</a></li>
    </ul>
  </section>
  <footer class="site-foot">짭이월드 · 오마주 시험용 사이트</footer>
</div>`;
  } else {
    content = `<div class="site">
  <header class="site-head">${LOGO_SVG}</header>
  ${flash ? `<p class="flash">${escapeHtml(flash)}</p>` : ''}
  <section class="site-body login-box">
    <h2>로그인</h2>
    <form method="post" action="/login" class="stack">
      <label>아이디<input type="text" name="username" maxlength="16" autocomplete="username" required></label>
      <label>비밀번호<input type="password" name="password" maxlength="72" autocomplete="current-password" required></label>
      <button type="submit" class="btn primary">로그인</button>
    </form>
    <p class="hint"><a href="/signup">회원가입</a></p>
  </section>
  <footer class="site-foot">짭이월드 · 오마주 시험용 사이트</footer>
</div>`;
  }
  return basePage({ title: '짭이월드', content, styles: ['/css/main.css'], scripts: ['/js/openhompy.js'] });
}

function signupPage({ flash }) {
  const content = `<div class="site">
  <header class="site-head">${LOGO_SVG}</header>
  ${flash ? `<p class="flash error">${escapeHtml(flash)}</p>` : ''}
  <section class="site-body login-box">
    <h2>회원가입</h2>
    <form method="post" action="/signup" class="stack">
      <label>아이디<input type="text" name="username" maxlength="16" required hint="소문자·숫자·밑줄 4~16자"></label>
      <p class="field-hint">소문자·숫자·밑줄로 4~16자</p>
      <label>닉네임<input type="text" name="nickname" maxlength="10" required></label>
      <p class="field-hint">2~10자</p>
      <label>비밀번호<input type="password" name="password" maxlength="72" required></label>
      <p class="field-hint">8자 이상, 영문과 숫자 각각 1자 이상</p>
      <label>비밀번호 확인<input type="password" name="passwordConfirm" maxlength="72" required></label>
      <button type="submit" class="btn primary">가입하기</button>
    </form>
    <p class="hint"><a href="/">로그인으로 돌아가기</a></p>
  </section>
  <footer class="site-foot">짭이월드 · 오마주 시험용 사이트</footer>
</div>`;
  return basePage({ title: '회원가입 · 짭이월드', content, styles: ['/css/main.css'] });
}

module.exports = { mainPage, signupPage };
