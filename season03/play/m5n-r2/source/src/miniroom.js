export const ROOM_W = 540;
export const ROOM_H = 270;

export const walls = [
  { id: 'wall-1', name: '크림 줄무늬' },
  { id: 'wall-2', name: '핑크 점박이' },
  { id: 'wall-3', name: '하늘색 구름' },
  { id: 'wall-4', name: '민트 타일' },
];

export const floors = [
  { id: 'floor-1', name: '따뜻한 나무' },
  { id: 'floor-2', name: '체커 타일' },
  { id: 'floor-3', name: '보드라운 카펫' },
  { id: 'floor-4', name: '파스텔 타일' },
];

export const furniture = [
  { kind: 'bed', name: '침대', w: 120, h: 80 },
  { kind: 'sofa', name: '소파', w: 110, h: 70 },
  { kind: 'desk', name: '책상', w: 110, h: 65 },
  { kind: 'chair', name: '의자', w: 54, h: 70 },
  { kind: 'bookshelf', name: '책장', w: 80, h: 110 },
  { kind: 'tv', name: '텔레비전', w: 90, h: 70 },
  { kind: 'computer', name: '컴퓨터', w: 90, h: 85 },
  { kind: 'lamp', name: '스탠드 조명', w: 50, h: 100 },
  { kind: 'plant', name: '화분', w: 60, h: 80 },
  { kind: 'teddy', name: '곰 인형', w: 60, h: 70 },
  { kind: 'rug', name: '러그', w: 140, h: 60 },
  { kind: 'window', name: '창문', w: 100, h: 90 },
];

export const minimis = [
  { kind: 'minimi-1', name: '분홍 머리핀', w: 44, h: 64 },
  { kind: 'minimi-2', name: '청색 후드티', w: 44, h: 64 },
  { kind: 'minimi-3', name: '초록 생머리', w: 44, h: 64 },
  { kind: 'minimi-4', name: '주황 모자', w: 44, h: 64 },
];

export const catalog = {
  room: { w: ROOM_W, h: ROOM_H },
  walls,
  floors,
  furniture,
  minimis,
};

const furnitureMap = new Map(furniture.map((entry) => [entry.kind, entry]));
const minimiMap = new Map(minimis.map((entry) => [entry.kind, entry]));
const wallIds = new Set(walls.map((entry) => entry.id));
const floorIds = new Set(floors.map((entry) => entry.id));

export function itemDefinition(kind) {
  return furnitureMap.get(kind) ?? minimiMap.get(kind) ?? null;
}

export function defaultItems() {
  return [{ kind: 'minimi-1', x: 248, y: 166, flip: false }];
}

export function seedRoom(ownerId) {
  if (ownerId === 'minjun') {
    return {
      wall: 'wall-2', floor: 'floor-1', message: '어서 와, 내 방이야!',
      items: [
        { kind: 'rug', x: 176, y: 202, flip: false },
        { kind: 'window', x: 24, y: 22, flip: false },
        { kind: 'bed', x: 382, y: 154, flip: false },
        { kind: 'bookshelf', x: 126, y: 66, flip: false },
        { kind: 'desk', x: 242, y: 128, flip: false },
        { kind: 'chair', x: 274, y: 184, flip: false },
        { kind: 'lamp', x: 354, y: 70, flip: false },
        { kind: 'plant', x: 70, y: 174, flip: false },
        { kind: 'minimi-1', x: 224, y: 174, flip: false },
      ],
    };
  }
  if (ownerId === 'soyeon') {
    return {
      wall: 'wall-3', floor: 'floor-2', message: '오늘은 대청소 끝!',
      items: [
        { kind: 'rug', x: 190, y: 206, flip: true },
        { kind: 'sofa', x: 292, y: 142, flip: false },
        { kind: 'tv', x: 44, y: 142, flip: false },
        { kind: 'computer', x: 198, y: 112, flip: false },
        { kind: 'plant', x: 448, y: 174, flip: false },
        { kind: 'teddy', x: 126, y: 184, flip: false },
        { kind: 'window', x: 354, y: 24, flip: true },
        { kind: 'minimi-2', x: 238, y: 176, flip: false },
      ],
    };
  }
  return { wall: 'wall-1', floor: 'floor-1', message: '', items: defaultItems() };
}

function insertRoom(db, ownerId, room, version) {
  db.prepare(`INSERT INTO minirooms (owner_id, version, wall, floor, message, items, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    ownerId, version, room.wall, room.floor, room.message, JSON.stringify(room.items), new Date().toISOString(),
  );
}

export function ensureMinirooms(db) {
  const users = db.prepare('SELECT id FROM users').all();
  for (const user of users) {
    if (db.prepare('SELECT 1 FROM minirooms WHERE owner_id = ?').get(user.id)) continue;
    const seeded = user.id === 'minjun' || user.id === 'soyeon';
    insertRoom(db, user.id, seedRoom(user.id), seeded ? 1 : 0);
  }
}

export function ensureMiniroom(db, ownerId) {
  if (!db.prepare('SELECT 1 FROM minirooms WHERE owner_id = ?').get(ownerId)) {
    insertRoom(db, ownerId, seedRoom(ownerId), ownerId === 'minjun' || ownerId === 'soyeon' ? 1 : 0);
  }
}

export function getMiniroom(db, ownerId) {
  ensureMiniroom(db, ownerId);
  const row = db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(ownerId);
  if (!row) return null;
  let items;
  try {
    items = JSON.parse(row.items);
  } catch {
    items = defaultItems();
  }
  return {
    owner: ownerId,
    version: Number(row.version),
    wall: row.wall,
    floor: row.floor,
    message: row.message,
    items: items.map((item) => ({ kind: item.kind, x: Number(item.x), y: Number(item.y), flip: Boolean(item.flip) })),
  };
}

export function roomVisitors(db, ownerId) {
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const visits = db.prepare(`
    SELECT v.visitor_id AS username, u.nickname, v.last_visited_at
    FROM room_visits v JOIN users u ON u.id = v.visitor_id
    WHERE v.owner_id = ? AND v.visit_date = ? AND v.visitor_id <> ?
      AND EXISTS (
        SELECT 1 FROM ilchon_friends f
        WHERE (f.user_low = ? AND f.user_high = v.visitor_id)
           OR (f.user_high = ? AND f.user_low = v.visitor_id)
      )
    ORDER BY v.last_visited_at DESC, v.visitor_id ASC LIMIT 3
  `).all(ownerId, today, ownerId, ownerId, ownerId);
  return visits.map((visit) => {
    const visitorRoom = getMiniroom(db, visit.username);
    const minimi = visitorRoom.items.find((item) => item.kind.startsWith('minimi-'));
    return { username: visit.username, nickname: visit.nickname, kind: minimi?.kind ?? 'minimi-1' };
  });
}

export function recordRoomVisit(db, ownerId, visitorId) {
  if (!visitorId || visitorId === ownerId) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    const now = new Date();
    const koreaDate = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    db.prepare(`INSERT INTO room_visits (owner_id, visitor_id, visit_date, last_visited_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(owner_id, visitor_id, visit_date) DO UPDATE SET last_visited_at = excluded.last_visited_at
    `).run(ownerId, visitorId, koreaDate, now.toISOString());
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

export function validateMiniroomPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw apiError(400, 'JSON 본문을 올바르게 보내 주세요.');
  for (const key of ['version', 'wall', 'floor', 'message', 'items']) {
    if (!hasOwn(payload, key)) throw apiError(400, `필수 값 ${key}이 빠졌습니다.`);
  }
  if (!Number.isInteger(payload.version) || payload.version < 0) throw apiError(400, 'version은 0 이상의 정수여야 합니다.');
  if (typeof payload.wall !== 'string' || !wallIds.has(payload.wall)) throw apiError(400, '존재하지 않는 벽지입니다.');
  if (typeof payload.floor !== 'string' || !floorIds.has(payload.floor)) throw apiError(400, '존재하지 않는 바닥입니다.');
  if (typeof payload.message !== 'string') throw apiError(400, '메시지는 문자열이어야 합니다.');
  if (Array.from(payload.message).length > 40) throw apiError(400, '메시지는 40자까지 입력할 수 있습니다.');
  if (/[\r\n]/.test(payload.message)) throw apiError(400, '메시지는 한 줄로 입력해 주세요.');
  if (!Array.isArray(payload.items)) throw apiError(400, 'items는 배열이어야 합니다.');
  let furnitureCount = 0;
  let minimiCount = 0;
  const items = payload.items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw apiError(400, '놓인 물건 형식이 올바르지 않습니다.');
    for (const key of ['kind', 'x', 'y', 'flip']) {
      if (!hasOwn(item, key)) throw apiError(400, `놓인 물건의 ${key} 값이 빠졌습니다.`);
    }
    const definition = itemDefinition(item.kind);
    if (!definition) throw apiError(400, '카탈로그에 없는 물건입니다.');
    if (typeof item.kind !== 'string') throw apiError(400, '물건 kind는 문자열이어야 합니다.');
    if (!Number.isInteger(item.x) || !Number.isInteger(item.y)) throw apiError(400, '좌표는 정수여야 합니다.');
    if (item.x < 0 || item.y < 0 || item.x + definition.w > ROOM_W || item.y + definition.h > ROOM_H) {
      throw apiError(400, '물건이 방 밖에 있습니다.');
    }
    if (typeof item.flip !== 'boolean') throw apiError(400, 'flip은 참 또는 거짓이어야 합니다.');
    if (furnitureMap.has(item.kind)) furnitureCount += 1;
    else minimiCount += 1;
    return { kind: item.kind, x: item.x, y: item.y, flip: item.flip };
  });
  if (furnitureCount > 20) throw apiError(400, '가구는 20개까지 놓을 수 있습니다.');
  if (minimiCount !== 1) throw apiError(400, '미니미는 정확히 하나여야 합니다.');
  return { version: payload.version, wall: payload.wall, floor: payload.floor, message: payload.message, items };
}

export function saveMiniroom(db, ownerId, payload) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = getMiniroom(db, ownerId);
    if (!current) throw apiError(404, '미니룸을 찾을 수 없습니다.');
    if (payload.version !== current.version) throw apiError(409, '다른 창에서 먼저 저장했습니다. 최신 방을 불러온 뒤 다시 저장해 주세요.');
    const nextVersion = current.version + 1;
    const result = db.prepare(`UPDATE minirooms
      SET version = ?, wall = ?, floor = ?, message = ?, items = ?, updated_at = ?
      WHERE owner_id = ? AND version = ?
    `).run(nextVersion, payload.wall, payload.floor, payload.message, JSON.stringify(payload.items), new Date().toISOString(), ownerId, current.version);
    if (Number(result.changes) !== 1) throw apiError(409, '다른 창에서 먼저 저장했습니다.');
    db.exec('COMMIT');
    return { version: nextVersion };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
