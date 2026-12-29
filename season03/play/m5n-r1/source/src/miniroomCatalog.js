export const roomSize = { w: 540, h: 270 };

export const walls = [
  { id: 'wall-1', name: '크림 점' },
  { id: 'wall-2', name: '핑크 줄무늬' },
  { id: 'wall-3', name: '하늘 구름' },
  { id: 'wall-4', name: '민트 격자' },
];

export const floors = [
  { id: 'floor-1', name: '따뜻한 나무' },
  { id: 'floor-2', name: '분홍 체커' },
  { id: 'floor-3', name: '민트 타일' },
  { id: 'floor-4', name: '베이지 러그' },
];

export const furniture = [
  { kind: 'bed', name: '침대', w: 120, h: 80 },
  { kind: 'sofa', name: '소파', w: 110, h: 72 },
  { kind: 'desk', name: '책상', w: 110, h: 70 },
  { kind: 'chair', name: '의자', w: 52, h: 70 },
  { kind: 'bookshelf', name: '책장', w: 80, h: 120 },
  { kind: 'tv', name: '텔레비전', w: 96, h: 70 },
  { kind: 'computer', name: '컴퓨터', w: 90, h: 80 },
  { kind: 'lamp', name: '스탠드 조명', w: 48, h: 100 },
  { kind: 'plant', name: '화분', w: 56, h: 82 },
  { kind: 'teddy', name: '곰 인형', w: 56, h: 64 },
  { kind: 'rug', name: '러그', w: 130, h: 54 },
  { kind: 'window', name: '창문', w: 100, h: 86 },
];

export const minimis = [
  { kind: 'minimi-1', name: '분홍 머리띠', w: 44, h: 64 },
  { kind: 'minimi-2', name: '파란 머리', w: 44, h: 64 },
  { kind: 'minimi-3', name: '노란 트윈테일', w: 44, h: 64 },
  { kind: 'minimi-4', name: '민트 후드', w: 44, h: 64 },
];

export const catalog = { room: roomSize, walls, floors, furniture, minimis };
export const furnitureByKind = new Map(furniture.map((entry) => [entry.kind, entry]));
export const minimiByKind = new Map(minimis.map((entry) => [entry.kind, entry]));
export const wallIds = new Set(walls.map((entry) => entry.id));
export const floorIds = new Set(floors.map((entry) => entry.id));

export function itemSize(kind) {
  return furnitureByKind.get(kind) ?? minimiByKind.get(kind) ?? null;
}

export function defaultMiniRoom() {
  return {
    version: 0,
    wall: 'wall-1',
    floor: 'floor-1',
    message: '',
    items: [{ kind: 'minimi-1', x: 248, y: 103, flip: false }],
  };
}

const minjunItems = [
  { kind: 'rug', x: 174, y: 216, flip: false },
  { kind: 'window', x: 224, y: 18, flip: false },
  { kind: 'bookshelf', x: 458, y: 70, flip: false },
  { kind: 'bed', x: 10, y: 190, flip: false },
  { kind: 'desk', x: 170, y: 200, flip: false },
  { kind: 'chair', x: 282, y: 200, flip: false },
  { kind: 'computer', x: 180, y: 120, flip: false },
  { kind: 'tv', x: 20, y: 110, flip: false },
  { kind: 'lamp', x: 414, y: 90, flip: false },
  { kind: 'plant', x: 350, y: 108, flip: false },
  { kind: 'teddy', x: 112, y: 206, flip: false },
  { kind: 'sofa', x: 400, y: 198, flip: false },
  { kind: 'minimi-1', x: 320, y: 206, flip: false },
];

const soyeonItems = [
  { kind: 'rug', x: 196, y: 216, flip: true },
  { kind: 'window', x: 28, y: 20, flip: false },
  { kind: 'bookshelf', x: 448, y: 70, flip: false },
  { kind: 'sofa', x: 18, y: 198, flip: false },
  { kind: 'desk', x: 202, y: 200, flip: false },
  { kind: 'chair', x: 314, y: 200, flip: true },
  { kind: 'computer', x: 214, y: 120, flip: false },
  { kind: 'lamp', x: 388, y: 90, flip: false },
  { kind: 'plant', x: 370, y: 108, flip: false },
  { kind: 'teddy', x: 142, y: 206, flip: false },
  { kind: 'minimi-2', x: 350, y: 206, flip: false },
];

export const seededMiniRooms = [
  { ownerId: 'minjun', version: 1, wall: 'wall-2', floor: 'floor-1', message: '어서 와, 내 방이야!', items: minjunItems },
  { ownerId: 'soyeon', version: 1, wall: 'wall-3', floor: 'floor-3', message: '오늘은 대청소 끝!', items: soyeonItems },
];

export function seedMiniRooms(db) {
  const users = db.prepare('SELECT id FROM users').all();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO mini_rooms (owner_id, version, wall, floor, message, items_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  for (const user of users) {
    const seed = seededMiniRooms.find((entry) => entry.ownerId === user.id);
    const room = seed ?? defaultMiniRoom();
    insert.run(user.id, room.version, room.wall, room.floor, room.message, JSON.stringify(room.items), now);
  }
}
