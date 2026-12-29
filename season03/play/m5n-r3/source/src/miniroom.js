export const ROOM_WIDTH = 540;
export const ROOM_HEIGHT = 270;

export const miniroomCatalog = {
  room: { w: ROOM_WIDTH, h: ROOM_HEIGHT },
  walls: [
    { id: 'wall-1', name: '복숭아 벽지' },
    { id: 'wall-2', name: '하늘 벽지' },
    { id: 'wall-3', name: '민트 벽지' },
    { id: 'wall-4', name: '라벤더 벽지' },
  ],
  floors: [
    { id: 'floor-1', name: '떡갈나무 마루' },
    { id: 'floor-2', name: '크림 마루' },
    { id: 'floor-3', name: '하늘 타일' },
    { id: 'floor-4', name: '초록 매트' },
  ],
  furniture: [
    { kind: 'bed', name: '침대', w: 132, h: 86 },
    { kind: 'sofa', name: '소파', w: 124, h: 76 },
    { kind: 'desk', name: '책상', w: 116, h: 72 },
    { kind: 'chair', name: '의자', w: 52, h: 70 },
    { kind: 'bookshelf', name: '책장', w: 72, h: 132 },
    { kind: 'tv', name: '텔레비전', w: 100, h: 82 },
    { kind: 'computer', name: '컴퓨터', w: 88, h: 88 },
    { kind: 'lamp', name: '스탠드 조명', w: 48, h: 112 },
    { kind: 'plant', name: '화분', w: 58, h: 88 },
    { kind: 'teddy', name: '곰 인형', w: 58, h: 68 },
    { kind: 'rug', name: '러그', w: 140, h: 54 },
    { kind: 'window', name: '창문', w: 108, h: 92 },
  ],
  minimis: [
    { kind: 'minimi-1', name: '민준이', w: 48, h: 68 },
    { kind: 'minimi-2', name: '소연이', w: 52, h: 72 },
    { kind: 'minimi-3', name: '지호가', w: 44, h: 62 },
    { kind: 'minimi-4', name: '새 분신', w: 56, h: 76 },
  ],
};

const furnitureByKind = new Map(miniroomCatalog.furniture.map((entry) => [entry.kind, entry]));
const minimiByKind = new Map(miniroomCatalog.minimis.map((entry) => [entry.kind, entry]));
const wallIds = new Set(miniroomCatalog.walls.map((entry) => entry.id));
const floorIds = new Set(miniroomCatalog.floors.map((entry) => entry.id));

export function itemSize(kind) {
  return furnitureByKind.get(kind) ?? minimiByKind.get(kind) ?? null;
}

export function defaultRoom() {
  return {
    owner: '',
    version: 0,
    wall: 'wall-1',
    floor: 'floor-1',
    message: '',
    items: [{ kind: 'minimi-1', x: 246, y: 126, flip: false }],
    visitors: [],
  };
}

const minjunItems = [
  { kind: 'rug', x: 180, y: 196, flip: false },
  { kind: 'window', x: 24, y: 24, flip: false },
  { kind: 'bookshelf', x: 438, y: 62, flip: false },
  { kind: 'bed', x: 174, y: 108, flip: false },
  { kind: 'desk', x: 42, y: 122, flip: false },
  { kind: 'tv', x: 330, y: 112, flip: false },
  { kind: 'lamp', x: 300, y: 82, flip: false },
  { kind: 'plant', x: 470, y: 106, flip: false },
  { kind: 'chair', x: 100, y: 124, flip: false },
  { kind: 'computer', x: 76, y: 104, flip: false },
  { kind: 'teddy', x: 250, y: 126, flip: false },
  { kind: 'minimi-1', x: 150, y: 126, flip: false },
];

const soyeonItems = [
  { kind: 'rug', x: 160, y: 196, flip: true },
  { kind: 'window', x: 300, y: 24, flip: false },
  { kind: 'bookshelf', x: 30, y: 62, flip: false },
  { kind: 'sofa', x: 180, y: 118, flip: false },
  { kind: 'lamp', x: 440, y: 82, flip: false },
  { kind: 'plant', x: 480, y: 106, flip: false },
  { kind: 'chair', x: 330, y: 124, flip: true },
  { kind: 'teddy', x: 250, y: 126, flip: false },
  { kind: 'minimi-2', x: 200, y: 122, flip: false },
];

function insertRoom(db, owner, room) {
  db.prepare(`
    INSERT INTO minirooms (owner_id, version, wall, floor, message, items)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(owner, room.version, room.wall, room.floor, room.message, JSON.stringify(room.items));
}

export function ensureMinirooms(db) {
  const users = db.prepare('SELECT id FROM users').all();
  transactionForSeed(db, () => {
    for (const [owner, room] of [
      ['minjun', { version: 1, wall: 'wall-2', floor: 'floor-1', message: '어서 와, 내 방이야!', items: minjunItems }],
      ['soyeon', { version: 1, wall: 'wall-3', floor: 'floor-3', message: '오늘은 대청소 끝!', items: soyeonItems }],
    ]) {
      if (users.some((user) => user.id === owner) && !db.prepare('SELECT 1 FROM minirooms WHERE owner_id = ?').get(owner)) {
        insertRoom(db, owner, room);
      }
    }
    for (const user of users) {
      if (!db.prepare('SELECT 1 FROM minirooms WHERE owner_id = ?').get(user.id)) {
        insertRoom(db, user.id, { ...defaultRoom(), owner: user.id });
      }
    }
  });
}

function transactionForSeed(db, callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    callback();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function createDefaultRoom(db, owner) {
  if (db.prepare('SELECT 1 FROM minirooms WHERE owner_id = ?').get(owner)) return;
  insertRoom(db, owner, { ...defaultRoom(), owner });
}

export function getMiniroomVisitors(db, ownerId, today = new Date()) {
  const date = new Date(today.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return db.prepare(`
    SELECT v.visitor_id AS username, u.nickname, r.items
    FROM room_visits v
    JOIN users u ON u.id = v.visitor_id
    JOIN minirooms r ON r.owner_id = v.visitor_id
    JOIN ilchon_friends f ON
      (f.user_low = ? AND f.user_high = v.visitor_id) OR
      (f.user_high = ? AND f.user_low = v.visitor_id)
    WHERE v.owner_id = ? AND v.visit_date = ? AND v.visitor_id <> ?
    ORDER BY v.last_visited_at DESC, v.visitor_id ASC
    LIMIT 3
  `).all(ownerId, ownerId, ownerId, date, ownerId).map((row) => {
    let kind = 'minimi-1';
    try {
      const items = JSON.parse(row.items);
      kind = items.find((item) => item.kind?.startsWith('minimi-'))?.kind ?? kind;
    } catch {}
    return { username: row.username, nickname: row.nickname, kind };
  });
}

export function getMiniroom(db, ownerId) {
  const row = db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(ownerId);
  if (!row) return null;
  let items;
  try {
    items = JSON.parse(row.items);
  } catch {
    items = defaultRoom().items;
  }
  return {
    owner: row.owner_id,
    version: Number(row.version),
    wall: row.wall,
    floor: row.floor,
    message: row.message,
    items,
    visitors: getMiniroomVisitors(db, ownerId),
  };
}

export function recordMiniroomVisit(db, ownerId, visitorId, now = new Date()) {
  if (!visitorId || visitorId === ownerId) return;
  const date = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  db.prepare(`
    INSERT INTO room_visits (owner_id, visitor_id, visit_date, last_visited_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(owner_id, visitor_id, visit_date) DO UPDATE SET last_visited_at = excluded.last_visited_at
  `).run(ownerId, visitorId, date, now.toISOString());
}

export function validateMiniroomPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('JSON 본문이 올바르지 않습니다.');
  const required = ['version', 'wall', 'floor', 'message', 'items'];
  if (required.some((key) => !Object.hasOwn(payload, key))) throw new Error('필수 값이 빠졌습니다.');
  if (!Number.isInteger(payload.version)) throw new Error('버전은 정수여야 합니다.');
  if (typeof payload.wall !== 'string' || !wallIds.has(payload.wall)) throw new Error('없는 벽지입니다.');
  if (typeof payload.floor !== 'string' || !floorIds.has(payload.floor)) throw new Error('없는 바닥입니다.');
  if (typeof payload.message !== 'string') throw new Error('메시지는 문자열이어야 합니다.');
  if (Array.from(payload.message).length > 40 || /[\r\n\u2028\u2029]/.test(payload.message)) throw new Error('메시지는 줄바꿈 없이 40자까지 입력할 수 있습니다.');
  if (!Array.isArray(payload.items)) throw new Error('items 는 배열이어야 합니다.');
  let furnitureCount = 0;
  let minimiCount = 0;
  const items = payload.items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('놓인 항목이 올바르지 않습니다.');
    const size = itemSize(item.kind);
    if (!size) throw new Error('카탈로그에 없는 가구·미니미입니다.');
    if (!Number.isInteger(item.x) || !Number.isInteger(item.y)) throw new Error('좌표는 정수여야 합니다.');
    if (item.x < 0 || item.y < 0 || item.x + size.w > ROOM_WIDTH || item.y + size.h > ROOM_HEIGHT) throw new Error('놓인 것이 방 밖에 있습니다.');
    if (typeof item.flip !== 'boolean') throw new Error('flip 은 참 또는 거짓이어야 합니다.');
    if (minimiByKind.has(item.kind)) minimiCount += 1;
    else furnitureCount += 1;
    return { kind: item.kind, x: item.x, y: item.y, flip: item.flip };
  });
  if (furnitureCount > 20) throw new Error('가구는 20개까지 놓을 수 있습니다.');
  if (minimiCount !== 1) throw new Error('미니미는 반드시 하나만 놓아야 합니다.');
  return { version: payload.version, wall: payload.wall, floor: payload.floor, message: payload.message, items };
}
