'use strict';
const { parseCookies, readRawBody, redirect, sendText, todayKst } = require('./util');
const { getSessionUser } = require('./auth');

const ROOM_W = 540, ROOM_H = 270;
const CATALOG = {
  room: { w: 540, h: 270 },
  walls: [
    { id: 'wall-1', name: '파스텔 하늘' },
    { id: 'wall-2', name: '딸기 핑크' },
    { id: 'wall-3', name: '민트 숲' },
    { id: 'wall-4', name: '노란 오후' },
  ],
  floors: [
    { id: 'floor-1', name: '연한 나무' },
    { id: 'floor-2', name: '체크 나무' },
    { id: 'floor-3', name: '파랑 타일' },
    { id: 'floor-4', name: '보라 카페트' },
  ],
  furniture: [
    { kind: 'bed', name: '침대', w: 120, h: 70 },
    { kind: 'sofa', name: '소파', w: 110, h: 55 },
    { kind: 'desk', name: '책상', w: 90, h: 50 },
    { kind: 'chair', name: '의자', w: 40, h: 38 },
    { kind: 'bookshelf', name: '책장', w: 70, h: 95 },
    { kind: 'tv', name: '텔레비전', w: 85, h: 60 },
    { kind: 'computer', name: '컴퓨터', w: 55, h: 60 },
    { kind: 'lamp', name: '스탠드 조명', w: 35, h: 70 },
    { kind: 'plant', name: '화분', w: 40, h: 55 },
    { kind: 'teddy', name: '곰 인형', w: 45, h: 45 },
    { kind: 'rug', name: '러그', w: 130, h: 70 },
    { kind: 'window', name: '창문', w: 90, h: 75 },
  ],
  minimis: [
    { kind: 'minimi-1', name: '단발 갈색', w: 40, h: 64 },
    { kind: 'minimi-2', name: '검은 단발', w: 40, h: 64 },
    { kind: 'minimi-3', name: '금발 포니테일', w: 44, h: 66 },
    { kind: 'minimi-4', name: '보라 머리묶음', w: 38, h: 62 },
  ],
};
const FURN = Object.fromEntries(CATALOG.furniture.map((f) => [f.kind, f]));
const MINIMI = Object.fromEntries(CATALOG.minimis.map((m) => [m.kind, m]));
const isMinimiKind = (k) => !!MINIMI[k];
const dimOf = (k) => FURN[k] || MINIMI[k] || null;
const wallIds = new Set(CATALOG.walls.map((w) => w.id));
const floorIds = new Set(CATALOG.floors.map((f) => f.id));

function esc(s) {
  return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
function currentUser(db, req) { return getSessionUser(db, parseCookies(req).session || null); }
function isIlchon(db, a, b) {
  if (!a || !b || a === b) return false;
  return !!db.prepare('SELECT 1 FROM ilchon WHERE (user_a=? AND user_b=?) OR (user_a=? AND user_b=?)').get(a, b, b, a);
}
function defaultRoom(owner) {
  const m = MINIMI['minimi-1'];
  return { owner: owner.username, version: 0, wall: 'wall-1', floor: 'floor-1', message: '', items: [{ kind: 'minimi-1', x: Math.floor((ROOM_W - m.w) / 2), y: ROOM_H - m.h - 12, flip: false }] };
}
function getRoomRow(db, ownerId) {
  return db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(ownerId) || null;
}
function rowToRoom(db, owner, row) {
  if (!row) return defaultRoom(owner);
  let items = [];
  try { items = JSON.parse(row.items_json || '[]'); } catch { items = []; }
  return { owner: owner.username, version: row.version, wall: row.wall, floor: row.floor, message: row.message || '', items };
}
function getRoom(db, owner) {
  const row = getRoomRow(db, owner.id);
  if (row) return rowToRoom(db, owner, row);
  // Materialize the default room so later PUTs with version 0 work uniformly.
  const d = defaultRoom(owner);
  try {
    db.prepare('INSERT OR IGNORE INTO minirooms (owner_id, version, wall, floor, message, items_json) VALUES (?, 0, ?, ?, ?, ?)')
      .run(owner.id, d.wall, d.floor, d.message, JSON.stringify(d.items));
    return rowToRoom(db, owner, getRoomRow(db, owner.id));
  } catch { return d; }
}
function userMinimiKind(db, userId) {
  const row = getRoomRow(db, userId);
  if (row) {
    try {
      for (const it of JSON.parse(row.items_json || '[]')) if (isMinimiKind(it.kind)) return it.kind;
    } catch {}
  }
  return 'minimi-1';
}
function visitorsFor(db, owner) {
  const rows = db.prepare(`SELECT v.visitor_id, u.username, u.nickname FROM miniroom_visits v JOIN users u ON u.id = v.visitor_id
    WHERE v.owner_id = ? AND v.visit_date = ? ORDER BY v.last_seen_at DESC, v.visitor_id DESC LIMIT 3`).all(owner.id, todayKst());
  return rows.map((r) => ({ username: r.username, nickname: r.nickname, kind: userMinimiKind(db, r.visitor_id) }));
}
function recordHomeVisit(db, owner, viewer) {
  if (!viewer || viewer.id === owner.id) return;
  if (!isIlchon(db, viewer.id, owner.id)) return;
  const today = todayKst();
  db.prepare('INSERT INTO miniroom_visits (owner_id, visitor_id, visit_date, last_seen_at) VALUES (?, ?, ?, ?) ON CONFLICT(owner_id, visitor_id, visit_date) DO UPDATE SET last_seen_at = excluded.last_seen_at')
    .run(owner.id, viewer.id, today, new Date().toISOString());
}
function seedMinirroms(db) {
  const get = (u) => db.prepare('SELECT id FROM users WHERE username = ?').get(u);
  const put = (user, room) => {
    if (!user) return;
    if (getRoomRow(db, user.id)) return;
    db.prepare('INSERT INTO minirooms (owner_id, version, wall, floor, message, items_json) VALUES (?, 1, ?, ?, ?, ?)')
      .run(user.id, room.wall, room.floor, room.message, JSON.stringify(room.items));
  };
  put(get('minjun'), {
    wall: 'wall-1', floor: 'floor-1', message: '어서 와, 내 방이야!',
    items: [
      { kind: 'rug', x: 16, y: 196, flip: false },
      { kind: 'bed', x: 24, y: 124, flip: false },
      { kind: 'desk', x: 196, y: 158, flip: false },
      { kind: 'computer', x: 210, y: 150, flip: false },
      { kind: 'chair', x: 262, y: 180, flip: false },
      { kind: 'bookshelf', x: 424, y: 18, flip: false },
      { kind: 'tv', x: 322, y: 148, flip: false },
      { kind: 'lamp', x: 152, y: 152, flip: false },
      { kind: 'minimi-1', x: 288, y: 172, flip: false },
      { kind: 'plant', x: 486, y: 168, flip: false },
      { kind: 'teddy', x: 352, y: 208, flip: true },
    ],
  });
  put(get('soyeon'), {
    wall: 'wall-2', floor: 'floor-2', message: '오늘은 대청소 끝!',
    items: [
      { kind: 'rug', x: 160, y: 192, flip: false },
      { kind: 'sofa', x: 28, y: 168, flip: false },
      { kind: 'desk', x: 176, y: 162, flip: false },
      { kind: 'chair', x: 236, y: 184, flip: true },
      { kind: 'bookshelf', x: 20, y: 24, flip: false },
      { kind: 'tv', x: 330, y: 144, flip: false },
      { kind: 'lamp', x: 146, y: 154, flip: false },
      { kind: 'minimi-2', x: 292, y: 174, flip: false },
      { kind: 'plant', x: 488, y: 168, flip: false },
      { kind: 'window', x: 210, y: 24, flip: false },
      { kind: 'teddy', x: 416, y: 204, flip: false },
    ],
  });
}

/* ---------- SVG art ---------- */
function furnitureSvg(kind) {
  const s = (inner, w, h) => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;
  switch (kind) {
    case 'bed': return s(`<rect x="4" y="14" width="112" height="52" rx="6" fill="#c98a5a" stroke="#8a5a34" stroke-width="2"/>
      <rect x="4" y="8" width="14" height="58" rx="6" fill="#a96f42" stroke="#8a5a34" stroke-width="2"/>
      <rect x="14" y="20" width="108" height="42" rx="5" fill="#fff" stroke="#d9c9b8" stroke-width="1.5"/>
      <rect x="20" y="26" width="34" height="22" rx="5" fill="#bfe0f7" stroke="#8fb8d8"/>
      <path d="M58 20 Q86 14 108 22 L108 62 Q86 56 58 62 Z" fill="#ff9f6e" stroke="#e07a4a" stroke-width="1.5"/>
      <path d="M58 34 L108 34 M58 46 L108 46" stroke="#ffcf7a" stroke-width="4"/>
      <rect x="16" y="62" width="8" height="8" fill="#8a5a34"/><rect x="96" y="62" width="8" height="8" fill="#8a5a34"/>`, 120, 70);
    case 'sofa': return s(`<rect x="8" y="16" width="94" height="34" rx="10" fill="#e8737e" stroke="#c14e5c" stroke-width="2"/>
      <rect x="2" y="30" width="16" height="30" rx="7" fill="#d95f6c" stroke="#c14e5c" stroke-width="2"/>
      <rect x="92" y="30" width="16" height="30" rx="7" fill="#d95f6c" stroke="#c14e5c" stroke-width="2"/>
      <rect x="12" y="22" width="42" height="22" rx="7" fill="#f08a94"/><rect x="56" y="22" width="42" height="22" rx="7" fill="#f08a94"/>
      <rect x="12" y="42" width="86" height="16" rx="7" fill="#f49aa4" stroke="#c14e5c" stroke-width="1.5"/>
      <rect x="12" y="58" width="86" height="6" rx="3" fill="#c14e5c"/>
      <rect x="18" y="62" width="7" height="6" fill="#8a5a34"/><rect x="85" y="62" width="7" height="6" fill="#8a5a34"/>
      <circle cx="84" cy="30" r="4" fill="#ffd166" stroke="#e0a800"/>`, 110, 55);
    case 'desk': return s(`<rect x="4" y="10" width="82" height="9" rx="2" fill="#c98a5a" stroke="#8a5a34" stroke-width="2"/>
      <rect x="8" y="19" width="7" height="31" fill="#a96f42"/><rect x="75" y="19" width="7" height="31" fill="#a96f42"/>
      <rect x="44" y="19" width="34" height="20" rx="2" fill="#e0b184" stroke="#8a5a34" stroke-width="1.5"/>
      <circle cx="72" cy="29" r="2.5" fill="#8a5a34"/>
      <rect x="14" y="6" width="26" height="4" rx="2" fill="#fff" stroke="#bbb" transform="rotate(-4 27 8)"/>
      <path d="M56 19 L56 4 M56 4 L66 4" stroke="#5a8ac0" stroke-width="2.5"/>`, 90, 50);
    case 'chair': return s(`<rect x="9" y="4" width="22" height="20" rx="5" fill="#7ec3ee" stroke="#4a90c4" stroke-width="2"/>
      <rect x="7" y="24" width="26" height="9" rx="4" fill="#5aa9dc" stroke="#4a90c4" stroke-width="2"/>
      <path d="M10 33 L8 48 M30 33 L32 48" stroke="#8a5a34" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="5" y="46" width="8" height="4" rx="2" fill="#8a5a34"/><rect x="27" y="46" width="8" height="4" rx="2" fill="#8a5a34"/>`, 40, 38);
    case 'bookshelf': return s(`<rect x="4" y="3" width="62" height="89" rx="3" fill="#a96f42" stroke="#7a4d28" stroke-width="2"/>
      ${[18, 42, 66].map((y) => `<rect x="8" y="${y}" width="54" height="4" fill="#7a4d28"/>`).join('')}
      ${[[12, '#e8737e'], [20, '#4a90c4'], [28, '#ffd166'], [36, '#7ac74f'], [46, '#c3aed6'], [56, '#ff9f6e']].map(([x, c]) => `<rect x="${x}" y="6" width="6" height="12" fill="${c}"/>`).join('')}
      ${[[12, '#4a90c4'], [20, '#7ac74f'], [30, '#ffd166'], [40, '#e8737e'], [50, '#ff9f6e'], [58, '#8ec9f0']].map(([x, c]) => `<rect x="${x}" y="30" width="6" height="12" fill="${c}"/>`).join('')}
      ${[[14, '#ffd166'], [24, '#e8737e'], [34, '#7ac74f'], [46, '#4a90c4'], [56, '#c3aed6']].map(([x, c]) => `<rect x="${x}" y="54" width="6" height="12" fill="${c}"/>`).join('')}
      <rect x="12" y="74" width="16" height="10" fill="#fff" stroke="#bbb"/><rect x="36" y="76" width="12" height="8" fill="#ffcf7a" stroke="#d9a441"/>`, 70, 95);
    case 'tv': return s(`<rect x="6" y="4" width="73" height="46" rx="5" fill="#3a3f4a" stroke="#22242a" stroke-width="2"/>
      <rect x="11" y="9" width="63" height="36" rx="3" fill="#9fd8ef"/>
      <circle cx="38" cy="26" r="13" fill="#ffe9a8" opacity=".8"/><path d="M11 40 Q30 30 48 38 T74 34 L74 45 L11 45 Z" fill="#6db6dd"/>
      <rect x="36" y="50" width="13" height="8" fill="#3a3f4a"/><rect x="28" y="58" width="29" height="4" rx="2" fill="#22242a"/>
      <path d="M30 4 L18 -2 M55 4 L68 -2" stroke="#888" stroke-width="2"/>`, 85, 60);
    case 'computer': return s(`<rect x="4" y="3" width="42" height="32" rx="3" fill="#4a90c4" stroke="#2f6b96" stroke-width="2"/>
      <rect x="8" y="7" width="34" height="24" rx="2" fill="#cdeefb"/>
      <path d="M8 24 Q16 15 25 21 T42 17 L42 31 L8 31 Z" fill="#6db6dd"/><circle cx="25" cy="17" r="5" fill="#ffe9a8"/>
      <rect x="20" y="35" width="10" height="7" fill="#888"/><rect x="12" y="42" width="31" height="7" rx="3" fill="#ddd" stroke="#aaa"/>
      <rect x="48" y="10" width="7" height="39" rx="2" fill="#9aa5b1" stroke="#6b7684"/>
      <circle cx="51.5" cy="16" r="1.6" fill="#7ac74f"/><rect x="48" y="24" width="7" height="8" fill="#cfe2f0"/>`, 55, 60);
    case 'lamp': return s(`<path d="M11 6 L24 6 L28 26 L7 26 Z" fill="#ffd166" stroke="#d9a441" stroke-width="2"/>
      <rect x="14" y="26" width="7" height="36" fill="#8a5a34"/><ellipse cx="17.5" cy="63" rx="12" ry="6" fill="#a96f42" stroke="#7a4d28" stroke-width="1.5"/>
      <ellipse cx="17.5" cy="26" rx="11" ry="3" fill="#fff3c4" opacity=".9"/>
      <path d="M-2 30 Q17 18 36 30" stroke="#ffe9a8" stroke-width="3" fill="none" opacity=".6" stroke-dasharray="1 4" stroke-linecap="round"/>`, 35, 70);
    case 'plant': return s(`<path d="M20 22 Q8 16 9 5 Q19 8 20 18 Q21 7 31 4 Q32 15 21 22 Q30 18 33 9 Q38 16 22 23 Z" fill="#4e9e4e" stroke="#357a35" stroke-width="1.5"/>
      <path d="M20 22 L20 34" stroke="#357a35" stroke-width="2"/>
      <path d="M9 34 L31 34 L28 52 L12 52 Z" fill="#e8737e" stroke="#c14e5c" stroke-width="2"/>
      <rect x="7" y="31" width="26" height="5" rx="2" fill="#f08a94" stroke="#c14e5c"/>`, 40, 55);
    case 'teddy': return s(`<circle cx="10" cy="10" r="6" fill="#d9a86c" stroke="#a87f4e" stroke-width="1.5"/><circle cx="35" cy="10" r="6" fill="#d9a86c" stroke="#a87f4e" stroke-width="1.5"/>
      <circle cx="10" cy="10" r="2.5" fill="#b98d56"/><circle cx="35" cy="10" r="2.5" fill="#b98d56"/>
      <circle cx="22.5" cy="19" r="13" fill="#e0b184" stroke="#a87f4e" stroke-width="1.5"/>
      <circle cx="17.5" cy="17" r="2" fill="#333"/><circle cx="27.5" cy="17" r="2" fill="#333"/>
      <ellipse cx="22.5" cy="24" rx="6" ry="4.5" fill="#f7e2c0"/><ellipse cx="22.5" cy="22" rx="2.2" ry="1.6" fill="#333"/>
      <ellipse cx="12" cy="36" rx="9" ry="10" fill="#d9a86c" stroke="#a87f4e" stroke-width="1.5"/><ellipse cx="33" cy="36" rx="9" ry="10" fill="#d9a86c" stroke="#a87f4e" stroke-width="1.5"/>
      <ellipse cx="22.5" cy="37" rx="11" ry="12" fill="#e0b184" stroke="#a87f4e" stroke-width="1.5"/>
      <ellipse cx="22.5" cy="41" rx="6" ry="6" fill="#f7e2c0"/>`, 45, 45);
    case 'rug': return s(`<rect x="3" y="3" width="124" height="64" rx="10" fill="#f2b8c6" stroke="#d98aa5" stroke-width="2"/>
      <rect x="11" y="11" width="108" height="48" rx="7" fill="none" stroke="#e8737e" stroke-width="2" stroke-dasharray="6 4"/>
      <circle cx="65" cy="35" r="13" fill="#fff" opacity=".55"/><circle cx="65" cy="35" r="7" fill="#ffd166"/>
      <circle cx="32" cy="22" r="3" fill="#fff"/><circle cx="98" cy="22" r="3" fill="#fff"/><circle cx="32" cy="48" r="3" fill="#fff"/><circle cx="98" cy="48" r="3" fill="#fff"/>`, 130, 70);
    case 'window': return s(`<rect x="4" y="4" width="82" height="67" rx="4" fill="#f5f9ff" stroke="#8fb8d8" stroke-width="2"/>
      <rect x="9" y="9" width="34" height="57" fill="#bfe6fa"/><rect x="47" y="9" width="34" height="57" fill="#bfe6fa"/>
      <circle cx="26" cy="26" r="8" fill="#ffd166"/><path d="M9 60 Q20 48 34 55 T43 52 L43 66 L9 66 Z" fill="#7ac74f"/>
      <path d="M47 60 Q58 50 72 56 T81 52 L81 66 L47 66 Z" fill="#6db6dd"/>
      <path d="M43 4 L43 71 M4 36 L86 36" stroke="#8fb8d8" stroke-width="2"/>
      <path d="M4 4 Q10 28 6 48 Q2 20 4 4 M86 4 Q80 28 84 48 Q88 20 86 4" fill="#ff9fbf" stroke="#e07a9c"/>
      <rect x="2" y="68" width="86" height="5" rx="2" fill="#c98a5a"/>`, 90, 75);
    default: return '';
  }
}
function minimiSvg(kind) {
  const d = MINIMI[kind] || MINIMI['minimi-1'];
  const skin = '#ffe0bd';
  const common = (hairBack, hairFront, shirt, extra = '') => `<svg viewBox="0 0 ${d.w} ${d.h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    ${hairBack}
    <path d="M${d.w / 2 - 9} ${d.h - 6} L${d.w / 2 - 10} ${d.h - 26} Q${d.w / 2} ${d.h - 34} ${d.w / 2 + 10} ${d.h - 26} L${d.w / 2 + 9} ${d.h - 6} Z" fill="${shirt}" stroke="#555" stroke-width="1"/>
    <path d="M${d.w / 2 - 9} ${d.h - 26} Q${d.w / 2} ${d.h - 20} ${d.w / 2 + 9} ${d.h - 26}" fill="none" stroke="#555" stroke-width="1"/>
    <circle cx="${d.w / 2}" cy="${d.h - 28}" r="8" fill="${skin}" stroke="#d9a077" stroke-width="1"/>
    <circle cx="${d.w / 2 - 4}" cy="${d.h - 30}" r="1.4" fill="#333"/><circle cx="${d.w / 2 + 4}" cy="${d.h - 30}" r="1.4" fill="#333"/>
    <path d="M${d.w / 2 - 3} ${d.h - 25} Q${d.w / 2} ${d.h - 23} ${d.w / 2 + 3} ${d.h - 25}" stroke="#c47a5a" stroke-width="1.2" fill="none" stroke-linecap="round"/>
    <circle cx="${d.w / 2 - 7}" cy="${d.h - 26}" r="1.8" fill="#ffb3c7" opacity=".8"/><circle cx="${d.w / 2 + 7}" cy="${d.h - 26}" r="1.8" fill="#ffb3c7" opacity=".8"/>
    ${hairFront}${extra}
    <path d="M${d.w / 2 - 11} ${d.h - 26} L${d.w / 2 - 14} ${d.h - 8} M${d.w / 2 + 11} ${d.h - 26} L${d.w / 2 + 14} ${d.h - 8}" stroke="${skin}" stroke-width="3.5" stroke-linecap="round"/></svg>`;
  const cx = d.w / 2;
  if (kind === 'minimi-2') return common(
    `<path d="M${cx - 13} ${d.h - 24} Q${cx - 14} ${d.h - 44} ${cx} ${d.h - 46} Q${cx + 14} ${d.h - 44} ${cx + 13} ${d.h - 24} L${cx + 11} ${d.h - 20} L${cx - 11} ${d.h - 20} Z" fill="#222"/>`,
    `<path d="M${cx - 13} ${d.h - 38} Q${cx} ${d.h - 48} ${cx + 13} ${d.h - 38} Q${cx + 6} ${d.h - 34} ${cx} ${d.h - 37} Q${cx - 6} ${d.h - 34} ${cx - 13} ${d.h - 38} Z" fill="#222"/>`,
    '#ffb3c7', `<circle cx="${cx}" cy="${d.h - 46}" r="2.5" fill="#ff6b8a"/>`);
  if (kind === 'minimi-3') return common(
    `<path d="M${cx - 13} ${d.h - 20} Q${cx - 15} ${d.h - 42} ${cx - 2} ${d.h - 45} L${cx - 1} ${d.h - 56} Q${cx + 3} ${d.h - 58} ${cx + 4} ${d.h - 56} L${cx + 5} ${d.h - 44} Q${cx + 13} ${d.h - 38} ${cx + 12} ${d.h - 18} L${cx + 9} ${d.h - 20} Z" fill="#e8b84b"/>`,
    `<path d="M${cx - 12} ${d.h - 38} Q${cx} ${d.h - 47} ${cx + 12} ${d.h - 38} Q${cx} ${d.h - 34} ${cx - 12} ${d.h - 38} Z" fill="#e8b84b"/>`,
    '#ffd166');
  if (kind === 'minimi-4') return common(
    `<circle cx="${cx}" cy="${d.h - 48}" r="6" fill="#9b7ed9"/><path d="M${cx - 12} ${d.h - 22} Q${cx - 13} ${d.h - 42} ${cx} ${d.h - 44} Q${cx + 13} ${d.h - 42} ${cx + 12} ${d.h - 22} L${cx + 9} ${d.h - 19} L${cx - 9} ${d.h - 19} Z" fill="#9b7ed9"/>`,
    `<path d="M${cx - 12} ${d.h - 38} Q${cx} ${d.h - 47} ${cx + 12} ${d.h - 38} Q${cx} ${d.h - 33} ${cx - 12} ${d.h - 38} Z" fill="#9b7ed9"/><circle cx="${cx}" cy="${d.h - 50}" r="2.5" fill="#ff9f2e"/>`,
    '#b79ce8');
  return common(
    `<path d="M${cx - 12} ${d.h - 22} Q${cx - 13} ${d.h - 42} ${cx} ${d.h - 45} Q${cx + 13} ${d.h - 42} ${cx + 12} ${d.h - 22} L${cx + 9} ${d.h - 20} L${cx - 9} ${d.h - 20} Z" fill="#6b4a2f"/>`,
    `<path d="M${cx - 12} ${d.h - 38} Q${cx} ${d.h - 48} ${cx + 12} ${d.h - 38} Q${cx} ${d.h - 34} ${cx - 12} ${d.h - 38} Z" fill="#6b4a2f"/>`,
    '#5aa9dc', `<rect x="${cx - 8}" y="${d.h - 34}" width="16" height="6" rx="3" fill="none" stroke="#333" stroke-width="1.2"/>`);
}
function itemSvg(it) { return isMinimiKind(it.kind) ? minimiSvg(it.kind) : furnitureSvg(it.kind); }

/* ---------- Room HTML ---------- */
function roomHtml(ownerUsername, room, visitors, opts = {}) {
  const items = (room.items || []).map((it, idx) => {
    const d = dimOf(it.kind) || { w: 40, h: 40 };
    const style = `left:${(it.x / ROOM_W * 100).toFixed(4)}%;top:${(it.y / ROOM_H * 100).toFixed(4)}%;width:${(d.w / ROOM_W * 100).toFixed(4)}%;height:${(d.h / ROOM_H * 100).toFixed(4)}%`;
    const sel = opts.selected === idx ? ' data-selected="1"' : '';
    const flip = it.flip ? ' data-flip="1" class="room-item flipped"' : ' class="room-item"';
    return `<div${flip} data-item="${idx}" data-kind="${esc(it.kind)}"${it.flip ? '' : ''}${sel} style="${style}"${opts.editable ? ' tabindex="0" role="button" aria-label="' + esc((FURN[it.kind] || MINIMI[it.kind] || {}).name || it.kind) + '"' : ''}>${itemSvg(it)}</div>`;
  }).join('');
  let bubble = '';
  if (room.message) {
    const mi = (room.items || []).findIndex((it) => isMinimiKind(it.kind));
    const it = mi >= 0 ? room.items[mi] : null;
    const d = it ? dimOf(it.kind) : null;
    let leftPct = 50, topPct = 20;
    if (it && d) {
      const centerPct = ((it.x + d.w / 2) / ROOM_W) * 100;
      leftPct = Math.min(78, Math.max(2, centerPct - 12));
      topPct = Math.max(1, (it.y / ROOM_H) * 100 - 18);
    }
    bubble = `<div class="room-bubble" data-message style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%">${esc(room.message)}</div>`;
  }
  let visitorHtml = '';
  if (visitors && visitors.length) {
    visitorHtml = visitors.map((v, i) => {
      const d = MINIMI[v.kind] || MINIMI['minimi-1'];
      const x = 352 + i * 62;
      const y = ROOM_H - d.h - 6;
      return `<div class="room-item visitor" data-visitor="${esc(v.username)}" style="left:${(x / ROOM_W * 100).toFixed(4)}%;top:${(y / ROOM_H * 100).toFixed(4)}%;width:${(d.w / ROOM_W * 100).toFixed(4)}%;height:${(d.h / ROOM_H * 100).toFixed(4)}%">${minimiSvg(v.kind)}<span class="visitor-name">${esc(v.nickname)}</span></div>`;
    }).join('');
  }
  return `<div class="room wall-${esc(room.wall)}" data-room="${esc(ownerUsername)}">
    <div class="room-floor floor-${esc(room.floor)}"></div>${items}${visitorHtml}${bubble}
  </div>`;
}
function previewSvg(kind) {
  if (isMinimiKind(kind)) return minimiSvg(kind);
  return furnitureSvg(kind);
}
function editorPage(owner, viewer, room, visitors) {
  const { layout } = require('./views');
  const wallBtns = CATALOG.walls.map((w) => `<button type="button" class="pick${room.wall === w.id ? ' current' : ''}" data-wall="${w.id}"><span class="pick-swatch wall-${w.id}"></span>${esc(w.name)}</button>`).join('');
  const floorBtns = CATALOG.floors.map((f) => `<button type="button" class="pick${room.floor === f.id ? ' current' : ''}" data-floor="${f.id}"><span class="pick-swatch floor-${f.id}"></span>${esc(f.name)}</button>`).join('');
  const minimiBtns = CATALOG.minimis.map((m) => `<button type="button" class="pick${(room.items || []).find((it) => isMinimiKind(it.kind))?.kind === m.kind ? ' current' : ''}" data-minimi="${m.kind}"><span class="pick-prev">${minimiSvg(m.kind)}</span>${esc(m.name)}</button>`).join('');
  const furnBtns = CATALOG.furniture.map((f) => `<button type="button" class="pick" data-add="${f.kind}"><span class="pick-prev">${furnitureSvg(f.kind)}</span>${esc(f.name)}</button>`).join('');
  const stateJson = JSON.stringify(room).replaceAll('</', '<\\/');
  return layout(`<main class="editor-wrap">
    <header class="editor-top"><a href="/hompy/${esc(owner.username)}?tab=home">← 내 미니홈피</a><h1>미니룸 꾸미기</h1><span>${esc(owner.nickname)}님 방</span></header>
    <div class="editor-grid">
      <div class="editor-stage">
        ${roomHtml(owner.username, room, [], { editable: true })}
        <p class="editor-hint">방 안의 가구와 미니미를 누르면 선택되고, 마우스나 손가락으로 끌어서 옮길 수 있어요. 방향키 5칸 · Shift+방향키 1칸 · Delete 빼기 · Ctrl+Z 되돌리기</p>
      </div>
      <aside class="editor-panel">
        <p class="status" data-status role="status">저장했습니다</p>
        <h2>벽지</h2><div class="pick-grid">${wallBtns}</div>
        <h2>바닥</h2><div class="pick-grid">${floorBtns}</div>
        <h2>미니미</h2><div class="pick-grid">${minimiBtns}</div>
        <h2>가구 놓기</h2><div class="pick-grid">${furnBtns}</div>
        <h2>선택한 것</h2>
        <div class="act-row">
          <button type="button" class="btn" data-act="front">앞으로</button>
          <button type="button" class="btn" data-act="back">뒤로</button>
          <button type="button" class="btn" data-act="flip">좌우 뒤집기</button>
          <button type="button" class="btn" data-act="remove">빼기</button>
        </div>
        <div class="act-row">
          <button type="button" class="btn" data-act="undo">되돌리기</button>
          <button type="button" class="btn" data-act="redo">다시 실행</button>
        </div>
        <label class="editor-msg">미니미 메시지 (40자 이하)<input type="text" name="message" maxlength="40" value="${esc(room.message)}"></label>
        <div class="act-row save-row">
          <button type="button" class="btn primary" data-act="save">저장</button>
          <button type="button" class="btn" data-act="cancel">취소</button>
        </div>
      </aside>
    </div>
    <script type="application/json" id="miniroom-state">${stateJson}</script>
    <script type="application/json" id="miniroom-art">${JSON.stringify(Object.fromEntries([...CATALOG.furniture, ...CATALOG.minimis].map((d) => [d.kind, previewSvg(d.kind)]))).replaceAll('</', '<\\/')}</script>
    <script src="/static/miniroom.js" defer></script>
  </main>`, '미니룸 꾸미기 | 짭이월드');
}

/* ---------- API ---------- */
function handleCatalog(db, req, res) {
  const viewer = currentUser(db, req);
  if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
  return sendJson(res, 200, CATALOG);
}
function handleGetMinirrom(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
  const owner = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!owner) return sendJson(res, 404, { error: '찾을 수 없습니다' });
  const room = getRoom(db, owner);
  return sendJson(res, 200, { ...room, visitors: visitorsFor(db, owner) });
}
function validatePut(body) {
  const bad = (m) => { const e = new Error(m); e.code = 400; throw e; };
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('올바른 형식이 아닙니다');
  if (!Number.isInteger(body.version)) bad('version 값이 올바르지 않습니다');
  if (typeof body.wall !== 'string' || !wallIds.has(body.wall)) bad('벽지를 올바르게 선택해 주세요');
  if (typeof body.floor !== 'string' || !floorIds.has(body.floor)) bad('바닥을 올바르게 선택해 주세요');
  if (typeof body.message !== 'string') bad('메시지를 입력해 주세요');
  if ([...body.message].length > 40 || /[\r\n]/.test(body.message)) bad('메시지는 줄바꿈 없이 40자 이하로 입력해 주세요');
  if (!Array.isArray(body.items)) bad('items는 목록이어야 합니다');
  let furnCount = 0, minimiCount = 0;
  const items = body.items.map((it) => {
    if (!it || typeof it !== 'object' || Array.isArray(it)) bad('가구 정보가 올바르지 않습니다');
    if (typeof it.kind !== 'string' || !dimOf(it.kind)) bad('알 수 없는 가구입니다');
    if (!Number.isInteger(it.x) || !Number.isInteger(it.y)) bad('좌표는 정수여야 합니다');
    if (typeof it.flip !== 'boolean') bad('flip은 참 또는 거짓이어야 합니다');
    const d = dimOf(it.kind);
    if (it.x < 0 || it.y < 0 || it.x + d.w > ROOM_W || it.y + d.h > ROOM_H) bad('방 안에 들어가도록 위치를 조정해 주세요');
    if (isMinimiKind(it.kind)) minimiCount++; else furnCount++;
    return { kind: it.kind, x: it.x, y: it.y, flip: it.flip };
  });
  if (furnCount > 20) bad('가구는 20개까지 놓을 수 있습니다');
  if (minimiCount !== 1) bad('미니미는 하나만 두어야 합니다');
  return { version: body.version, wall: body.wall, floor: body.floor, message: body.message, items };
}
async function handlePutMinirrom(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
  const owner = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!owner) return sendJson(res, 404, { error: '찾을 수 없습니다' });
  if (viewer.id !== owner.id) return sendJson(res, 403, { error: '자신의 방만 저장할 수 있습니다' });
  let raw;
  try { raw = await readRawBody(req, 65536); } catch { return sendJson(res, 413, { error: '본문이 너무 큽니다' }); }
  let body;
  try { body = JSON.parse(raw.toString('utf8')); } catch { return sendJson(res, 400, { error: '올바른 JSON이 아닙니다' }); }
  let data;
  try { data = validatePut(body); } catch (e) { return sendJson(res, 400, { error: e.message || '입력값이 올바르지 않습니다' }); }
  try {
    db.exec('BEGIN IMMEDIATE');
    const row = getRoomRow(db, owner.id);
    const currentVersion = row ? row.version : 0;
    if (data.version !== currentVersion) { db.exec('ROLLBACK'); return sendJson(res, 409, { error: '다른 곳에서 먼저 저장했습니다. 새로 불러온 뒤 다시 저장해 주세요' }); }
    const next = currentVersion + 1;
    if (row) {
      db.prepare('UPDATE minirooms SET version=?, wall=?, floor=?, message=?, items_json=? WHERE owner_id=? AND version=?')
        .run(next, data.wall, data.floor, data.message, JSON.stringify(data.items), owner.id, currentVersion);
    } else {
      db.prepare('INSERT INTO minirooms (owner_id, version, wall, floor, message, items_json) VALUES (?, ?, ?, ?, ?, ?)')
        .run(owner.id, next, data.wall, data.floor, data.message, JSON.stringify(data.items));
    }
    db.exec('COMMIT');
    return sendJson(res, 200, { version: next });
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    return sendJson(res, 500, { error: '서버 오류가 발생했습니다' });
  }
}
function showEditor(db, req, res) {
  const viewer = currentUser(db, req);
  if (!viewer) return redirect(res, '/');
  const room = getRoom(db, viewer);
  return sendEditorHtml(res, editorPage(viewer, viewer, room, []));
}
function sendEditorHtml(res, html) {
  const body = Buffer.from(html, 'utf8');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
module.exports = { CATALOG, FURN, MINIMI, dimOf, isMinimiKind, defaultRoom, getRoom, getRoomRow, rowToRoom, visitorsFor, recordHomeVisit, seedMinirroms, roomHtml, itemSvg, furnitureSvg, minimiSvg, editorPage, handleCatalog, handleGetMinirrom, handlePutMinirrom, showEditor };
