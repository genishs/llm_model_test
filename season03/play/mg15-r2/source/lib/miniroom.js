'use strict';
const CATALOG = {
  room: { w: 540, h: 270 },
  walls: [
    { id: 'wall-1', name: '하늘 벽지' },
    { id: 'wall-2', name: '복숭아 벽지' },
    { id: 'wall-3', name: '민트 체크 벽지' },
    { id: 'wall-4', name: '라벤더 벽돌 벽지' },
  ],
  floors: [
    { id: 'floor-1', name: '나무 마루' },
    { id: 'floor-2', name: '체커보드 바닥' },
    { id: 'floor-3', name: '핑크 타일 바닥' },
    { id: 'floor-4', name: '초록 정원 바닥' },
  ],
  furniture: [
    { kind: 'bed', name: '침대', w: 120, h: 80 },
    { kind: 'sofa', name: '소파', w: 100, h: 55 },
    { kind: 'desk', name: '책상', w: 90, h: 55 },
    { kind: 'chair', name: '의자', w: 40, h: 45 },
    { kind: 'bookshelf', name: '책장', w: 70, h: 90 },
    { kind: 'tv', name: '텔레비전', w: 80, h: 60 },
    { kind: 'computer', name: '컴퓨터', w: 55, h: 45 },
    { kind: 'lamp', name: '스탠드 조명', w: 28, h: 60 },
    { kind: 'plant', name: '화분', w: 36, h: 48 },
    { kind: 'teddy', name: '곰 인형', w: 36, h: 38 },
    { kind: 'rug', name: '러그', w: 110, h: 50 },
    { kind: 'window', name: '창문', w: 80, h: 70 },
  ],
  minimis: [
    { kind: 'minimi-1', name: '검은 단발 미니미', w: 40, h: 64 },
    { kind: 'minimi-2', name: '포니테일 미니미', w: 40, h: 64 },
    { kind: 'minimi-3', name: '금발 쇼트 미니미', w: 44, h: 66 },
    { kind: 'minimi-4', name: '보라 트윈테일 미니미', w: 38, h: 62 },
  ],
};
const byKind = (list, k) => list.find((x) => x.kind === k);
function sizeOf(kind) {
  return byKind(CATALOG.furniture, kind) || byKind(CATALOG.minimis, kind) || null;
}
function isMinimi(kind) { return !!byKind(CATALOG.minimis, kind); }
function defaultRoom() {
  return { wall: 'wall-1', floor: 'floor-1', message: '', version: 0, items: [{ kind: 'minimi-1', x: 250, y: 180, flip: false }] };
}
function seedRooms() {
  return {
    minjun: {
      wall: 'wall-2', floor: 'floor-2', message: '어서 와, 내 방이야!', version: 1,
      items: [
        { kind: 'rug', x: 170, y: 212, flip: false },
        { kind: 'bed', x: 20, y: 155, flip: false },
        { kind: 'bookshelf', x: 440, y: 105, flip: false },
        { kind: 'tv', x: 325, y: 115, flip: false },
        { kind: 'lamp', x: 420, y: 175, flip: false },
        { kind: 'desk', x: 180, y: 175, flip: false },
        { kind: 'computer', x: 200, y: 160, flip: false },
        { kind: 'sofa', x: 325, y: 185, flip: false },
        { kind: 'chair', x: 285, y: 195, flip: false },
        { kind: 'minimi-1', x: 250, y: 185, flip: false },
      ],
    },
    soyeon: {
      wall: 'wall-3', floor: 'floor-3', message: '오늘은 대청소 끝!', version: 1,
      items: [
        { kind: 'rug', x: 160, y: 212, flip: false },
        { kind: 'bookshelf', x: 30, y: 95, flip: false },
        { kind: 'window', x: 130, y: 30, flip: false },
        { kind: 'bed', x: 410, y: 155, flip: true },
        { kind: 'desk', x: 180, y: 175, flip: false },
        { kind: 'chair', x: 262, y: 190, flip: false },
        { kind: 'sofa', x: 340, y: 185, flip: false },
        { kind: 'lamp', x: 380, y: 175, flip: false },
        { kind: 'plant', x: 24, y: 190, flip: false },
        { kind: 'teddy', x: 245, y: 222, flip: false },
        { kind: 'minimi-2', x: 305, y: 190, flip: false },
      ],
    },
  };
}
function getRoom(db, ownerId) {
  const row = db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(ownerId);
  if (!row) return null;
  let items = [];
  try { items = JSON.parse(row.items_json || '[]'); } catch { items = []; }
  return { ownerId, wall: row.wall, floor: row.floor, message: row.message, version: row.version, items };
}
function ensureRoom(db, ownerId, username) {
  let room = getRoom(db, ownerId);
  if (room) return room;
  const seed = seedRooms()[username];
  const r = seed ? JSON.parse(JSON.stringify(seed)) : defaultRoom();
  db.prepare('INSERT OR IGNORE INTO minirooms (owner_id, wall, floor, message, items_json, version) VALUES (?, ?, ?, ?, ?, ?)')
    .run(ownerId, r.wall, r.floor, r.message, JSON.stringify(r.items), r.version);
  return getRoom(db, ownerId);
}
function seedMinirooms(db) {
  const users = db.prepare('SELECT id, username FROM users').all();
  for (const u of users) ensureRoom(db, u.id, u.username);
}
function minimiKindOf(room) {
  if (!room) return 'minimi-1';
  const it = (room.items || []).find((x) => isMinimi(x.kind));
  return it ? it.kind : 'minimi-1';
}
function getVisitors(db, owner, viewer, todayKst) {
  const rows = db.prepare(
    `SELECT v.visitor_id, u.username, u.nickname FROM home_visits v JOIN users u ON u.id = v.visitor_id
     WHERE v.owner_id = ? AND v.visit_date = ? ORDER BY v.seen_order DESC LIMIT 3`
  ).all(owner.id, todayKst);
  return rows.map((r) => {
    const vr = getRoom(db, r.visitor_id);
    return { username: r.username, nickname: r.nickname, kind: minimiKindOf(vr) };
  });
}
function recordHomeVisit(db, owner, viewer, todayKst) {
  if (!viewer || viewer.id === owner.id) return;
  const isFriend = !!db.prepare('SELECT 1 FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(viewer.id, owner.id, owner.id, viewer.id);
  if (!isFriend) return;
  const maxRow = db.prepare('SELECT COALESCE(MAX(seen_order), 0) AS m FROM home_visits').get();
  const order = Number(maxRow.m) + 1;
  const now = new Date().toISOString();
  const ex = db.prepare('SELECT 1 FROM home_visits WHERE owner_id = ? AND visitor_id = ? AND visit_date = ?').get(owner.id, viewer.id, todayKst);
  if (ex) db.prepare('UPDATE home_visits SET seen_order = ?, last_seen_at = ? WHERE owner_id = ? AND visitor_id = ? AND visit_date = ?').run(order, now, owner.id, viewer.id, todayKst);
  else db.prepare('INSERT INTO home_visits (owner_id, visitor_id, visit_date, seen_order, last_seen_at) VALUES (?, ?, ?, ?, ?)').run(owner.id, viewer.id, todayKst, order, now);
}
const S = 'stroke="#6b4f35" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
function svg(kind) {
  const s = sizeOf(kind); if (!s) return '';
  const open = `<svg viewBox="0 0 ${s.w} ${s.h}" width="100%" height="100%" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
  const art = {
    bed: `<rect x="6" y="12" width="14" height="56" rx="4" fill="#9c6644" ${S}/><rect x="20" y="42" width="94" height="22" rx="6" fill="#fff" ${S}/><rect x="24" y="46" width="30" height="13" rx="5" fill="#ffe9a8" ${S}/><path d="M54 44 L112 44 Q114 64 96 64 L58 64 Q54 56 54 44Z" fill="#ff8a5c" ${S}/><circle cx="80" cy="54" r="4" fill="#ffd166"/><rect x="20" y="62" width="94" height="8" fill="#c98a5a" ${S}/><rect x="26" y="70" width="8" height="8" fill="#6b4f35"/><rect x="100" y="70" width="8" height="8" fill="#6b4f35"/>`,
    sofa: `<rect x="8" y="10" width="84" height="30" rx="10" fill="#7fb8e8" ${S}/><rect x="4" y="26" width="16" height="26" rx="7" fill="#5f9ed6" ${S}/><rect x="80" y="26" width="16" height="26" rx="7" fill="#5f9ed6" ${S}/><rect x="18" y="34" width="30" height="16" rx="5" fill="#a8d4f5" ${S}/><rect x="52" y="34" width="30" height="16" rx="5" fill="#a8d4f5" ${S}/><rect x="18" y="48" width="64" height="8" rx="3" fill="#6aa9dd" ${S}/><rect x="12" y="52" width="7" height="6" fill="#6b4f35"/><rect x="81" y="52" width="7" height="6" fill="#6b4f35"/><circle cx="50" cy="28" r="5" fill="#ffcf7a"/>`,
    desk: `<rect x="4" y="14" width="82" height="10" rx="3" fill="#c98a5a" ${S}/><rect x="10" y="24" width="8" height="29" fill="#9c6644" ${S}/><rect x="72" y="24" width="8" height="29" fill="#9c6644" ${S}/><rect x="48" y="24" width="34" height="16" rx="2" fill="#e8c9a0" ${S}/><rect x="48" y="40" width="34" height="13" rx="2" fill="#d9b586" ${S}/><circle cx="65" cy="32" r="2" fill="#6b4f35"/><circle cx="65" cy="46" r="2" fill="#6b4f35"/><path d="M16 8 Q22 2 28 8 L28 14 L16 14Z" fill="#ff8a5c" ${S}/><rect x="34" y="4" width="20" height="10" rx="2" fill="#fff" ${S}/><path d="M38 9 L50 9" stroke="#7fb8e8" stroke-width="2"/>`,
    chair: `<rect x="10" y="4" width="20" height="22" rx="6" fill="#e07f4a" ${S}/><rect x="6" y="24" width="28" height="9" rx="4" fill="#f09a5c" ${S}/><rect x="10" y="33" width="5" height="11" fill="#9c6644" ${S}/><rect x="25" y="33" width="5" height="11" fill="#9c6644" ${S}/><circle cx="20" cy="13" r="3" fill="#ffd166"/>`,
    bookshelf: `<rect x="4" y="3" width="62" height="84" rx="3" fill="#9c6644" ${S}/><rect x="9" y="8" width="52" height="20" fill="#e8c9a0" ${S}/><rect x="9" y="34" width="52" height="20" fill="#e8c9a0" ${S}/><rect x="9" y="60" width="52" height="20" fill="#e8c9a0" ${S}/><g ${S}><rect x="13" y="12" width="7" height="15" fill="#e74c3c"/><rect x="21" y="11" width="7" height="16" fill="#3498db"/><rect x="29" y="13" width="6" height="14" fill="#2ecc71"/><rect x="13" y="38" width="7" height="15" fill="#f39c12"/><rect x="21" y="37" width="6" height="16" fill="#9b59b6"/><rect x="28" y="39" width="7" height="14" fill="#1abc9c"/><rect x="13" y="64" width="6" height="15" fill="#e67e22"/><rect x="20" y="63" width="7" height="16" fill="#34495e"/><rect x="28" y="65" width="6" height="14" fill="#e74c3c"/></g><circle cx="48" cy="19" r="6" fill="#ffe9a8" ${S}/><circle cx="48" cy="47" r="6" fill="#ffd166" ${S}/><path d="M44 70 L52 70 L48 78Z" fill="#7fb8e8" ${S}/>`,
    tv: `<rect x="6" y="6" width="68" height="42" rx="5" fill="#37474f" ${S}/><rect x="12" y="12" width="56" height="30" rx="2" fill="#bfe9ff" ${S}/><circle cx="28" cy="22" r="7" fill="#ffd166"/><path d="M14 36 L36 24 L46 32 L62 20" stroke="#ff8a5c" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="32" y="48" width="16" height="8" fill="#78909c" ${S}/><rect x="20" y="56" width="40" height="4" rx="2" fill="#546e7a" ${S}/><path d="M20 6 L10 -4 M60 6 L72 -4" stroke="#6b4f35" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="-4" r="3" fill="#e74c3c"/>`,
    computer: `<rect x="6" y="4" width="43" height="30" rx="3" fill="#37474f" ${S}/><rect x="11" y="9" width="33" height="20" rx="1" fill="#dff6ff" ${S}/><path d="M13 26 L24 16 L30 22 L42 13" stroke="#2ecc71" stroke-width="2.5" fill="none" stroke-linecap="round"/><rect x="22" y="34" width="11" height="6" fill="#78909c" ${S}/><rect x="10" y="40" width="35" height="5" rx="2" fill="#90a4ae" ${S}/><g fill="#fff" ${S}><rect x="13" y="41.5" width="3" height="2"/><rect x="18" y="41.5" width="3" height="2"/><rect x="23" y="41.5" width="3" height="2"/><rect x="28" y="41.5" width="3" height="2"/></g>`,
    lamp: `<circle cx="14" cy="52" r="4" fill="#78909c" ${S}/><rect x="12" y="16" width="4" height="36" fill="#78909c" ${S}/><path d="M2 18 L14 4 L26 18 L26 22 L2 22Z" fill="#ffd166" ${S}/><path d="M6 22 L22 22 L20 28 L8 28Z" fill="#ffcf7a" ${S}/><circle cx="14" cy="12" r="3" fill="#fff3b0"/>`,
    plant: `<path d="M8 30 L32 30 L28 46 L12 46Z" fill="#e67e22" ${S}/><rect x="7" y="27" width="26" height="5" rx="2" fill="#d35400" ${S}/><path d="M20 28 Q20 14 12 8 Q20 6 20 14 Q20 6 28 4 Q30 14 22 20 Q26 10 20 28Z" fill="#2ecc71" ${S}/><circle cx="13" cy="12" r="5" fill="#27ae60" ${S}/><circle cx="27" cy="9" r="5" fill="#27ae60" ${S}/>`,
    teddy: `<circle cx="11" cy="9" r="6" fill="#c98a5a" ${S}/><circle cx="25" cy="9" r="6" fill="#c98a5a" ${S}/><circle cx="11" cy="9" r="2.5" fill="#ffe9c9"/><circle cx="25" cy="9" r="2.5" fill="#ffe9c9"/><circle cx="18" cy="17" r="11" fill="#d9a86c" ${S}/><ellipse cx="18" cy="20" rx="6" ry="4.5" fill="#ffe9c9" ${S}/><circle cx="14" cy="14" r="1.6" fill="#333"/><circle cx="22" cy="14" r="1.6" fill="#333"/><ellipse cx="18" cy="18" rx="2" ry="1.4" fill="#6b4f35"/><path d="M15 27 Q18 30 21 27" stroke="#6b4f35" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect x="9" y="27" width="18" height="11" rx="5" fill="#d9a86c" ${S}/><ellipse cx="18" cy="32" rx="5" ry="4" fill="#ffe9c9"/>`,
    rug: `<ellipse cx="55" cy="25" rx="52" ry="22" fill="#ff9fb3" ${S}/><ellipse cx="55" cy="25" rx="40" ry="16" fill="#fff0f3" ${S}/><ellipse cx="55" cy="25" rx="24" ry="9" fill="#ffccd5" ${S}/><path d="M30 25 Q40 18 55 25 Q70 32 80 25" stroke="#ff8fa3" stroke-width="2" fill="none"/>`,
    window: `<rect x="4" y="4" width="72" height="62" rx="3" fill="#8ec9f0" ${S}/><rect x="10" y="10" width="60" height="50" rx="2" fill="#dff6ff" ${S}/><circle cx="24" cy="24" r="9" fill="#ffd166" ${S}/><path d="M12 52 Q30 38 44 50 T68 44" stroke="#7fb8e8" stroke-width="3" fill="none"/><rect x="38" y="10" width="4" height="50" fill="#fff" ${S}/><rect x="10" y="33" width="60" height="4" fill="#fff" ${S}/><path d="M4 4 Q14 22 6 66 L18 66 Q22 30 18 4Z" fill="#ffb3c7" ${S}/><path d="M76 4 Q66 22 74 66 L62 66 Q58 30 62 4Z" fill="#ffb3c7" ${S}/>`,
  };
  const minimiArt = (skin, hair, body, hairPath, extra = '') => {
    return `<ellipse cx="20" cy="56" rx="14" ry="5" fill="rgba(0,0,0,.08)"/>${hairPath}
      <circle cx="20" cy="16" r="11" fill="${skin}" ${S}/>
      <circle cx="16" cy="16" r="1.5" fill="#333"/><circle cx="24" cy="16" r="1.5" fill="#333"/>
      <path d="M16.5 20 Q20 22.5 23.5 20" stroke="#c47a5a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <circle cx="13" cy="19" r="1.8" fill="#ffb3c7"/><circle cx="27" cy="19" r="1.8" fill="#ffb3c7"/>
      <rect x="11" y="28" width="18" height="18" rx="6" fill="${body}" ${S}/>
      <rect x="12" y="46" width="7" height="12" fill="${skin}" ${S}/><rect x="21" y="46" width="7" height="12" fill="${skin}" ${S}/>
      <ellipse cx="15" cy="59" rx="4" ry="2.2" fill="#37474f"/><ellipse cx="25" cy="59" rx="4" ry="2.2" fill="#37474f"/>${extra}`;
  };
  const minimi = {
    'minimi-1': minimiArt('#ffe0bd', '#222', '#e74c3c', `<path d="M9 16 Q8 2 20 2 Q32 2 31 16 Q30 8 26 8 Q27 13 22 11 Q20 8 16 11 Q11 13 12 8 Q10 8 9 16Z" fill="#222" ${S}/>`, `<path d="M15 30 L25 30" stroke="#fff" stroke-width="2"/>`),
    'minimi-2': minimiArt('#ffd9b3', '#7a4a21', '#ff8fb3', `<path d="M9 15 Q9 2 20 2 Q31 2 31 15 Q29 7 24 7 Q22 4 19 7 Q13 6 9 15Z" fill="#7a4a21" ${S}/><path d="M29 6 Q38 2 37 12 Q33 10 31 14Z" fill="#7a4a21" ${S}/>`),
    'minimi-3': minimiArt('#ffdfc4', '#f2c14e', '#3498db', `<path d="M9 14 Q8 1 22 1 Q36 1 35 14 Q32 7 27 7 Q24 3 20 7 Q12 7 9 14Z" fill="#f2c14e" ${S}/>`, `<circle cx="20" cy="31" r="3" fill="#fff" ${S}/>`),
    'minimi-4': minimiArt('#ffe0bd', '#9b59b6', '#2ecc71', `<path d="M9 15 Q8 2 19 2 Q30 2 29 15 Q27 7 23 7 Q21 4 17 7 Q11 6 9 15Z" fill="#9b59b6" ${S}/><path d="M10 5 Q2 0 3 10 Q7 9 9 13Z" fill="#9b59b6" ${S}/><path d="M28 5 Q36 0 35 10 Q31 9 29 13Z" fill="#9b59b6" ${S}/>`),
  };
  return open + (minimi[kind] || art[kind] || '') + '</svg>';
}
module.exports = { CATALOG, sizeOf, isMinimi, defaultRoom, seedRooms, getRoom, ensureRoom, seedMinirooms, minimiKindOf, getVisitors, recordHomeVisit, svg };
