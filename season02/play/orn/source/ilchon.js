'use strict';

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const escapeAttr = escapeHtml;

// 두 사용자 간 일촌 관계(서로 수락)가年成立되어 있는지
function isIlchon(db, a, b) {
  if (a === b) return false;
  const row = db.prepare('SELECT 1 FROM ilchon WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) AND status = ?').get(a, b, b, a, 'accepted');
  return !!row;
}

// 두 사람 사이로 이미 신청이 가 있는지 (어느 방향이든 대기 중). 수락/거절된 과거 관계는 무시.
function hasPendingBetween(db, a, b) {
  if (a === b) return false;
  const row = db.prepare('SELECT 1 FROM ilchon WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) AND status = ?').get(a, b, b, a, 'pending');
  return !!row;
}

// 내가 다른 사람에게 보낸 대기 신청
function myPendingOut(db, fromId) {
  return db.prepare('SELECT * FROM ilchon WHERE from_id = ? AND status = ? ORDER BY id DESC').all(fromId, 'pending');
}

// 내가 다른 사람에게 보낸 신청 (모든 상태)
function mySentAll(db, fromId) {
  return db.prepare('SELECT * FROM ilchon WHERE from_id = ? ORDER BY id DESC').all(fromId);
}

// 내가 받은 신청 (모든 상태)
function myReceivedAll(db, toId) {
  return db.prepare('SELECT * FROM ilchon WHERE to_id = ? ORDER BY id DESC').all(toId);
}

// 상대를 부를 때의 내 일촌명 (쌍방 수락되었을 때 상대 쪽에서 지은 이름)
function ilchonNameFromMeToOther(db, meId, otherId) {
  const row = db.prepare('SELECT to_name FROM ilchon WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) AND status = ?').get(meId, otherId, otherId, meId, 'accepted');
  return row ? row.to_name : null;
}

// 내 일촌 목록 (서로 수락된 상대만)
function myIlchons(db, meId) {
  const rows = db.prepare(
    'SELECT i.*, u.nickname AS other_nickname ' +
    'FROM ilchon i LEFT JOIN users u ON u.id = CASE WHEN i.from_id=? THEN i.to_id ELSE i.from_id END ' +
    'WHERE i.status=? AND ((i.from_id=? AND i.to_id=?) OR (i.to_id=? AND i.from_id=?)) ' +
    'ORDER BY i.created_at DESC'
  ).all(meId, 'accepted', meId, meId, meId, meId);
  return rows.map(r => {
    const otherId = r.from_id === meId ? r.to_id : r.from_id;
    const nameRow = db.prepare('SELECT to_name FROM ilchon WHERE from_id=? AND to_id=? AND status=?').get(meId, otherId, 'accepted');
    return {
      other_id: otherId,
      other_nickname: r.other_nickname,
      my_name: nameRow ? nameRow.to_name : '',
      created_at: r.created_at,
    };
  });
}

// 다이어리 글 접근 권한 검사. 있으면 {allowed, present}
// present = 글이 실제로 존재하는지 (숨길 때 404 vs 403 구분)
function checkDiaryAccess(db, entry, meId, ownerId) {
  const vis = entry.visibility || '전체';
  if (vis === '전체') return { allowed: true, present: true };
  if (meId === ownerId) return { allowed: true, present: true };
  if (vis === '비공개') return { allowed: false, present: true };
  if (vis === '일촌') {
    if (isIlchon(db, meId, ownerId)) return { allowed: true, present: true };
    return { allowed: false, present: true };
  }
  return { allowed: true, present: true };
}

// ---------- UI (일촌 맺기 버튼 + 관리 페이지) ----------
function ilchonButtonSvg() {
  return `<svg viewBox="0 0 16 16" width="12" height="12" style="vertical-align:-1px"><path d="M8 1l1.8 3.6L13 5.4l-3 2.9.7 4.1L8 10.9 4.3 12.4l.7-4.1-3-2.9 3.2-.8z" fill="#fff"/></svg>`;
}

function ilchonLeftBlock(user, me) {
  // 왼쪽 열에 「일촌 맺기」 버튼 또는 상태 표시
  if (!me || me.id === user.id) return '';
  const accepted = isIlchon(dbForUI(), me.id, user.id);
  const pending = hasPendingBetween(dbForUI(), me.id, user.id);
  let btn = '';
  if (accepted) {
    const nm = ilchonNameFromMeToOther(dbForUI(), me.id, user.id) || '';
    btn = `<a class="ilchon-status ilchon-ok" href="/ilchon?target=${escapeAttr(user.id)}">일촌 · ${escapeHtml(nm)}</a>`;
  } else if (pending) {
    btn = `<div class="ilchon-status ilchon-pending">신청 중</div>`;
  } else {
    btn = `<button class="ilchon-btn" type="button" onclick="openIlchon('${escapeAttr(user.id)}')">일촌 맺기</button>`;
  }
  return `<div class="ilchon-left">${btn}</div>`;
}

let _uiDb;
function dbForUI() { return _uiDb; }
function setUiDb(db) { _uiDb = db; }

function ilchonModalJs(targetId) {
  return `
function openIlchon(id){
  const w=document.getElementById('ilchon-overlay');
  if(w){ w.dataset.target=id; w.style.display='flex'; }
}
function closeIlchon(){ const w=document.getElementById('ilchon-overlay'); if(w) w.style.display='none'; }
async function submitIlchon(id){
  const message=document.getElementById('ilchon-message').value;
  const fromName=document.getElementById('ilchon-from').value.trim();
  const toName=document.getElementById('ilchon-to').value.trim();
  const r=await fetch('/ilchon/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target:id,message,message2:message,fromName,from:fromName,toName,to:toName})});
  if(r.ok){ location.reload(); }
  else { let msg='일촌 신청이 불가능합니다'; try{ const j=await r.json(); msg=j.error||msg;}catch{} alert(msg); }
}
`;
}

function ilchonModalHtml(targetId) {
  return `<div id="ilchon-overlay" class="ilchon-overlay" style="display:none" onclick="if(event.target===this)closeIlchon()">
<div class="ilchon-dialog">
  <div class="ilchon-dialog-title">일촌 맺기 · ${escapeHtml(targetId)}</div>
  <div class="field"><label>메시지 (0~100자)</label><textarea id="ilchon-message" maxlength="100" rows="3" placeholder="메시지를 입력하세요"></textarea></div>
  <div class="field"><label>내가 상대를 부름 이름 (1~10자)</label><input id="ilchon-from" maxlength="10" required></div>
  <div class="field"><label>상대가 나를 부름 이름 (1~10자)</label><input id="ilchon-to" maxlength="10" required></div>
  <div class="ilchon-actions">
    <button class="btn" type="button" onclick="openIlchonDone('${escapeAttr(targetId)}')">신청</button>
    <button class="btn ilchon-cancel" type="button" onclick="closeIlchon()">취소</button>
  </div>
</div></div>`;
}

// 일촌 관리 페이지 (/ilchon)
function renderIlchonManage(user, me, received, ilchons, incomingCount, target) {
  const recvList = received.length
    ? received.map(r => {
        const created = (r.created_at || '').slice(0, 16).replace('T', ' ').replace(/:/g, '');
        return `<div class="ilchon-recv-item">
          <div class="head">${escapeHtml(r.from_nickname || r.from_id)} (@${escapeHtml(r.from_id)}) · ${escapeHtml(r.message) || '메시지 없음'}</div>
          <div class="names">내가 부를 이름: <b>${escapeHtml(r.to_name)}</b> / 상대가 부를 이름: <b>${escapeHtml(r.from_name)}</b></div>
          <div class="actions"><button class="btn btn-sm" type="button" onclick="acceptIlchon(${r.id})">수락</button> <button class="btn btn-sm ilchon-cancel" type="button" onclick="rejectIlchon(${r.id})">거절</button></div>
        </div>`;
      }).join('')
    : '<div class="empty">받은 신청이 없습니다</div>';

  const list = ilchons.length
    ? ilchons.map(i => `<div class="ilchon-list-item">${escapeHtml(i.other_nickname)}(${escapeHtml(i.my_name)}) · 맺은 날 ${escapeHtml((i.created_at || '').slice(0, 10))}</div>`).join('')
    : '<div class="empty">일촌이 없습니다</div>';

  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>짭이월드 · 일촌 관리</title><style>${ILCHON_CSS}</style></head>
<body>
<div class="wrap">
  <div class="top"><a href="/hompy/${escapeAttr(user.id)}">← 내 미니홈피</a><span class="logo">일촌 관리</span></div>
  ${incomingCount > 0 ? `<div class="incoming">받은 신청이 ${incomingCount}개 있습니다</div>` : ''}
  <h2>받은 신청</h2>
  <div class="panel">${recvList}</div>
  <h2>내 일촌</h2>
  <div class="panel">${list}</div>
</div>
<script>${ILCHON_JS}</script></body></html>`;
}

const ILCHON_CSS = `
* { box-sizing:border-box; }
body { margin:0; background:linear-gradient(#bfe0ff,#dff6ff); font-family:'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; color:#333; }
.wrap { max-width:560px; margin:30px auto; padding:0 16px; }
.top { display:flex; align-items:center; gap:12px; margin-bottom:14px; font-size:13px; }
.top a { color:#d1570a; text-decoration:none; }
.logo { font-weight:bold; color:#f0841f; font-size:18px; }
.incoming { background:#fff3d6; border:1px solid #f0c28a; border-radius:8px; padding:8px 12px; margin-bottom:14px; color:#a05a10; font-size:12px; }
h2 { font-size:14px; color:#d1570a; margin:16px 0 8px; border-bottom:1px dashed #f0c28a; padding-bottom:4px; }
.panel { background:#fff; border:1px solid #f0c28a; border-radius:10px; padding:12px; min-height:60px; }
.ilchon-recv-item { border:1px solid #f0e0c6; border-radius:8px; padding:10px; margin-bottom:10px; background:#fff9f2; }
.ilchon-recv-item .head { font-size:12px; color:#333; margin-bottom:4px; }
.ilchon-recv-item .names { font-size:11px; color:#666; margin-bottom:6px; }
.ilchon-recv-item .actions button { margin-left:4px; }
.ilchon-list-item { padding:7px 0; border-bottom:1px dashed #f0c28a; font-size:12px; }
.ilchon-list-item:last-child { border-bottom:none; }
.empty { color:#b0a797; font-size:13px; padding:14px; text-align:center; }
.btn { display:inline-block; background:#f0841f; color:#fff; border:1px solid #d1570a; border-radius:6px; padding:5px 14px; font-size:12px; cursor:pointer; font-weight:bold; }
.btn-sm { padding:2px 10px; font-size:11px; }
.btn:hover { background:#e0760f; }
.ilchon-cancel { background:#eee; color:#666; border-color:#ccc; }
.ilchon-cancel:hover { background:#e2e2e2; }
.field { margin-bottom:10px; }
.field label { display:block; font-weight:bold; margin-bottom:3px; color:#555; font-size:12px; }
.field input, .field textarea { width:100%; padding:6px; border:1px solid #f0c28a; border-radius:6px; font-family:inherit; font-size:12px; }
.ilchon-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.35); display:flex; align-items:center; justify-content:center; z-index:100; }
.ilchon-dialog { background:#fff; border:1px solid #f0c28a; border-radius:14px; padding:22px; width:340px; box-shadow:0 6px 24px rgba(0,0,0,0.2); }
.ilchon-dialog-title { font-weight:bold; color:#d1570a; font-size:15px; margin-bottom:12px; }
/ilchon-actions { display:flex; gap:8px; margin-top:8px; }
.ilchon-actions .btn { flex:1; text-align:center; }
`;

const ILCHON_JS = `
async function acceptIlchon(id){
  const r=await fetch('/ilchon/accept/'+id,{method:'POST'});
  if(r.ok){ location.reload(); } else { alert('신청을 처리할 수 없습니다.'); }
}
async function rejectIlchon(id){
  const r=await fetch('/ilchon/reject/'+id,{method:'POST'});
  if(r.ok){ location.reload(); } else { alert('신청을 처리할 수 없습니다.'); }
}
`;

module.exports = {
  isIlchon,
  hasPendingBetween,
  myPendingOut,
  myReceivedAll,
  myIlchons,
  checkDiaryAccess,
  ilchonLeftBlock,
  ilchonModalJs,
  ilchonModalHtml,
  renderIlchonManage,
  setUiDb,
  escapeHtml,
  escapeAttr,
  ILCHON_CSS,
  ILCHON_JS,
};
