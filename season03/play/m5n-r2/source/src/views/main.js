import { escapeHtml, layout, logoSvg } from './shared.js';

function brand() {
  return `<div class="brand">${logoSvg()}<h1>짭이월드</h1><p>나만의 작은 세상</p></div>`;
}

export function renderMain({ user = null, error = '', incomingCount = 0 }) {
  let content;
  if (user) {
    const hompyUrl = `/hompy/${encodeURIComponent(user.id)}?tab=home`;
    content = `<main class="main-card main-card--welcome">
  ${brand()}
  <section class="welcome-panel">
    <p class="greeting"><strong>${escapeHtml(user.nickname)}</strong> 님, 반갑습니다.</p>
    <a class="button button--primary button--wide" data-open-hompy href="${hompyUrl}">내 미니홈피 열기</a>
    <a class="button button--wide" href="/ilchon">일촌 관리${Number(incomingCount) > 0 ? ` (받은 신청 ${Number(incomingCount)})` : ''}</a>
    <form method="post" action="/logout">
      <button class="button button--wide" type="submit">로그아웃</button>
    </form>
  </section>
  <p class="main-note">작고 아기자기한 나만의 공간</p>
</main>`;
  } else {
    content = `<main class="main-card">
  ${brand()}
  <form class="login-form" method="post" action="/login">
    <label>아이디<input type="text" name="id" autocomplete="username" required autofocus></label>
    <label>비밀번호<input type="password" name="password" autocomplete="current-password" required></label>
    ${error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
    <button class="button button--primary button--wide" type="submit">로그인</button>
  </form>
  <p class="signup-link">아직 회원이 아니신가요? <a href="/signup">회원가입</a></p>
</main>`;
  }
  return layout({ title: user ? '내 미니홈피' : '로그인', bodyClass: 'main-page', content });
}

export function renderSignup({ values = {}, error = '' }) {
  const content = `<main class="main-card signup-card">
  ${brand()}
  <h2 class="form-title">회원가입</h2>
  <form class="signup-form" method="post" action="/signup">
    <label>아이디<input type="text" name="id" value="${escapeHtml(values.id ?? '')}" minlength="4" maxlength="16" pattern="[a-z0-9_]+" autocomplete="username" required autofocus><small>소문자·숫자·밑줄 4~16자</small></label>
    <label>닉네임<input type="text" name="nickname" value="${escapeHtml(values.nickname ?? '')}" minlength="2" maxlength="10" autocomplete="nickname" required></label>
    <label>비밀번호<input type="password" name="password" minlength="8" autocomplete="new-password" required><small>8자 이상, 영문과 숫자를 각각 포함</small></label>
    <label>비밀번호 확인<input type="password" name="passwordConfirm" minlength="8" autocomplete="new-password" required></label>
    ${error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ''}
    <button class="button button--primary button--wide" type="submit">가입하기</button>
  </form>
  <p class="signup-link"><a href="/">로그인으로 돌아가기</a></p>
</main>`;
  return layout({ title: '회원가입', bodyClass: 'main-page', content });
}
