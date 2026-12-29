'use strict';
const { esc, nl2brEsc, fmtNum, seoulTime, seoulDate, todayKeyKst } = require('./render');

const FONT_STACK = "'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif";

const TABS = [
  { id: 'home', label: '홈' },
  { id: 'profile', label: '프로필' },
  { id: 'diary', label: '다이어리' },
  { id: 'photo', label: '사진첩' },
  { id: 'guestbook', label: '방명록' },
  { id: 'board', label: '게시판' },
];

function profileArt() {
  return `<svg viewBox="0 0 160 160" width="160" height="160" aria-hidden="true">
    <rect x="0" y="0" width="160" height="160" fill="#eaf4fd"/>
    <circle cx="80" cy="150" r="60" fill="#cfe6f8"/>
    <circle cx="80" cy="66" r="34" fill="#ffd9b0" stroke="#e8b88a" stroke-width="2"/>
    <path d="M46 62 q6 -30 34 -30 q28 0 34 30 q-10 -12 -34 -12 q-24 0 -34 12z" fill="#6b4a2f"/>
    <circle cx="67" cy="66" r="3" fill="#4a3a2c"/>
    <circle cx="93" cy="66" r="3" fill="#4a3a2c"/>
    <path d="M70 80 q10 8 20 0" fill="none" stroke="#c96f4a" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="60" cy="74" r="4" fill="#ffc9c9" opacity="0.8"/>
    <circle cx="100" cy="74" r="4" fill="#ffc9c9" opacity="0.8"/>
    <path d="M50 104 q30 14 60 0 l8 46 q-38 14 -76 0 z" fill="#ffb24d" stroke="#e8952f" stroke-width="2"/>
    <circle cx="132" cy="34" r="10" fill="#fff3b0" stroke="#f5d34d" stroke-width="2"/>
  </svg>`;
}

const HOMPY_CSS = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; }
body { font-family: ${FONT_STACK}; font-size: 12px; color: #333;
  background: #cfe4f5 repeating-linear-gradient(45deg, rgba(255,255,255,.25) 0 14px, rgba(255,255,255,0) 14px 28px);
  display: flex; align-items: center; justify-content: center; overflow: hidden; }
.hompy { width: 900px; height: 600px; background: #fff; border: 1px solid #9db8d4; border-radius: 8px;
  box-shadow: 0 4px 18px rgba(70,110,160,.35); display: flex; flex-direction: column; overflow: hidden; position: relative; }
.hp-top { height: 44px; flex: 0 0 44px; background: linear-gradient(#fffdf6, #ffedc9); border-bottom: 1px solid #e8cf9f;
  display: flex; align-items: center; padding: 0 14px; gap: 14px; }
.hp-counts { font-size: 11px; color: #8a6a33; white-space: nowrap; }
.hp-counts b { color: #e07b1f; font-size: 12px; }
.hp-title { font-size: 13px; font-weight: bold; color: #5a4a2a; flex: 1; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hp-top .home-link { font-size: 10px; color: #b09057; }
.hp-main { flex: 1; display: flex; min-height: 0; }
.hp-left { width: 190px; flex: 0 0 190px; border-right: 1px dashed #c9d8e8; padding: 12px 12px; overflow: hidden; background: #fbfdff; }
.hp-photo { width: 160px; height: 160px; margin: 0 auto; border: 4px solid #fff; outline: 1px solid #d4c49a; border-radius: 4px;
  box-shadow: 0 1px 4px rgba(120,100,60,.25); overflow: hidden; background: #eaf4fd; }
.hp-mood { text-align: center; margin-top: 12px; font-size: 11px; }
.hp-mood .t { color: #999; font-size: 10px; letter-spacing: 1px; }
.hp-mood .m { color: #e07b1f; font-weight: bold; font-size: 12px; margin-top: 2px; }
.hp-mood .mt { color: #777; margin-top: 3px; min-height: 14px; }
.hp-pftext { margin-top: 12px; padding: 8px; border: 1px dashed #d8c9a3; border-radius: 4px; background: #fffaf0;
  font-size: 11px; color: #666; line-height: 1.5; height: 62px; overflow: hidden; }
.hp-nick { text-align: center; margin-top: 12px; font-weight: bold; font-size: 13px; color: #4a4a4a; }
.hp-center { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.hp-content { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px; }
.hp-right { width: 70px; flex: 0 0 70px; border-left: 1px solid #e2ecf6; background: #f4f8fc; display: flex; flex-direction: column; }
.tab { flex: 1; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #7a8aa0;
  background: #e8eff7; border-left: 1px solid #d8e4f0; cursor: pointer; text-decoration: none;
  border-top: 1px solid #fff; }
.tab:hover { color: #e07b1f; background: #f2f8fe; }
.tab.active { background: #fff; color: #e07b1f; font-weight: bold; border-left: none; margin-left: -1px; position: relative; z-index: 2;
  box-shadow: -3px 0 4px rgba(120,150,190,.12); }
.tab.active::before { content: ''; position: absolute; left: -6px; top: 50%; width: 0; height: 0;
  border-top: 5px solid transparent; border-bottom: 5px solid transparent; border-right: 6px solid #fff; }
/* 홈 탭 */
.home-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.hcell { border: 1px dashed #c9b98a; border-radius: 6px; background: #fffdf7; min-height: 120px; overflow: hidden; }
.hcell h3 { font-size: 12px; color: #8a6a33; background: #fff3d8; padding: 6px 10px; border-bottom: 1px dashed #e0cfa0; }
.hcell ul { list-style: none; padding: 6px 10px; }
.hcell li { font-size: 11px; color: #666; padding: 4px 0; border-bottom: 1px dotted #eee0c0; }
.hcell li:last-child { border-bottom: none; }
.hcell li .d { color: #aaa; font-size: 10px; display: block; }
.hcell .empty { color: #bbb; font-size: 11px; padding: 20px 0; text-align: center; }
/* 프로필 탭 */
.pro { text-align: center; padding-top: 6px; }
.pro .ph { width: 160px; height: 160px; margin: 0 auto 12px; border: 4px solid #fff; outline: 1px solid #d4c49a; border-radius: 4px; overflow: hidden; background: #eaf4fd; }
.pro .nm { font-size: 16px; font-weight: bold; color: #4a4a4a; }
.pro .tbl { margin: 14px auto 0; width: 320px; border-collapse: collapse; text-align: left; }
.pro .tbl td { font-size: 11px; padding: 6px 8px; border: 1px dashed #d8c9a3; color: #666; }
.pro .tbl td:first-child { width: 90px; background: #fff8ea; color: #a07c3a; font-weight: bold; }
.pro .full { white-space: pre-wrap; line-height: 1.5; }
/* 방명록 */
.gb-form { border: 1px dashed #c9b98a; border-radius: 6px; background: #fffdf7; padding: 10px 12px; margin-bottom: 12px; }
.gb-form textarea { width: 100%; height: 74px; resize: none; font-family: inherit; font-size: 12px; padding: 6px;
  border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; }
.gb-form .bar { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.gb-form .cnt { font-size: 10px; color: #999; }
.btn { font-family: inherit; font-size: 11px; padding: 3px 12px; border: 1px solid #c9a063; border-radius: 4px;
  background: linear-gradient(#fffdf7, #ffedc9); color: #7a4d12; cursor: pointer; }
.btn:hover { background: linear-gradient(#fff, #ffe4b0); }
.btn.danger { border-color: #cf8d88; background: linear-gradient(#fff, #ffe1de); color: #a04438; }
.gb-err { color: #d0453e; font-size: 11px; min-height: 14px; margin-top: 4px; }
.gb-list { }
.gb-item { border-bottom: 1px dotted #e0d2ae; padding: 8px 2px; }
.gb-item .meta { font-size: 10px; color: #999; margin-bottom: 3px; }
.gb-item .meta a { color: #2a76c4; font-weight: bold; font-size: 11px; }
.gb-item .body { font-size: 12px; color: #555; line-height: 1.5; white-space: pre-wrap; }
.gb-item .del { float: right; }
.pager { text-align: center; margin-top: 10px; }
.pager a, .pager span { display: inline-block; min-width: 20px; padding: 2px 5px; margin: 0 1px; font-size: 11px;
  border: 1px solid #d8e4f0; border-radius: 3px; color: #2a76c4; background: #f7fafd; text-decoration: none; }
.pager span.cur { background: #e07b1f; color: #fff; border-color: #e07b1f; font-weight: bold; }
.pager .dots { border: none; background: none; color: #aaa; }
/* 준비중 */
.wip { text-align: center; padding: 90px 0; color: #b9a97e; font-size: 13px; letter-spacing: 1px; }
.wip .ic { font-size: 30px; display: block; margin-bottom: 12px; color: #d8c494; }
/* 다이어리 */
.dl-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.dl-head h3 { font-size: 13px; color: #8a6a33; }
.dl-form { border: 1px dashed #c9b98a; border-radius: 6px; background: #fffdf7; padding: 10px 12px; margin-bottom: 12px; }
.dl-form .frow { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
.dl-form input[type=date], .dl-form input[type=text] { font-family: inherit; font-size: 12px; padding: 4px 6px; border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; }
.dl-form input[type=text] { flex: 1; }
.dl-form textarea { width: 100%; height: 90px; resize: none; font-family: inherit; font-size: 12px; padding: 6px; border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; }
.dl-form .bar { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.dl-err { color: #d0453e; font-size: 11px; min-height: 14px; margin-top: 4px; }
.dl-item { border: 1px dashed #d8c9a3; border-radius: 5px; background: #fffefb; padding: 8px 10px; margin-bottom: 8px; }
.dl-item .meta { font-size: 10px; color: #999; display: flex; align-items: center; gap: 6px; }
.dl-item .meta .d { color: #e07b1f; font-weight: bold; }
.dl-item .ttl { font-size: 12px; font-weight: bold; color: #555; margin-top: 3px; }
.dl-item .ttl a { color: #2a76c4; text-decoration: none; }
.dl-item .ttl a:hover { text-decoration: underline; }
.dl-item .bd { font-size: 12px; color: #666; line-height: 1.5; white-space: pre-wrap; margin-top: 5px; }
.dl-item .del { float: right; }
.dl-detail { border: 1px dashed #c9b98a; border-radius: 6px; background: #fffdf7; padding: 12px 14px; }
.dl-detail h4 { font-size: 13px; color: #5a4a2a; margin-bottom: 4px; }
.dl-detail .meta { font-size: 10px; color: #999; margin-bottom: 8px; }
.dl-detail .bd { font-size: 12px; color: #555; line-height: 1.6; white-space: pre-wrap; }
.backlink { font-size: 11px; color: #2a76c4; display: inline-block; margin-bottom: 10px; text-decoration: none; }
.backlink:hover { text-decoration: underline; }
/* 사진첩 */
.ph-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.ph-cell { border: 1px solid #d8e4f0; border-radius: 5px; background: #f7fafd; overflow: hidden; text-align: center; }
.ph-cell .thumb { display: block; width: 100%; aspect-ratio: 1/1; object-fit: cover; border-bottom: 1px solid #e2ecf6; }
.ph-cell .cap { padding: 5px 4px 6px; }
.ph-cell .cap .t { font-size: 11px; color: #555; font-weight: bold; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ph-cell .cap .t a { color: #2a76c4; text-decoration: none; }
.ph-cell .cap .t a:hover { text-decoration: underline; }
.ph-cell .cap .d { font-size: 10px; color: #aaa; display: block; margin-top: 2px; }
.ph-cell .cap .cc { font-size: 10px; color: #e07b1f; }
.ph-detail { text-align: center; }
.ph-detail img { max-width: 100%; max-height: 300px; border: 4px solid #fff; outline: 1px solid #d4c49a; border-radius: 4px; box-shadow: 0 1px 5px rgba(120,100,60,.25); background: #eaf4fd; }
.ph-detail .ttl { font-size: 14px; font-weight: bold; color: #5a4a2a; margin-top: 8px; }
.ph-detail .meta { font-size: 10px; color: #999; margin-top: 3px; }
.ph-detail .act { margin-top: 6px; }
/* 사진 댓글 */
.pc-list { margin-top: 14px; text-align: left; border-top: 1px dashed #d8c9a3; padding-top: 10px; }
.pc-list h4 { font-size: 12px; color: #8a6a33; margin-bottom: 8px; }
.pc-item { border-bottom: 1px dotted #e0d2ae; padding: 6px 2px; }
.pc-item .meta { font-size: 10px; color: #999; }
.pc-item .meta a { color: #2a76c4; font-weight: bold; font-size: 11px; }
.pc-item .body { font-size: 12px; color: #555; margin-top: 2px; }
.pc-item .del { float: right; }
.pc-form { margin-top: 10px; display: flex; gap: 6px; align-items: center; }
.pc-form input { flex: 1; font-family: inherit; font-size: 12px; padding: 4px 6px; border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; }
.pc-form .cnt { font-size: 10px; color: #999; white-space: nowrap; }
/* 게시판 */
.b-list {}
.b-item { border-bottom: 1px dotted #e0d2ae; padding: 8px 2px; display: flex; align-items: baseline; gap: 8px; }
.b-item .no { font-size: 10px; color: #aaa; width: 26px; text-align: right; flex: 0 0 26px; }
.b-item .ttl { font-size: 12px; font-weight: bold; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.b-item .ttl a { color: #2a76c4; text-decoration: none; }
.b-item .ttl a:hover { text-decoration: underline; }
.b-item .d { font-size: 10px; color: #aaa; white-space: nowrap; }
.b-form { border: 1px dashed #c9b98a; border-radius: 6px; background: #fffdf7; padding: 10px 12px; margin-bottom: 12px; }
.b-form input[type=text] { width: 100%; font-family: inherit; font-size: 12px; padding: 4px 6px; border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; margin-bottom: 6px; }
.b-form textarea { width: 100%; height: 100px; resize: none; font-family: inherit; font-size: 12px; padding: 6px; border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; }
.b-form .bar { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.b-detail { border: 1px dashed #c9b98a; border-radius: 6px; background: #fffdf7; padding: 12px 14px; }
.b-detail h4 { font-size: 13px; color: #5a4a2a; margin-bottom: 4px; }
.b-detail .meta { font-size: 10px; color: #999; margin-bottom: 8px; }
.b-detail .bd { font-size: 12px; color: #555; line-height: 1.6; white-space: pre-wrap; }
/* v3: 일촌·공개 범위·프로필·파도타기 */
.hp-sec { margin-top: 12px; padding-top: 10px; border-top: 1px dashed #c9d8e8; }
.hp-sec h4 { font-size: 10px; color: #7a8aa0; letter-spacing: 1px; margin-bottom: 6px; display: flex; align-items: center; gap: 4px; }
.hp-sec h4 .badge { background: #e07b1f; color: #fff; border-radius: 8px; font-size: 9px; padding: 0 5px; }
.hp-wave { display: block; width: 100%; font-family: inherit; font-size: 11px; padding: 6px 4px; border: 1px solid #9fc6ea; border-radius: 6px;
  background: linear-gradient(#f2f9ff, #dceeff); color: #2a6fb0; cursor: pointer; text-align: center; }
.hp-wave:hover { background: linear-gradient(#fff, #cfe8ff); }
.hp-wave .msg { font-size: 10px; color: #2a6fb0; display: block; margin-top: 2px; }
.hp-friend { list-style: none; }
.hp-friend li { font-size: 11px; color: #666; padding: 3px 0; border-bottom: 1px dotted #e6eef7; }
.hp-friend li:last-child { border-bottom: none; }
.hp-friend li a { color: #2a76c4; text-decoration: none; }
.hp-friend li a:hover { text-decoration: underline; }
.hp-friend li .call { color: #aaa; font-size: 10px; }
.hp-friend .empty { color: #bbb; font-size: 10px; padding: 6px 0; text-align: center; }
.hp-apply { margin-top: 6px; }
.hp-apply input { width: 100%; font-family: inherit; font-size: 11px; padding: 3px 5px; border: 1px solid #c8d8ea; border-radius: 4px; background: #fbfdff; margin-bottom: 4px; }
.hp-apply .row { display: flex; gap: 4px; }
.hp-apply .row input { flex: 1; }
.hp-apply button { width: 100%; font-family: inherit; font-size: 11px; padding: 3px 6px; border: 1px solid #c9a063; border-radius: 4px;
  background: linear-gradient(#fffdf7, #ffedc9); color: #7a4d12; cursor: pointer; margin-top: 4px; }
.hp-apply .err { color: #d0453e; font-size: 10px; min-height: 12px; margin-top: 2px; }
.hp-pedit { margin-top: 6px; }
.hp-pedit label { font-size: 10px; color: #888; display: block; margin: 4px 0 2px; }
.hp-pedit input, .hp-pedit select, .hp-pedit textarea { width: 100%; font-family: inherit; font-size: 11px; padding: 3px 5px; border: 1px solid #c8d8ea; border-radius: 4px; background: #fbfdff; }
.hp-pedit textarea { height: 52px; resize: vertical; }
.hp-pedit button { width: 100%; font-family: inherit; font-size: 11px; padding: 4px 6px; border: 1px solid #c9a063; border-radius: 4px;
  background: linear-gradient(#fffdf7, #ffedc9); color: #7a4d12; cursor: pointer; margin-top: 6px; }
.hp-pedit .err { color: #d0453e; font-size: 10px; min-height: 12px; margin-top: 2px; }
.vis-sel { font-family: inherit; font-size: 11px; padding: 3px 5px; border: 1px solid #d8c9a3; border-radius: 4px; background: #fff; }
.vis-badge { display: inline-block; font-size: 9px; border-radius: 3px; padding: 0 5px; margin-left: 4px; vertical-align: middle; }
.vis-전체 { background: #e6f2e6; color: #4a7a4a; border: 1px solid #b8d8b8; }
.vis-일촌 { background: #e8f0fb; color: #2a6fb0; border: 1px solid #b8d0ee; }
.vis-비공개 { background: #f5e8e8; color: #a05555; border: 1px solid #e0c0c0; }
`;

function tabLink(owner, tab) {
  return `/hompy/${esc(owner.username)}?tab=${tab}`;
}

function visBadge(v) {
  const val = ['전체', '일촌', '비공개'].includes(v) ? v : '전체';
  return `<span class="vis-badge vis-${val}">${val}</span>`;
}

function contentForTab(ctx) {
  const { owner, tab, guestRows, guestTotal, guestPage, guestPerPage, recentGuests, viewer } = ctx;
  const isOwner = viewer && viewer.id === owner.id;
  if (tab === 'home') {
    const cell = (title, items, hrefFn) => {
      const body = items.length
        ? `<ul>${items.map((it) => `<li><span class="t"><a href="${hrefFn(it)}" style="color:#2a76c4;text-decoration:none">${esc(it.title)}</a></span><span class="d">${esc(it.date)}</span></li>`).join('')}</ul>`
        : `<div class="empty">새 글이 없습니다</div>`;
      return `<div class="hcell"><h3>${title}</h3>${body}</div>`;
    };
    const dItems = recentDiaries(ctx).map((d) => ({ title: d.title, date: d.diary_date, id: d.id }));
    const pItems = recentPhotos(ctx).map((p) => ({ title: p.title, date: seoulDate(p.created_at), id: p.id }));
    const bItems = recentBoards(ctx).map((b) => ({ title: b.title, date: seoulDate(b.created_at), id: b.id }));
    const gbItems = recentGuests.map((g) => {
      const lines = g.body.split('\n').slice(0, 3).map((l) => l.trim()).filter(Boolean);
      return { title: `${g.nickname}님`, lines: [...(lines.slice(0, 2)), seoulTime(g.created_at)] };
    });
    const gbCell = (title, items) => {
      const body = items.length
        ? `<ul>${items.map((it) => `<li><span class="t">${esc(it.title)}</span>${it.lines.map((l) => esc(l)).join(' · ')}</li>`).join('')}</ul>`
        : `<div class="empty">새 글이 없습니다</div>`;
      return `<div class="hcell"><h3>${title}</h3>${body}</div>`;
    };
    return `${cell('다이어리', dItems, (it) => `?tab=diary&diary=${it.id}`)}${cell('사진첩', pItems, (it) => `?tab=photo&photo=${it.id}`)}${cell('게시판', bItems, (it) => `?tab=board&board=${it.id}`)}${gbCell('방명록', gbItems)}`;
  }
  if (tab === 'profile') {
    const moodOptions = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'].map((m) =>
      `<option value="${m}"${owner.mood === m ? ' selected' : ''}>${m}</option>`).join('');
    const editForm = isOwner ? `<div class="hp-pedit" style="width:320px;margin:16px auto 0;text-align:left">
      <h4 style="font-size:11px;color:#8a6a33;margin-bottom:6px">프로필 수정</h4>
      <label for="pfTitle">홈피 제목 (1~20자)</label>
      <input type="text" id="pfTitle" maxlength="20" value="${esc(owner.home_title)}">
      <label for="pfMood">오늘의 기분</label>
      <select id="pfMood">${moodOptions}</select>
      <label for="pfText">프로필 글 (200자 이하)</label>
      <textarea id="pfText" maxlength="200">${esc(owner.profile_text)}</textarea>
      <button id="pfOk">저장</button>
      <div class="err" id="pfErr"></div>
    </div>` : '';
    return `<div class="pro">
      <div class="ph">${profileArt()}</div>
      <div class="nm">${esc(owner.nickname)}</div>
      <table class="tbl">
        <tr><td>아이디</td><td>${esc(owner.username)}</td></tr>
        <tr><td>홈피 제목</td><td>${esc(owner.home_title)}</td></tr>
        <tr><td>가입일</td><td>${esc(seoulDate(owner.created_at))}</td></tr>
        <tr><td>오늘의 기분</td><td>${esc(owner.mood)} ${esc(owner.mood_text || '')}</td></tr>
        <tr><td>프로필</td><td class="full">${esc(owner.profile_text)}</td></tr>
      </table>
      ${editForm}
    </div>`;
  }
  if (tab === 'guestbook') {
    const totalPages = Math.max(1, Math.ceil(guestTotal / guestPerPage));
    const startNo = guestTotal - (guestPage - 1) * guestPerPage;
    const items = guestRows.map((g, i) => {
      const no = startNo - i;
      const canDel = viewer && (viewer.id === g.author_id || viewer.id === owner.id);
      return `<div class="gb-item">
        ${canDel ? `<button class="btn danger del" data-gid="${g.id}">삭제</button>` : ''}
        <div class="meta"><a href="/hompy/${esc(g.username)}" data-hompy="${esc(g.username)}">${esc(g.nickname)}</a> · ${esc(seoulTime(g.created_at))}</div>
        <div class="body">${nl2brEsc(g.body)}</div>
      </div>`;
    }).join('');
    let pager = '';
    if (totalPages > 1) {
      let links = '';
      for (let p = 1; p <= totalPages; p++) {
        if (p === guestPage) links += `<span class="cur">${p}</span>`;
        else if (p === 1 || p === totalPages || Math.abs(p - guestPage) <= 2)
          links += `<a href="?tab=guestbook&page=${p}">${p}</a>`;
        else if (p === guestPage - 3 || p === guestPage + 3) links += `<span class="dots">…</span>`;
      }
      pager = `<div class="pager">${links}</div>`;
    }
    return `<div class="gb-form">
      <textarea id="gbText" maxlength="500" placeholder="방명록을 남기세요 (최대 500자)"></textarea>
      <div class="bar"><span class="cnt" id="gbCnt">0/500</span><button class="btn" id="gbOk">확인</button></div>
      <div class="gb-err" id="gbErr"></div>
    </div>
    <div class="gb-list">${items || '<div class="empty" style="color:#bbb;text-align:center;padding:16px 0">방명록이 아직 없어요. 첫 글을 남겨보세요</div>'}</div>
    ${pager}`;
  }
  if (tab === 'diary') {
    if (ctx.diaryDetail) {
      const d = ctx.diaryDetail;
      return `<a class="backlink" href="?tab=diary">&lt; 목록으로</a>
        <div class="dl-detail">
          <h4>${esc(d.title)}${isOwner ? visBadge(d.visibility) : ''}</h4>
          <div class="meta">${esc(d.diary_date)}${isOwner ? visBadge(d.visibility) : ''}</div>
          <div class="bd">${nl2brEsc(d.body)}</div>
          ${isOwner ? `<div style="margin-top:10px;text-align:right"><button class="btn danger" id="dlDelBtn" data-did="${d.id}">삭제</button></div>` : ''}
        </div>`;
    }
    const items = ctx.diaryRows.map((d) => {
      return `<div class="dl-item">
        ${isOwner ? `<button class="btn danger del" data-did="${d.id}">삭제</button>` : ''}
        <div class="meta"><span class="d">${esc(d.diary_date)}</span>${isOwner ? visBadge(d.visibility) : ''}</div>
        <div class="ttl"><a href="?tab=diary&diary=${d.id}">${esc(d.title)}</a></div>
        <div class="bd">${nl2brEsc(d.body)}</div>
      </div>`;
    }).join('');
    const form = isOwner ? `<div class="dl-form">
      <div class="frow">
        <input type="date" id="dlDate" value="${todayKeyKst()}">
        <input type="text" id="dlTitle" maxlength="50" placeholder="제목 (1~50자)">
      </div>
      <textarea id="dlBody" maxlength="5000" placeholder="오늘의 기록을 남겨보세요 (최대 5000자)"></textarea>
      <div class="frow" style="margin-top:6px">
        <label style="font-size:11px;color:#888">공개 범위</label>
        <select id="dlVis" class="vis-sel">
          <option value="전체">전체</option>
          <option value="일촌">일촌만</option>
          <option value="비공개">비공개</option>
        </select>
      </div>
      <div class="bar"><span class="cnt" id="dlCnt">0/5000</span><button class="btn" id="dlOk">확인</button></div>
      <div class="dl-err" id="dlErr"></div>
    </div>` : '';
    return `<div class="dl-head"><h3>다이어리</h3></div>
      ${form}
      <div class="dl-list">${items || '<div class="empty" style="color:#bbb;text-align:center;padding:16px 0">다이어리가 아직 없어요</div>'}</div>`;
  }
  if (tab === 'photo') {
    if (ctx.photoDetail) {
      const ph = ctx.photoDetail;
      const comments = ctx.photoComments || [];
      const cItems = comments.map((c) => {
        const canDel = viewer && (viewer.id === c.author_id || viewer.id === owner.id);
        return `<div class="pc-item">
          ${canDel ? `<button class="btn danger del" data-pcid="${c.id}">삭제</button>` : ''}
          <div class="meta"><a href="/hompy/${esc(c.username)}" data-hompy="${esc(c.username)}">${esc(c.nickname)}</a> · ${esc(seoulTime(c.created_at))}</div>
          <div class="body">${nl2brEsc(c.body)}</div>
        </div>`;
      }).join('');
      const cForm = viewer ? `<div class="pc-form">
        <input type="text" id="pcInput" maxlength="100" placeholder="댓글 쓰기 (최대 100자)">
        <span class="cnt" id="pcCnt">0/100</span>
        <button class="btn" id="pcOk">확인</button>
      </div>
      <div class="dl-err" id="pcErr"></div>` : '';
      return `<a class="backlink" href="?tab=photo">&lt; 사진첩으로</a>
        <div class="ph-detail">
          <img src="/photo/${esc(ph.file_name)}" alt="${esc(ph.title)}">
          <div class="ttl">${esc(ph.title)}</div>
          <div class="meta">${esc(seoulDate(ph.created_at))} · ${Math.round(ph.size / 1024)}KB</div>
          ${isOwner ? `<div class="act"><button class="btn danger" id="phDelBtn" data-pid="${ph.id}">삭제</button></div>` : ''}
          <div class="pc-list">
            <h4>댓글 ${comments.length}</h4>
            ${cItems || '<div style="color:#bbb;font-size:11px;padding:8px 0">아직 댓글이 없어요. 첫 댓글을 남겨보세요</div>'}
            ${cForm}
          </div>
        </div>`;
    }
    const cells = ctx.photoRows.map((p) => {
      return `<div class="ph-cell">
        <a href="?tab=photo&photo=${p.id}"><img class="thumb" src="/photo/${esc(p.file_name)}" alt="${esc(p.title)}"></a>
        <div class="cap">
          <span class="t"><a href="?tab=photo&photo=${p.id}">${esc(p.title)}</a> <span class="cc">[${p.comment_count}]</span></span>
          <span class="d">${esc(seoulDate(p.created_at))}</span>
        </div>
      </div>`;
    }).join('');
    const form = isOwner ? `<div class="dl-form">
      <div class="frow">
        <input type="file" id="phFile" accept=".png,.jpg,.jpeg,image/png,image/jpeg" style="font-size:11px">
        <input type="text" id="phTitle" maxlength="30" placeholder="제목 (1~30자)">
      </div>
      <div class="bar"><span class="cnt" style="font-size:10px;color:#999">PNG·JPEG / 200KB 이하</span><button class="btn" id="phOk">올리기</button></div>
      <div class="dl-err" id="phErr"></div>
    </div>` : '';
    return `<div class="dl-head"><h3>사진첩</h3></div>
      ${form}
      <div class="ph-grid">${cells || '<div class="empty" style="color:#bbb;text-align:center;padding:16px 0;grid-column:1/-1">사진이 아직 없어요</div>'}</div>`;
  }
  if (tab === 'board') {
    if (ctx.boardDetail) {
      const b = ctx.boardDetail;
      return `<a class="backlink" href="?tab=board">&lt; 목록으로</a>
        <div class="b-detail">
          <h4>${esc(b.title)}</h4>
          <div class="meta">${esc(seoulTime(b.created_at))}</div>
          <div class="bd">${nl2brEsc(b.body)}</div>
          ${isOwner ? `<div style="margin-top:10px;text-align:right"><button class="btn danger" id="bDelBtn" data-bid="${b.id}">삭제</button></div>` : ''}
        </div>`;
    }
    const total = ctx.boardRows.length;
    const items = ctx.boardRows.map((b, i) => {
      const no = total - i;
      return `<div class="b-item">
        <span class="no">${no}</span>
        <span class="ttl"><a href="?tab=board&board=${b.id}">${esc(b.title)}</a></span>
        <span class="d">${esc(seoulDate(b.created_at))}</span>
        ${isOwner ? `<button class="btn danger del" data-bid="${b.id}">삭제</button>` : ''}
      </div>`;
    }).join('');
    const form = isOwner ? `<div class="b-form">
      <input type="text" id="bTitle" maxlength="50" placeholder="제목 (1~50자)">
      <textarea id="bBody" maxlength="3000" placeholder="내용을 입력하세요 (최대 3000자)"></textarea>
      <div class="bar"><span class="cnt" id="bCnt">0/3000</span><button class="btn" id="bOk">확인</button></div>
      <div class="dl-err" id="bErr"></div>
    </div>` : '';
    return `<div class="dl-head"><h3>게시판</h3></div>
      ${form}
      <div class="b-list">${items || '<div class="empty" style="color:#bbb;text-align:center;padding:16px 0">게시글이 아직 없어요</div>'}</div>`;
  }
  return `<div class="wip"><span class="ic">+</span>준비 중입니다</div>`;
}

function recentDiaries(ctx) { return ctx.recentDiaries || []; }
function recentPhotos(ctx) { return ctx.recentPhotos || []; }
function recentBoards(ctx) { return ctx.recentBoards || []; }

function hompyPage(ctx) {
  const { owner, viewer, tab, today, total, guestRows, guestTotal, guestPage, guestPerPage, recentGuests } = ctx;
  const active = TABS.find((t) => t.id === tab) ? tab : 'home';
  const viewerIsOwner = viewer && viewer.id === owner.id;
  const ilchonFriends = ctx.ilchonFriends || [];
  const ilchonMyCall = ctx.ilchonMyCall || null;
  const tabsHtml = TABS.map(
    (t) => `<a class="tab${t.id === active ? ' active' : ''}" href="${tabLink(owner, t.id)}">${t.label}</a>`
  ).join('');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${esc(owner.home_title)}</title>
<style>${HOMPY_CSS}</style>
</head>
<body>
<div class="hompy">
  <div class="hp-top">
    <div class="hp-counts">TODAY <b>${fmtNum(today)}</b> &nbsp;|&nbsp; TOTAL <b>${fmtNum(total)}</b></div>
    <div class="hp-title">${esc(owner.home_title)}</div>
    <a class="home-link" href="/">메인</a>
  </div>
  <div class="hp-main">
    <div class="hp-left">
      <div class="hp-photo">${profileArt()}</div>
      <div class="hp-mood">
        <div class="t">TODAY IS</div>
        <div class="m">${esc(owner.mood)}</div>
        <div class="mt">${esc(owner.mood_text || '')}</div>
      </div>
      <div class="hp-pftext">${nl2brEsc(owner.profile_text)}</div>
      <div class="hp-nick">${esc(owner.nickname)}</div>
      ${viewer ? `<div class="hp-sec">
        ${viewerIsOwner
          ? `<button class="hp-wave" id="waveBtn">파도타기<span class="msg" id="waveMsg"></span></button>`
          : (ilchonMyCall
            ? `<div style="font-size:10px;color:#aaa;text-align:center;padding:2px 0">나를 ${esc(ilchonMyCall)}이라 불러주세요</div>`
            : '')}
      </div>` : ''}
      ${viewer ? `<div class="hp-sec">
        <h4>일촌 <span class="badge">${ilchonFriends.length}</span></h4>
        <ul class="hp-friend">
          ${ilchonFriends.length
            ? ilchonFriends.map((f) => `<li><a href="/hompy/${esc(f.username)}" data-hompy="${esc(f.username)}">${esc(f.nickname)}</a> <span class="call">(${esc(f.my_call)})</span></li>`).join('')
            : `<li class="empty">일촌이 없어요</li>`}
        </ul>
        ${!viewerIsOwner ? `<div class="hp-apply">
          <input type="text" id="apFrom" maxlength="10" placeholder="상대가 나를 부를 이름">
          <div class="row"><input type="text" id="apTo" maxlength="10" placeholder="내가 상대를 부를 이름"></div>
          <div class="row"><input type="text" id="apMsg" maxlength="100" placeholder="메시지 (100자 이하)"></div>
          <button id="apBtn">일촌 신청</button>
          <div class="err" id="apErr"></div>
        </div>` : ''}
      </div>` : ''}
    </div>
    <div class="hp-center"><div class="hp-content" id="hpContent">
      ${contentForTab({ ...ctx, tab: active })}
    </div></div>
    <div class="hp-right">${tabsHtml}</div>
  </div>
</div>
<script>
(function(){
  var owner = ${JSON.stringify({ id: owner.id, username: owner.username })};
  var tab = ${JSON.stringify(active)};
  var isOwner = ${viewer && viewer.id === owner.id ? 'true' : 'false'};
  function api(url, body, errId) {
    fetch(url, { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify(body || {}) })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        if (res.ok) location.reload();
        else if (errId) { var e = document.getElementById(errId); if (e) e.textContent = res.j.error || '실패했습니다'; }
      }).catch(function(){ if (errId) { var e = document.getElementById(errId); if (e) e.textContent = '서버에 연결할 수 없습니다'; } });
  }
  var gbErr = document.getElementById('gbErr');
  if (tab === 'guestbook') {
    var ta = document.getElementById('gbText');
    var cnt = document.getElementById('gbCnt');
    if (ta) {
      ta.addEventListener('input', function(){ cnt.textContent = ta.value.length + '/500'; });
      document.getElementById('gbOk').addEventListener('click', function(){
        api('/api/guestbook/add', { owner_username: owner.username, body: ta.value }, 'gbErr');
      });
    }
  }
  if (tab === 'diary' && isOwner) {
    var dlTa = document.getElementById('dlBody');
    var dlCnt = document.getElementById('dlCnt');
    if (dlTa) {
      dlTa.addEventListener('input', function(){ dlCnt.textContent = dlTa.value.length + '/5000'; });
      document.getElementById('dlOk').addEventListener('click', function(){
        api('/api/diary/add', { owner_username: owner.username, diary_date: document.getElementById('dlDate').value, title: document.getElementById('dlTitle').value, body: dlTa.value, visibility: document.getElementById('dlVis').value }, 'dlErr');
      });
    }
    var dlDel = document.getElementById('dlDelBtn');
    if (dlDel) dlDel.addEventListener('click', function(){
      if (!confirm('삭제할까요?')) return;
      api('/api/diary/delete', { diary_id: Number(dlDel.getAttribute('data-did')) });
    });
  }
  if (tab === 'photo' && isOwner) {
    var phOk = document.getElementById('phOk');
    if (phOk) phOk.addEventListener('click', function(){
      var f = document.getElementById('phFile').files[0];
      if (!f) { var e = document.getElementById('phErr'); if (e) e.textContent = '파일을 선택하세요'; return; }
      if (f.size > 204800) { var e2 = document.getElementById('phErr'); if (e2) e2.textContent = '200KB 이하의 사진만 올릴 수 있습니다'; return; }
      var rd = new FileReader();
      rd.onload = function(){
        var b64 = rd.result.split(',')[1];
        api('/api/photo/upload', { owner_username: owner.username, title: document.getElementById('phTitle').value, data: b64 }, 'phErr');
      };
      rd.onerror = function(){ var e3 = document.getElementById('phErr'); if (e3) e3.textContent = '파일을 읽을 수 없습니다'; };
      rd.readAsDataURL(f);
    });
    var phDel = document.getElementById('phDelBtn');
    if (phDel) phDel.addEventListener('click', function(){
      if (!confirm('삭제할까요?')) return;
      api('/api/photo/delete', { photo_id: Number(phDel.getAttribute('data-pid')) });
    });
  }
  if (tab === 'photo') {
    var pcIn = document.getElementById('pcInput');
    var pcCnt = document.getElementById('pcCnt');
    if (pcIn) {
      pcIn.addEventListener('input', function(){ pcCnt.textContent = pcIn.value.length + '/100'; });
      var pcOk = document.getElementById('pcOk');
      if (pcOk) pcOk.addEventListener('click', function(){
        var pid = ${ctx.photoDetail ? ctx.photoDetail.id : 'null'};
        if (pid) api('/api/photo/comment/add', { photo_id: pid, body: pcIn.value }, 'pcErr');
      });
    }
  }
  if (tab === 'board' && isOwner) {
    var bTa = document.getElementById('bBody');
    var bCnt = document.getElementById('bCnt');
    if (bTa) {
      bTa.addEventListener('input', function(){ bCnt.textContent = bTa.value.length + '/3000'; });
      document.getElementById('bOk').addEventListener('click', function(){
        api('/api/board/add', { owner_username: owner.username, title: document.getElementById('bTitle').value, body: bTa.value }, 'bErr');
      });
    }
    var bDel = document.getElementById('bDelBtn');
    if (bDel) bDel.addEventListener('click', function(){
      if (!confirm('삭제할까요?')) return;
      api('/api/board/delete', { board_id: Number(bDel.getAttribute('data-bid')) });
    });
  }
  document.querySelectorAll('.del').forEach(function(b){
    b.addEventListener('click', function(){
      if (!confirm('삭제할까요?')) return;
      var gid = b.getAttribute('data-gid');
      var did = b.getAttribute('data-did');
      var bid = b.getAttribute('data-bid');
      var pcid = b.getAttribute('data-pcid');
      if (gid) api('/api/guestbook/delete', { guest_id: Number(gid) }, 'gbErr');
      else if (did) api('/api/diary/delete', { diary_id: Number(did) }, 'dlErr');
      else if (bid) api('/api/board/delete', { board_id: Number(bid) }, 'bErr');
      else if (pcid) api('/api/photo/comment/delete', { comment_id: Number(pcid) }, 'pcErr');
    });
  });
  document.querySelectorAll('[data-hompy]').forEach(function(a){
    a.addEventListener('click', function(e){
      e.preventDefault();
      var u = a.getAttribute('data-hompy');
      var w = window.open('/hompy/' + encodeURIComponent(u), 'hompy2', 'width=900,height=600');
      if (!w) location.href = '/hompy/' + encodeURIComponent(u);
    });
  });
  // v3: 파도타기
  var waveBtn = document.getElementById('waveBtn');
  if (waveBtn) waveBtn.addEventListener('click', function(){
    var msg = document.getElementById('waveMsg');
    fetch('/hompy/wave')
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (j.ok) {
          var w = window.open('/hompy/' + encodeURIComponent(j.username), 'hompy2', 'width=900,height=600');
          if (!w) location.href = '/hompy/' + encodeURIComponent(j.username);
          if (msg) msg.textContent = '파도타기 출발!';
        } else {
          if (msg) msg.textContent = j.error || '갈 곳이 없어요';
        }
      }).catch(function(){ if (msg) msg.textContent = '서버에 연결할 수 없습니다'; });
  });
  // v3: 프로필 수정
  var pfOk = document.getElementById('pfOk');
  if (pfOk) pfOk.addEventListener('click', function(){
    api('/api/profile/update', {
      username: owner.username,
      home_title: document.getElementById('pfTitle').value,
      mood: document.getElementById('pfMood').value,
      profile_text: document.getElementById('pfText').value
    }, 'pfErr');
  });
  // v3: 일촌 신청
  var apBtn = document.getElementById('apBtn');
  if (apBtn) apBtn.addEventListener('click', function(){
    api('/api/ilchon/apply', {
      to_username: owner.username,
      from_call: document.getElementById('apFrom').value.trim(),
      to_call: document.getElementById('apTo').value.trim(),
      message: document.getElementById('apMsg').value.trim()
    }, 'apErr');
  });
})();
</script>
</body>
</html>`;
}

module.exports = { hompyPage, TABS, HOMPY_CSS };
