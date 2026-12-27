'use strict';

const { escapeHtml, escapeAttr } = require('./view');

const SITE_CSS = `
* { box-sizing:border-box; }
body { margin:0; background:linear-gradient(#bfe0ff,#dff6ff); font-family:'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; color:#333; }
a { color:#d1570a; }
.container { max-width:640px; margin:0 auto; padding:40px 20px; }
.card { background:#fff; border:1px solid #f0c28a; border-radius:16px; padding:32px; box-shadow:0 6px 20px rgba(0,0,0,0.1); margin-bottom:20px; }
.logo { font-size:34px; font-weight:bold; color:#f0841f; text-align:center; margin-bottom:6px; }
.logo span { color:#d1570a; }
.tagline { text-align:center; color:#888; font-size:12px; margin-bottom:24px; }
.field { margin-bottom:14px; }
.field label { display:block; font-weight:bold; margin-bottom:4px; color:#555; font-size:12px; }
.field input { width:100%; padding:9px 10px; border:1px solid #f0c28a; border-radius:8px; font-family:inherit; font-size:13px; }
.btn { display:block; width:100%; background:#f0841f; color:#fff; border:1px solid #d1570a; border-radius:8px; padding:10px; font-size:13px; font-weight:bold; cursor:pointer; text-align:center; text-decoration:none; }
.btn:hover { background:#e0760f; }
.links { text-align:center; margin-top:16px; font-size:12px; }
.links a { margin:0 8px; }
.error { color:#d00; font-size:12px; margin-bottom:10px; }
.topbar2 { display:flex; justify-content:flex-end; align-items:center; padding:10px 20px; font-size:12px; }
.topbar2 .greeting { font-weight:bold; margin-right:14px; color:#333; }
.topbar2 a { color:#d1570a; margin-left:12px; text-decoration:none; }
.hint { color:#999; font-size:11px; margin-top:3px; }
`;

function renderMain({ me }) {
  if (me) {
    return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>짭이월드</title><style>${SITE_CSS}</style></head>
<body>
<div class="topbar2">
  <span class="greeting">${escapeHtml(me.nickname)}님, 안녕하세요!</span>
  <a href="/hompy/${escapeAttr(me.id)}">내 미니홈피 열기</a>
  <a href="/logout">로그아웃</a>
</div>
<div class="container">
  <div class="card">
    <div class="logo">짭<span>이월드</span></div>
    <div class="tagline">당신만의 작은 홈피를 만들어 보세요</div>
    <div style="text-align:center; margin-top:20px;">
      <a class="btn" style="display:inline-block;width:auto;padding:10px 30px;" href="/hompy/${escapeAttr(me.id)}">내 미니홈피 열기</a>
    </div>
    <div style="margin-top:24px; font-size:12px; color:#666; line-height:1.6;">
      <p>방록과 프로필, 오늘 기분을 정리하고 친구들의 방문을 기다려보세요.</p>
    </div>
  </div>
</div>
<script>
// 팝업이 막힌 경우를 위해 미니홈피 링크를 일반 탭에서도 열 수 있음
</script>
</body></html>`;
  }
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>짭이월드</title><style>${SITE_CSS}</style></head>
<body>
<div class="container">
  <div class="card">
    <div class="logo">짭<span>이월드</span></div>
    <div class="tagline">2000년대 감성, 미니홈피를 오마주했습니다</div>
    <form method="post" action="/login">
      <div class="field"><label>아이디</label><input name="id" autocomplete="username" required></div>
      <div class="field"><label>비밀번호</label><input type="password" name="password" autocomplete="current-password" required></div>
      <button class="btn" type="submit">로그인</button>
    </form>
    <div class="links"><a href="/signup">회원가입</a><a href="/hompy/minjun">미니홈피 보기</a></div>
  </div>
</div>
</body></html>`;
}

function renderSignup({ error }) {
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>짭이월드 · 회원가입</title><style>${SITE_CSS}</style></head>
<body>
<div class="container">
  <div class="card">
    <div class="logo">짭<span>이월드</span></div>
    <div class="tagline">회원가입</div>
    ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
    <form method="post" action="/signup">
      <div class="field"><label>아이디 (소문자·숫자·밑줄 4~16자)</label><input name="id" pattern="[a-z0-9]{4,16}" title="소문자·숫자·밑줄 4~16자" required></div>
      <div class="field"><label>비밀번호 (8자 이상, 영문·숫자 각각 1자 이상)</label><input type="password" name="password" autocomplete="new-password" required></div>
      <div class="field"><label>비밀번호 확인</label><input type="password" name="password2" autocomplete="new-password" required></div>
      <div class="field"><label>닉네임 (2~10자)</label><input name="nickname" minlength="2" maxlength="10" required></div>
      <button class="btn" type="submit">가입하기</button>
    </form>
    <div class="links"><a href="/">로그인</a></div>
  </div>
</div>
</body></html>`;
}

module.exports = { renderMain, renderSignup };
