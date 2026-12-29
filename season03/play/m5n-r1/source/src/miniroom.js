import {
  catalog,
  defaultMiniRoom,
  floorIds,
  furnitureByKind,
  itemSize,
  minimiByKind,
  wallIds,
} from './miniroomCatalog.js';
import { transaction } from './database.js';
import { koreaDateKey } from './time.js';

function requestError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function badRequest(message = '방 데이터가 올바르지 않습니다.') {
  throw requestError(400, message);
}

function parseItems(value) {
  try {
    const items = JSON.parse(value);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function roomFromRow(row) {
  return {
    owner: row.owner_id,
    version: Number(row.version),
    wall: row.wall,
    floor: row.floor,
    message: row.message,
    items: parseItems(row.items_json),
  };
}

export function ensureMiniRoom(db, ownerId) {
  const existing = db.prepare('SELECT * FROM mini_rooms WHERE owner_id = ?').get(ownerId);
  if (existing) return existing;
  const room = defaultMiniRoom();
  db.prepare(`
    INSERT OR IGNORE INTO mini_rooms
      (owner_id, version, wall, floor, message, items_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(ownerId, room.version, room.wall, room.floor, room.message, JSON.stringify(room.items), new Date().toISOString());
  return db.prepare('SELECT * FROM mini_rooms WHERE owner_id = ?').get(ownerId);
}

function minimiKind(items) {
  const item = items.find((entry) => minimiByKind.has(entry?.kind));
  return item?.kind ?? 'minimi-1';
}

function visitorList(db, ownerId) {
  const rows = db.prepare(`
    SELECT v.visitor_id, u.nickname, r.items_json
    FROM mini_room_visits v
    JOIN users u ON u.id = v.visitor_id
    LEFT JOIN mini_rooms r ON r.owner_id = v.visitor_id
    WHERE v.owner_id = ? AND v.visit_date = ?
    ORDER BY v.last_visited_at DESC, v.visitor_id ASC
    LIMIT 3
  `).all(ownerId, koreaDateKey());
  return rows.map((row) => ({
    username: row.visitor_id,
    nickname: row.nickname,
    kind: row.items_json ? minimiKind(parseItems(row.items_json)) : 'minimi-1',
  }));
}

export function getMiniRoomData(db, ownerId) {
  const row = ensureMiniRoom(db, ownerId);
  if (!row) return null;
  return { ...roomFromRow(row), visitors: visitorList(db, ownerId) };
}

export function recordHomeVisit(db, ownerId, visitorId) {
  if (!visitorId || visitorId === ownerId) return;
  transaction(db, () => {
    const [low, high] = [ownerId, visitorId].sort();
    const friend = db.prepare('SELECT 1 FROM ilchon_friends WHERE user_low = ? AND user_high = ?').get(low, high);
    if (!friend) return;
    ensureMiniRoom(db, visitorId);
    db.prepare(`
      INSERT INTO mini_room_visits (owner_id, visitor_id, visit_date, last_visited_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(owner_id, visitor_id, visit_date) DO UPDATE SET last_visited_at = excluded.last_visited_at
    `).run(ownerId, visitorId, koreaDateKey(), new Date().toISOString());
  });
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

export function validateMiniRoomPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) badRequest('JSON 본문이 올바르지 않습니다.');
  for (const key of ['version', 'wall', 'floor', 'message', 'items']) {
    if (!hasOwn(payload, key)) badRequest(`필수 값 ${key}가 없습니다.`);
  }
  if (!Number.isInteger(payload.version) || payload.version < 0) badRequest('version은 정수여야 합니다.');
  if (typeof payload.wall !== 'string' || !wallIds.has(payload.wall)) badRequest('카탈로그에 없는 벽지입니다.');
  if (typeof payload.floor !== 'string' || !floorIds.has(payload.floor)) badRequest('카탈로그에 없는 바닥입니다.');
  if (typeof payload.message !== 'string') badRequest('메시지는 문자열이어야 합니다.');
  if (Array.from(payload.message).length > 40 || /[\r\n\u2028\u2029]/.test(payload.message)) {
    badRequest('메시지는 줄바꿈 없는 40자까지입니다.');
  }
  if (!Array.isArray(payload.items)) badRequest('items는 배열이어야 합니다.');
  let furnitureCount = 0;
  let minimiCount = 0;
  const items = payload.items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) badRequest('놓인 항목이 올바르지 않습니다.');
    for (const key of ['kind', 'x', 'y', 'flip']) {
      if (!hasOwn(item, key)) badRequest(`놓인 항목에 ${key}가 없습니다.`);
    }
    const size = itemSize(item.kind);
    if (!size) badRequest('카탈로그에 없는 항목입니다.');
    if (!Number.isInteger(item.x) || !Number.isInteger(item.y)) badRequest('좌표는 정수여야 합니다.');
    if (item.x < 0 || item.y < 0 || item.x + size.w > catalog.room.w || item.y + size.h > catalog.room.h) {
      badRequest('항목이 방 밖으로 나갔습니다.');
    }
    if (typeof item.flip !== 'boolean') badRequest('flip은 참 또는 거짓이어야 합니다.');
    if (furnitureByKind.has(item.kind)) {
      furnitureCount += 1;
      if (furnitureCount > 20) badRequest('가구는 20개까지 놓을 수 있습니다.');
    } else if (minimiByKind.has(item.kind)) {
      minimiCount += 1;
    }
    return { kind: item.kind, x: item.x, y: item.y, flip: item.flip };
  });
  if (minimiCount !== 1) badRequest('미니미는 정확히 하나여야 합니다.');
  return {
    version: payload.version,
    wall: payload.wall,
    floor: payload.floor,
    message: payload.message,
    items,
  };
}

export function saveMiniRoom(db, ownerId, currentUserId, payload) {
  return transaction(db, () => {
    if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(ownerId)) throw requestError(404, '미니홈피를 찾을 수 없습니다.');
    if (currentUserId !== ownerId) throw requestError(403, '자기 방만 저장할 수 있습니다.');
    const row = ensureMiniRoom(db, ownerId);
    if (!row) throw requestError(404, '미니홈피를 찾을 수 없습니다.');
    if (Number(row.version) !== payload.version) throw requestError(409, '다른 창에서 먼저 저장했습니다. 최신 방을 불러와 주세요.');
    const version = Number(row.version) + 1;
    const result = db.prepare(`
      UPDATE mini_rooms
      SET version = ?, wall = ?, floor = ?, message = ?, items_json = ?, updated_at = ?
      WHERE owner_id = ? AND version = ?
    `).run(version, payload.wall, payload.floor, payload.message, JSON.stringify(payload.items), new Date().toISOString(), ownerId, payload.version);
    if (Number(result.changes) !== 1) throw requestError(409, '다른 창에서 먼저 저장했습니다. 최신 방을 불러와 주세요.');
    return { version };
  });
}

export function getMiniRoomCatalog() {
  return catalog;
}
