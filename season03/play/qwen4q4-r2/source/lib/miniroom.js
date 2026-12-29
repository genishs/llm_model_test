'use strict';

const MR_ART = require('../public/miniroom-art.js');
const { charCount } = require('./util');

const ROOM = MR_ART.ROOM;
const MAX_FURNITURE = 20;
const MESSAGE_MAX = 40;

const WALL_IDS = new Set(MR_ART.WALLS.map((w) => w.id));
const FLOOR_IDS = new Set(MR_ART.FLOORS.map((f) => f.id));
const FURN_SIZES = new Map(MR_ART.FURNITURE.map((f) => [f.kind, { w: f.w, h: f.h }]));
const MINIMI_KINDS = new Set(MR_ART.MINIMIS.map((m) => m.kind));

function catalog() {
  return {
    room: { w: ROOM.w, h: ROOM.h },
    walls: MR_ART.WALLS,
    floors: MR_ART.FLOORS,
    furniture: MR_ART.FURNITURE,
    minimis: MR_ART.MINIMIS
  };
}

function defaultRoom() {
  return {
    wall: 'wall-1',
    floor: 'floor-1',
    message: '',
    items: [{ kind: 'minimi-1', x: 250, y: 198, flip: false }],
    version: 0
  };
}

function sanitizeItems(raw) {
  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    list = null;
  }
  if (!Array.isArray(list)) return defaultRoom().items;
  const out = [];
  for (const it of list) {
    if (!it || typeof it !== 'object') continue;
    const kind = typeof it.kind === 'string' ? it.kind : '';
    if (!FURN_SIZES.has(kind) && !MINIMI_KINDS.has(kind)) continue;
    const size = sizeOf(kind);
    let x = Math.round(Number(it.x));
    let y = Math.round(Number(it.y));
    if (!Number.isFinite(x)) x = 0;
    if (!Number.isFinite(y)) y = 0;
    x = Math.max(0, Math.min(x, ROOM.w - size.w));
    y = Math.max(0, Math.min(y, ROOM.h - size.h));
    out.push({ kind, x, y, flip: it.flip === true });
  }
  return out;
}

function sizeOf(kind) {
  if (FURN_SIZES.has(kind)) return FURN_SIZES.get(kind);
  const m = MR_ART.MINIMIS.find((x) => x.kind === kind);
  return m ? { w: m.w, h: m.h } : { w: 40, h: 40 };
}

function ensureRoom(db, ownerId) {
  let row = db.prepare('SELECT wall, floor, message, items, version FROM miniroom WHERE owner_id = ?').get(ownerId);
  if (!row) {
    const def = defaultRoom();
    db.prepare(
      `INSERT INTO miniroom (owner_id, wall, floor, message, items, version) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(ownerId, def.wall, def.floor, def.message, JSON.stringify(def.items), def.version);
    row = { wall: def.wall, floor: def.floor, message: def.message, items: JSON.stringify(def.items), version: def.version };
  }
  let items;
  try {
    items = JSON.parse(row.items);
  } catch {
    items = defaultRoom().items;
  }
  if (!Array.isArray(items)) items = defaultRoom().items;
  return {
    owner: ownerId,
    version: Number(row.version),
    wall: WALL_IDS.has(row.wall) ? row.wall : 'wall-1',
    floor: FLOOR_IDS.has(row.floor) ? row.floor : 'floor-1',
    message: typeof row.message === 'string' ? row.message : '',
    items: items.map((it) => ({ kind: String(it.kind), x: Number(it.x), y: Number(it.y), flip: it.flip === true })),
    visitors: []
  };
}

function fetchVisitors(db, ownerId) {
  const today = kstToday();
  return db.prepare(
    `SELECT rv.visitor_id, u.username, u.nickname FROM room_visits rv
     JOIN users u ON u.id = rv.visitor_id
     WHERE rv.owner_id = ? AND rv.day = ?
       AND EXISTS (SELECT 1 FROM ilchon a WHERE a.status = '수락'
         AND ((a.from_id = rv.owner_id AND a.to_id = rv.visitor_id)
           OR (a.from_id = rv.visitor_id AND a.to_id = rv.owner_id)))
     ORDER BY rv.last_at DESC LIMIT 3`
  ).all(ownerId, today).map((v) => {
    const room = ensureRoom(db, v.visitor_id);
    const m = room.items.find((it) => MINIMI_KINDS.has(it.kind));
    return { username: v.username, nickname: v.nickname, kind: m ? m.kind : 'minimi-1' };
  });
}

function kstToday() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function roomView(db, ownerId, username) {
  const room = ensureRoom(db, ownerId);
  room.owner = username;
  room.visitors = fetchVisitors(db, ownerId);
  return room;
}

function recordRoomVisit(db, ownerId, visitorId) {
  if (ownerId === visitorId) return;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO room_visits (owner_id, visitor_id, day, last_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(owner_id, visitor_id, day) DO UPDATE SET last_at = excluded.last_at`
  ).run(ownerId, visitorId, kstToday(), now);
}

function validateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: '빠진 값이 있습니다' };
  const { version, wall, floor, message, items } = body;
  if (typeof version !== 'number' || !Number.isInteger(version)) return { error: 'version 이 숫자가 아닙니다' };
  if (typeof wall !== 'string' || !WALL_IDS.has(wall)) return { error: '카탈로그에 없는 벽지입니다' };
  if (typeof floor !== 'string' || !FLOOR_IDS.has(floor)) return { error: '카탈로그에 없는 바닥입니다' };
  if (typeof message !== 'string') return { error: '빠진 값이 있습니다' };
  if (charCount(message) > MESSAGE_MAX) return { error: '메시지는 40자 이하여야 합니다' };
  if (/[\r\n]/.test(message)) return { error: '메시지에 줄바꿈은 넣을 수 없습니다' };
  if (!Array.isArray(items)) return { error: 'items 는 목록이어야 합니다' };

  let furnitureCount = 0;
  let minimiCount = 0;
  const out = [];
  for (const it of items) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) return { error: '빠진 값이 있습니다' };
    const kind = it.kind;
    const isFurn = typeof kind === 'string' && FURN_SIZES.has(kind);
    const isMinimi = typeof kind === 'string' && MINIMI_KINDS.has(kind);
    if (!isFurn && !isMinimi) return { error: `카탈로그에 없는 ${JSON.stringify(kind)} 입니다` };
    const { x, y } = it;
    const flip = it.flip;
    if (!Number.isInteger(x) || !Number.isInteger(y)) return { error: '좌표는 정수여야 합니다' };
    const size = isFurn ? FURN_SIZES.get(kind) : sizeOf(kind);
    if (x < 0 || y < 0 || x + size.w > ROOM.w || y + size.h > ROOM.h) return { error: '방 안에 놓아야 합니다' };
    if (typeof flip !== 'boolean') return { error: 'flip 은 참 또는 거짓이어야 합니다' };
    if (isFurn) {
      furnitureCount += 1;
      if (furnitureCount > MAX_FURNITURE) return { error: '가구는 20개까지 놓을 수 있습니다' };
    } else {
      minimiCount += 1;
      if (minimiCount > 1) return { error: '미니미는 하나여야 합니다' };
    }
    out.push({ kind, x, y, flip });
  }
  if (minimiCount !== 1) return { error: '미니미는 하나여야 합니다' };
  return { room: { wall, floor, message, items: out } };
}

module.exports = {
  MAX_FURNITURE,
  MESSAGE_MAX,
  catalog,
  defaultRoom,
  ensureRoom,
  roomView,
  recordRoomVisit,
  fetchVisitors,
  validateBody,
  sizeOf
};