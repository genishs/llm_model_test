'use strict';
const { esc } = require('./render');

const FONT_STACK = "'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif";

function logoSvg() {
  return `<svg class="logo" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
    <circle cx="27" cy="27" r="24" fill="#fff7e8" stroke="#ffb24d" stroke-width="3"/>
    <circle cx="19" cy="23" r="2.6" fill="#4a4a4a"/>
    <circle cx="35" cy="23" r="2.6" fill="#4a4a4a"/>
    <path d="M18 32 q9 8 18 0" fill="none" stroke="#4a4a4a" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="15" cy="29" r="2.4" fill="#ffb2b2"/>
    <circle cx="39" cy="29" r="2.4" fill="#ffb2b2"/>
    <path d="M27 2 v6 M9 10 l4 4 M45 10 l-4 4" stroke="#ffb24d" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`;
}

function pageShell({ title, body, extraCss = '', extraHead = '' }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${MAIN_CSS}${extraCss}</style>
${extraHead}
</head>
<body>
${body}
</body>
</html>`;
}

const MAIN_CSS = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: ${FONT_STACK}; font-size: 12px; color: #333; background: #e8f2fb url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="12" cy="14" r="1.5" fill="%23ffffff" opacity="0.6"/><circle cx="52" cy="42" r="1.2" fill="%23ffffff" opacity="0.5"/><circle cx="30" cy="66" r="1.6" fill="%23ffffff" opacity="0.55"/><circle cx="68" cy="12" r="1" fill="%23ffffff" opacity="0.5"/></svg>'); }
a { color: #2a76c4; text-decoration: none; }
a:hover { text-decoration: underline; }
.main-wrap { width: 560px; margin: 0 auto; padding: 40px 0 60px; }
.main-box { background: #fff; border: 1px solid #bcd6ee; border-radius: 10px; box-shadow: 0 2px 8px rgba(90,140,190,.18); overflow: hidden; }
.main-head { background: linear-gradient(#fff8ec, #ffe9c8); border-bottom: 1px solid #f0d9ad; padding: 22px 26px; display: flex; align-items: center; gap: 14px; }
.main-head h1 { font-size: 26px; color: #e07b1f; letter-spacing: 1px; }
.main-head .sub { font-size: 11px; color: #a97c3f; margin-top: 2px; }
.main-body { padding: 26px 30px 30px; }
.greet { font-size: 14px; font-weight: bold; color: #4a4a4a; margin-bottom: 14px; }
.greet b { color: #e07b1f; }
.btn { display: inline-block; font-family: inherit; font-size: 12px; padding: 4px 14px; border: 1px solid #c9a063; border-radius: 4px; background: linear-gradient(#fffdf7, #ffedc9); color: #7a4d12; cursor: pointer; }
.btn:hover { background: linear-gradient(#fff, #ffe4b0); }
.btn.big { font-size: 13px; padding: 7px 22px; }
.btn.plain { background: #f4f4f4; border-color: #bbb; color: #555; }
.link { font-size: 11px; color: #888; }
.ilchon-badge { display: inline-block; background: #d0453e; color: #fff; border-radius: 8px; font-size: 10px; padding: 0 5px; margin-left: 2px; }
.login-rows label { display: block; font-size: 11px; color: #888; margin: 10px 0 3px; }
.login-rows input { width: 220px; font-family: inherit; font-size: 12px; padding: 5px 7px; border: 1px solid #c8d8ea; border-radius: 4px; background: #fbfdff; }
.login-rows input:focus { outline: none; border-color: #7fb2e5; background: #fff; }
.login-actions { margin-top: 18px; display: flex; align-items: center; gap: 12px; }
.err { color: #d0453e; font-size: 11px; margin-top: 12px; min-height: 14px; }
.home-btn-row { display: flex; gap: 10px; align-items: center; margin-top: 8px; }
.main-foot { text-align: center; font-size: 10px; color: #9ab4cc; margin-top: 16px; }
`;

function mainPage({ user, error = '', pendingIlchonCount = 0 }) {
  const ilchonBadge = pendingIlchonCount > 0
    ? ` <span class="ilchon-badge">${pendingIlchonCount}</span>`
    : '';
  const inner = user
    ? `<div class="greet">${esc(user.nickname)}님, 반갑습니다.</div>
       <div class="home-btn-row">
         <button class="btn big" id="openHompy" data-url="/hompy/${esc(user.username)}">내 미니홈피 열기</button>
         <a class="btn" href="/ilchon">일촌 관리${ilchonBadge}</a>
         <button class="btn plain" id="logoutBtn">로그아웃</button>
       </div>
       <p class="link" style="margin-top:14px">친구 홈피 주소: /hompy/minjun · /hompy/soyeon · /hompy/jiho</p>`
    : `<div class="login-rows">
         <label for="loginId">아이디</label>
         <input id="loginId" name="username" autocomplete="username" maxlength="16">
         <label for="loginPw">비밀번호</label>
         <input id="loginPw" name="password" type="password" autocomplete="current-password" maxlength="128">
       </div>
       <div class="login-actions">
         <button class="btn big" id="loginBtn">로그인</button>
         <a class="link" href="/signup">회원가입</a>
       </div>`;
  return pageShell({
    title: '짭이월드',
    body: `<div class="main-wrap">
      <div class="main-box">
        <div class="main-head">${logoSvg()}
          <div><h1>짭이월드</h1><div class="sub">나의 작은 세상, 오늘의 기록</div></div>
        </div>
        <div class="main-body">${inner}<div class="err">${esc(error)}</div></div>
      </div>
      <div class="main-foot">짭이월드 &copy; 2006-2026 · 비상업적 시험용</div>
    </div>
    <script>
    (function(){
      var b = document.getElementById('loginBtn');
      if (b) b.addEventListener('click', function(){
        fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ username: document.getElementById('loginId').value,
                                 password: document.getElementById('loginPw').value }) })
          .then(function(r){ if(r.ok){ location.href='/'; } else { return r.json(); } })
          .then(function(j){ if(j) document.querySelector('.err').textContent = j.error || '로그인에 실패했습니다'; })
          .catch(function(){ document.querySelector('.err').textContent = '서버에 연결할 수 없습니다'; });
      });
      var o = document.getElementById('openHompy');
      if (o) o.addEventListener('click', function(){
        var w = window.open(o.getAttribute('data-url'), 'hompy', 'width=900,height=600');
        if (!w) location.href = o.getAttribute('data-url');
      });
      var l = document.getElementById('logoutBtn');
      if (l) l.addEventListener('click', function(){
        fetch('/api/logout', { method:'POST' }).then(function(){ location.href='/'; location.reload(); });
      });
    })();
    </script>`,
  });
}

function signupPage({ error = '' }) {
  const row = (id, label, type, maxlen) =>
    `<label for="su${id}">${label}</label><input id="su${id}" name="${id.toLowerCase()}" type="${type}" maxlength="${maxlen}">`;
  return pageShell({
    title: '회원가입 - 짭이월드',
    body: `<div class="main-wrap">
      <div class="main-box">
        <div class="main-head">${logoSvg()}
          <div><h1 style="font-size:20px">회원가입</h1><div class="sub">짭이월드에 오신 것을 환영합니다</div></div>
        </div>
        <div class="main-body">
          <div class="login-rows">
            ${row('Username', '아이디 (소문자·숫자·밑줄 4~16자)', 'text', 16)}
            ${row('Password', '비밀번호 (8자 이상, 영문+숫자)', 'password', 128)}
            ${row('Password2', '비밀번호 확인', 'password', 128)}
            ${row('Nickname', '닉네임 (2~10자)', 'text', 10)}
          </div>
          <div class="login-actions"><button class="btn big" id="signupBtn">가입하기</button><a class="link" href="/">로그인으로</a></div>
          <div class="err" id="suErr">${esc(error)}</div>
        </div>
      </div>
    </div>
    <script>
    (function(){
      document.getElementById('signupBtn').addEventListener('click', function(){
        var v = function(n){ return document.querySelector('[name="'+n+'"]').value; };
        fetch('/api/signup', { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ username: v('username'), password: v('password'),
                                 password2: v('password2'), nickname: v('nickname') }) })
          .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
          .then(function(res){ if(res.ok){ location.href='/'; } else { document.getElementById('suErr').textContent = res.j.error || '가입에 실패했습니다'; } })
          .catch(function(){ document.getElementById('suErr').textContent = '서버에 연결할 수 없습니다'; });
      });
    })();
    </script>`,
  });
}

function ilchonPage({ me, friends, received, sent }) {
  const friendRows = friends.length
    ? friends.map((f) => `
        <tr>
          <td><a href="/hompy/${esc(f.username)}" target="_blank" rel="noopener">${esc(f.nickname)}</a></td>
          <td class="call">${esc(f.my_call)}</td>
          <td><a class="btn tiny" href="/hompy/${esc(f.username)}" target="_blank" rel="noopener">홈피</a></td>
        </tr>`).join('')
    : `<tr><td colspan="3" class="empty">일촌이 없어요. 신청을 보내보세요.</td></tr>`;
  const receivedRows = received.length
    ? received.map((r) => `
        <tr>
          <td><a href="/hompy/${esc(r.username)}" target="_blank" rel="noopener">${esc(r.nickname)}</a></td>
          <td class="msg">${esc(r.message) || '(메시지 없음)'}</td>
          <td class="call">나를 ${esc(r.from_call)}로 부를래요 / 내가 상대를 ${esc(r.to_call)}로</td>
          <td class="acts">
            <button class="btn tiny" data-act="accept" data-id="${r.id}">수락</button>
            <button class="btn tiny plain" data-act="reject" data-id="${r.id}">거절</button>
          </td>
        </tr>`).join('')
    : `<tr><td colspan="4" class="empty">받은 신청이 없어요.</td></tr>`;
  const sentRows = sent.length
    ? sent.map((r) => `
        <tr>
          <td><a href="/hompy/${esc(r.username)}" target="_blank" rel="noopener">${esc(r.nickname)}</a></td>
          <td class="msg">${esc(r.message) || '(메시지 없음)'}</td>
          <td class="call">상대를 ${esc(r.from_call)}로 / 나를 ${esc(r.to_call)}로</td>
          <td class="link">대기 중</td>
        </tr>`).join('')
    : `<tr><td colspan="4" class="empty">보낸 신청이 없어요.</td></tr>`;
  return pageShell({
    title: '일촌 관리 - 짭이월드',
    extraCss: `
      .sec { margin-top: 20px; }
      .sec h2 { font-size: 14px; color: #e07b1f; border-bottom: 2px solid #ffe9c8; padding-bottom: 4px; margin-bottom: 8px; }
      table.list { width: 100%; border-collapse: collapse; }
      table.list th { text-align: left; font-size: 11px; color: #999; padding: 4px 6px; border-bottom: 1px solid #e0e8f0; }
      table.list td { font-size: 12px; padding: 6px; border-bottom: 1px solid #eef3f8; vertical-align: top; }
      td.call { color: #888; font-size: 11px; }
      td.msg { color: #555; }
      td.acts { white-space: nowrap; }
      td.empty { color: #aaa; text-align: center; padding: 14px; }
      .btn.tiny { font-size: 11px; padding: 2px 9px; }
      .apply-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .apply-grid label { font-size: 11px; color: #888; display: block; margin-bottom: 3px; }
      .apply-grid input, .apply-grid textarea { width: 100%; font-family: inherit; font-size: 12px; padding: 5px 7px; border: 1px solid #c8d8ea; border-radius: 4px; background: #fbfdff; }
      .apply-grid textarea { height: 50px; resize: vertical; }
    `,
    body: `<div class="main-wrap">
      <div class="main-box">
        <div class="main-head">${logoSvg()}
          <div><h1 style="font-size:22px">일촌 관리</h1><div class="sub">${esc(me.nickname)}님 (${esc(me.username)})</div></div>
        </div>
        <div class="main-body">
          <div class="sec">
            <h2>일촌 신청 보내기</h2>
            <div class="apply-grid">
              <div>
                <label for="apUser">상대 아이디</label>
                <input id="apUser" maxlength="16" placeholder="예: soyeon">
              </div>
              <div>
                <label for="apFrom">내가 상대를 부를 이름</label>
                <input id="apFrom" maxlength="10">
              </div>
              <div>
                <label for="apTo">상대가 나를 부를 이름</label>
                <input id="apTo" maxlength="10">
              </div>
              <div>
                <label for="apMsg">메시지 (100자 이하)</label>
                <textarea id="apMsg" maxlength="100"></textarea>
              </div>
            </div>
            <div style="margin-top:10px"><button class="btn" id="applyBtn">일촌 신청 보내기</button> <span class="err" id="apErr"></span></div>
          </div>
          <div class="sec">
            <h2>받은 일촌 신청</h2>
            <table class="list">
              <tr><th>신청한 사람</th><th>메시지</th><th>호칭</th><th></th></tr>
              ${receivedRows}
            </table>
          </div>
          <div class="sec">
            <h2>보낸 일촌 신청</h2>
            <table class="list">
              <tr><th>상대</th><th>메시지</th><th>호칭</th><th></th></tr>
              ${sentRows}
            </table>
          </div>
          <div class="sec">
            <h2>내 일촌 목록</h2>
            <table class="list">
              <tr><th>일촌</th><th>내가 상대를 부르는 이름</th><th></th></tr>
              ${friendRows}
            </table>
          </div>
        </div>
      </div>
      <div class="main-foot" style="margin-top:14px"><a href="/">메인으로</a></div>
    </div>
    <script>
    (function(){
      function post(url, payload, done){
        fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
          .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
          .then(done).catch(function(){ location.reload(); });
      }
      document.getElementById('applyBtn').addEventListener('click', function(){
        var errEl = document.getElementById('apErr');
        errEl.textContent = '';
        post('/api/ilchon/apply', {
          to_username: document.getElementById('apUser').value.trim(),
          from_call: document.getElementById('apFrom').value.trim(),
          to_call: document.getElementById('apTo').value.trim(),
          message: document.getElementById('apMsg').value.trim()
        }, function(res){
          if (res.ok) location.reload();
          else errEl.textContent = res.j.error || '신청에 실패했습니다';
        });
      });
      document.querySelectorAll('button[data-act]').forEach(function(b){
        b.addEventListener('click', function(){
          post(b.getAttribute('data-act') === 'accept' ? '/api/ilchon/accept' : '/api/ilchon/reject',
            { request_id: parseInt(b.getAttribute('data-id'), 10) },
            function(res){ location.reload(); });
        });
      });
    })();
    </script>`,
  });
}

module.exports = { mainPage, signupPage, ilchonPage, pageShell, MAIN_CSS, logoSvg, FONT_STACK };
