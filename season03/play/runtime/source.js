// 원본 코드 보기: ../app.json 의 목록으로 파일을 골라 글자 그대로 보여 준다
const app = await (await fetch('../app.json')).json();
const list = document.getElementById('files'), code = document.getElementById('code'), name = document.getElementById('name'), raw = document.getElementById('raw');
const total = app.files.reduce((n, f) => n + f.size, 0);
document.getElementById('sum').textContent = `파일 ${app.files.length}개 · ${total.toLocaleString('ko-KR')}바이트`;
for (const f of app.files) { const li = document.createElement('li'), a = document.createElement('a'); a.href = '#' + f.path; a.textContent = f.path; const s = document.createElement('small'); s.textContent = ` ${f.size.toLocaleString('ko-KR')}`; li.append(a, s); list.append(li); }
async function show() {
  const p = decodeURIComponent(location.hash.slice(1)), f = app.files.find((x) => x.path === p) || app.files.find((x) => x.path === 'server.js');
  for (const a of list.querySelectorAll('a')) a.toggleAttribute('aria-current', a.textContent === f.path);
  name.textContent = f.path; raw.href = f.path; document.getElementById('sha').textContent = f.sha256;
  code.textContent = await (await fetch(f.path)).text(); code.parentNode.scrollTop = 0;
}
addEventListener('hashchange', show); show();
