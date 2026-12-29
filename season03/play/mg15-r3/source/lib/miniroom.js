'use strict';
const ROOM_W = 540, ROOM_H = 270;
const WALLS = [
  { id: 'wall-1', name: '핑크 도트' },
  { id: 'wall-2', name: '민트 스트라이프' },
  { id: 'wall-3', name: '하늘 벽돌' },
  { id: 'wall-4', name: '라벤더 스타' },
];
const FLOORS = [
  { id: 'floor-1', name: '따뜻한 나무' },
  { id: 'floor-2', name: '체커보드' },
  { id: 'floor-3', name: '파랑 타일' },
  { id: 'floor-4', name: '연두 잔디' },
];
const FURNITURE = [
  { kind: 'bed', name: '침대', w: 130, h: 72 },
  { kind: 'sofa', name: '소파', w: 110, h: 58 },
  { kind: 'desk', name: '책상', w: 92, h: 50 },
  { kind: 'chair', name: '의자', w: 36, h: 36 },
  { kind: 'bookshelf', name: '책장', w: 58, h: 92 },
  { kind: 'tv', name: '텔레비전', w: 72, h: 52 },
  { kind: 'computer', name: '컴퓨터', w: 58, h: 50 },
  { kind: 'lamp', name: '스탠드 조명', w: 28, h: 62 },
  { kind: 'plant', name: '화분', w: 36, h: 48 },
  { kind: 'teddy', name: '곰 인형', w: 44, h: 44 },
  { kind: 'rug', name: '러그', w: 132, h: 68 },
  { kind: 'window', name: '창문', w: 82, h: 72 },
];
const MINIMIS = [
  { kind: 'minimi-1', name: '흑발 단발', w: 40, h: 64 },
  { kind: 'minimi-2', name: '갈발 포니', w: 44, h: 66 },
  { kind: 'minimi-3', name: '머핀 캡', w: 36, h: 62 },
  { kind: 'minimi-4', name: '은발 안경', w: 42, h: 68 },
];
const CATALOG = { room: { w: ROOM_W, h: ROOM_H }, walls: WALLS, floors: FLOORS, furniture: FURNITURE, minimis: MINIMIS };
const BY_KIND = new Map([...FURNITURE, ...MINIMIS].map((d) => [d.kind, d]));
const WALL_IDS = new Set(WALLS.map((w) => w.id));
const FLOOR_IDS = new Set(FLOORS.map((f) => f.id));
const isMinimiKind = (k) => MINIMIS.some((m) => m.kind === k);

function defaultRoomItems() {
  const m = MINIMIS[0];
  return [{ kind: m.kind, x: Math.round((ROOM_W - m.w) / 2), y: 150, flip: false }];
}
function seedRoom(ownerUsername) {
  if (ownerUsername === 'minjun') return {
    wall: 'wall-1', floor: 'floor-1', message: '어서 와, 내 방이야!', version: 1,
    items: [
      { kind: 'rug', x: 190, y: 185, flip: false },
      { kind: 'bed', x: 24, y: 165, flip: false },
      { kind: 'bookshelf', x: 24, y: 60, flip: false },
      { kind: 'desk', x: 330, y: 170, flip: false },
      { kind: 'chair', x: 370, y: 205, flip: false },
      { kind: 'plant', x: 470, y: 185, flip: false },
      { kind: 'window', x: 210, y: 36, flip: false },
      { kind: 'minimi-1', x: 270, y: 150, flip: false },
    ],
  };
  if (ownerUsername === 'soyeon') return {
    wall: 'wall-2', floor: 'floor-2', message: '오늘은 대청소 끝!', version: 1,
    items: [
      { kind: 'sofa', x: 60, y: 175, flip: false },
      { kind: 'tv', x: 300, y: 165, flip: false },
      { kind: 'lamp', x: 24, y: 165, flip: false },
      { kind: 'computer', x: 420, y: 175, flip: false },
      { kind: 'teddy', x: 190, y: 190, flip: true },
      { kind: 'window', x: 320, y: 34, flip: false },
      { kind: 'plant', x: 470, y: 60, flip: false },
      { kind: 'minimi-2', x: 250, y: 155, flip: false },
    ],
  };
  return { wall: 'wall-1', floor: 'floor-1', message: '', version: 0, items: defaultRoomItems() };
}

const S = (inner, w, h, extra = '') => `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" ${extra}>${inner}</svg>`;
function furnitureSvg(kind) {
  const d = BY_KIND.get(kind); if (!d) return '';
  const w = d.w, h = d.h;
  switch (kind) {
    case 'bed': return S(`<rect x="2" y="${h - 22}" width="${w - 4}" height="18" rx="6" fill="#8b5a2b"/><rect x="6" y="${h - 38}" width="${w - 12}" height="16" rx="7" fill="#ff9fc3"/><rect x="10" y="${h - 34}" width="34" height="11" rx="5" fill="#fff"/><rect x="6" y="${h - 22}" width="${w - 12}" height="6" fill="#fff0f6"/><rect x="12" y="${h - 4}" width="8" height="4" fill="#6b4423"/><rect x="${w - 20}" y="${h - 4}" width="8" height="4" fill="#6b4423"/>`, w, h);
    case 'sofa': return S(`<rect x="4" y="${h - 32}" width="${w - 8}" height="26" rx="10" fill="#7ec3ee"/><rect x="4" y="12" width="${w - 8}" height="26" rx="10" fill="#5aa9dc"/><rect x="${w / 2 - 3}" y="14" width="6" height="24" fill="#4a93c9"/><rect x="14" y="${h - 30}" width="14" height="22" rx="6" fill="#ffcf7a"/><rect x="${w - 28}" y="${h - 30}" width="14" height="22" rx="6" fill="#ffcf7a"/><rect x="12" y="${h - 6}" width="10" height="6" fill="#4a4a4a"/><rect x="${w - 22}" y="${h - 6}" width="10" height="6" fill="#4a4a4a"/>`, w, h);
    case 'desk': return S(`<rect x="3" y="8" width="${w - 6}" height="8" rx="3" fill="#b07a45"/><rect x="8" y="16" width="6" height="${h - 16}" fill="#8b5a2b"/><rect x="${w - 14}" y="16" width="6" height="${h - 16}" fill="#8b5a2b"/><rect x="8" y="${h - 16}" width="${w - 16}" height="10" fill="#9a6838"/><rect x="${w / 2 - 16}" y="20" width="32" height="10" rx="2" fill="#ffe9a8" stroke="#d9a441" stroke-width="1"/>`, w, h);
    case 'chair': return S(`<path d="M8 4 Q${w / 2} 0 ${w - 8} 4 L${w - 8} ${h - 18} L8 ${h - 18} Z" fill="#ff8a5c"/><rect x="12" y="${h - 16}" width="6" height="12" fill="#8b5a2b"/><rect x="${w - 18}" y="${h - 16}" width="6" height="12" fill="#8b5a2b"/><rect x="8" y="${h - 10}" width="${w - 16}" height="5" rx="2" fill="#6b4423"/>`, w, h);
    case 'bookshelf': return S(`<rect x="3" y="2" width="${w - 6}" height="${h - 4}" rx="3" fill="#8b5a2b"/><rect x="7" y="6" width="${w - 14}" height="${h - 12}" fill="#c99a63"/>${[0, 1, 2].map((i) => `<rect x="7" y="${8 + i * 28}" width="${w - 14}" height="4" fill="#8b5a2b"/><rect x="10" y="${14 + i * 28}" width="7" height="16" fill="${['#e74c3c', '#3498db', '#f1c40f'][i]}"/><rect x="19" y="${15 + i * 28}" width="6" height="15" fill="${['#2ecc71', '#9b59b6', '#e67e22'][i]}"/><rect x="27" y="${13 + i * 28}" width="8" height="17" fill="${['#f39c12', '#1abc9c', '#34495e'][i]}"/>`).join('')}`, w, h);
    case 'tv': return S(`<rect x="4" y="4" width="${w - 8}" height="${h - 20}" rx="4" fill="#333"/><rect x="9" y="9" width="${w - 18}" height="${h - 30}" fill="#aee3ff"/><path d="M12 ${h - 24} L${w - 16} 14 L${w - 12} 18 L16 ${h - 20} Z" fill="#fff" opacity=".7"/><circle cx="${w - 12}" cy="${h - 12}" r="3" fill="#ff9f2e"/><rect x="${w / 2 - 10}" y="${h - 16}" width="20" height="6" fill="#555"/><rect x="${w / 2 - 5}" y="${h - 10}" width="10" height="8" fill="#444"/>`, w, h);
    case 'computer': return S(`<rect x="${w / 2 - 24}" y="4" width="48" height="34" rx="3" fill="#333"/><rect x="${w / 2 - 19}" y="9" width="38" height="24" fill="#cfefff"/><rect x="${w / 2 - 19}" y="9" width="38" height="24" fill="none" stroke="#7ec3ee"/><rect x="${w / 2 - 4}" y="38" width="8" height="6" fill="#666"/><rect x="${w / 2 - 20}" y="44" width="40" height="6" rx="3" fill="#888"/>`, w, h);
    case 'lamp': return S(`<path d="M${w / 2} 4 L${w - 4} ${h - 34} L4 ${h - 34} Z" fill="#ffd166" stroke="#e0a81e" stroke-width="2"/><rect x="${w / 2 - 4}" y="${h - 34}" width="8" height="18" fill="#999"/><ellipse cx="${w / 2}" cy="${h - 4}" rx="12" ry="4" fill="#777"/><circle cx="${w / 2}" cy="14" r="5" fill="#fff3c4"/>`, w, h);
    case 'plant': return S(`<path d="M${w / 2} 6 Q${w / 2 - 14} 18 ${w / 2 - 10} 30 M${w / 2} 6 Q${w / 2} 16 ${w / 2} 28 M${w / 2} 6 Q${w / 2 + 14} 18 ${w / 2 + 10} 30" stroke="#3e9b4f" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="${w / 2 - 12}" cy="12" rx="8" ry="5" fill="#5cb85c" transform="rotate(-30 ${w / 2 - 12} 12)"/><ellipse cx="${w / 2 + 12}" cy="12" rx="8" ry="5" fill="#5cb85c" transform="rotate(30 ${w / 2 + 12} 12)"/><ellipse cx="${w / 2}" cy="8" rx="8" ry="5" fill="#7ccb7c"/><path d="M${w / 2 - 12} 30 L${w / 2 + 12} 30 L${w / 2 + 8} ${h - 4} L${w / 2 - 8} ${h - 4} Z" fill="#e67e6e"/><rect x="${w / 2 - 14}" y="28" width="28" height="6" fill="#d95f4e"/>`, w, h);
    case 'teddy': return S(`<circle cx="${w / 2 - 12}" cy="10" r="7" fill="#c98d5a"/><circle cx="${w / 2 + 12}" cy="10" r="7" fill="#c98d5a"/><circle cx="${w / 2 - 12}" cy="10" r="3.5" fill="#f0d0a8"/><circle cx="${w / 2 + 12}" cy="10" r="3.5" fill="#f0d0a8"/><circle cx="${w / 2}" cy="18" r="13" fill="#d9a06a"/><circle cx="${w / 2 - 5}" cy="16" r="2" fill="#333"/><circle cx="${w / 2 + 5}" cy="16" r="2" fill="#333"/><ellipse cx="${w / 2}" cy="21" rx="5" ry="3.5" fill="#f0d0a8"/><path d="M${w / 2 - 8} 30 Q${w / 2} 42 ${w / 2 + 8} 30 L${w / 2 + 6} ${h - 6} L${w / 2 - 6} ${h - 6} Z" fill="#c98d5a"/><ellipse cx="${w / 2}" cy="${h - 12}" rx="5" ry="4" fill="#f0d0a8"/>`, w, h);
    case 'rug': return S(`<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="8" fill="#ff8a9e"/><rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="6" fill="#ffd6e0"/><rect x="18" y="18" width="${w - 36}" height="${h - 36}" rx="4" fill="#ff8a9e" opacity=".55"/><circle cx="${w / 2}" cy="${h / 2}" r="12" fill="#fff" opacity=".8"/>`, w, h);
    case 'window': return S(`<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="4" fill="#8fb8d8"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" fill="#bde8ff"/><circle cx="${w - 20}" cy="18" r="8" fill="#ffd166"/><path d="M10 ${h - 14} Q${w / 2} ${h - 30} ${w - 10} ${h - 14}" stroke="#fff" stroke-width="3" fill="none"/><line x1="${w / 2}" y1="8" x2="${w / 2}" y2="${h - 8}" stroke="#8fb8d8" stroke-width="4"/><line x1="8" y1="${h / 2}" x2="${w - 8}" y2="${h / 2}" stroke="#8fb8d8" stroke-width="4"/>`, w, h);
    default: return '';
  }
}
function minimiSvg(kind) {
  const d = BY_KIND.get(kind); if (!d) return '';
  const w = d.w, h = d.h, cx = w / 2;
  const skin = '#ffe0bd', hair = kind === 'minimi-4' ? '#dfe6ee' : kind === 'minimi-2' ? '#7a4a21' : '#333';
  const shirt = { 'minimi-1': '#ff7aa2', 'minimi-2': '#5aa9dc', 'minimi-3': '#ff9f2e', 'minimi-4': '#9b7ed9' }[kind] || '#7ec3ee';
  const pants = kind === 'minimi-3' ? '#ffe066' : '#4a6fa5';
  let top = '';
  if (kind === 'minimi-1') top = `<path d="M${cx - 14} 16 Q${cx} 2 ${cx + 14} 16 L${cx + 14} 30 Q${cx} 22 ${cx - 14} 30 Z" fill="${hair}"/><circle cx="${cx - 14}" cy="20" r="5" fill="${hair}"/><circle cx="${cx + 14}" cy="20" r="5" fill="${hair}"/>`;
  else if (kind === 'minimi-2') top = `<path d="M${cx - 14} 18 Q${cx} 0 ${cx + 14} 18 L${cx + 14} 34 L${cx + 11} 34 Q${cx + 12} 24 ${cx + 8} 22 L${cx + 8} 18 Q${cx} 12 ${cx - 8} 18 L${cx - 8} 22 Q${cx - 12} 24 ${cx - 11} 34 L${cx - 14} 34 Z" fill="${hair}"/><path d="M${cx + 8} 14 Q${cx + 18} 20 ${cx + 10} 30" stroke="${hair}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else if (kind === 'minimi-3') top = `<path d="M${cx - 13} 18 Q${cx} 6 ${cx + 13} 18 L${cx + 13} 26 L${cx - 13} 26 Z" fill="${hair}"/><rect x="${cx - 16}" y="10" width="32" height="9" rx="4.5" fill="#e63946"/><rect x="${cx - 4}" y="7" width="8" height="6" rx="2" fill="#e63946"/>`;
  else top = `<path d="M${cx - 14} 16 Q${cx} 4 ${cx + 14} 16 L${cx + 14} 28 Q${cx} 20 ${cx - 14} 28 Z" fill="${hair}"/><circle cx="${cx - 6}" cy="22" r="6" fill="none" stroke="#333" stroke-width="1.6"/><circle cx="${cx + 6}" cy="22" r="6" fill="none" stroke="#333" stroke-width="1.6"/><line x1="${cx - 6}" y1="22" x2="${cx + 6}" y2="22" stroke="#333" stroke-width="1.6"/>`;
  const glasses = kind === 'minimi-4' ? '' : `<circle cx="${cx - 6}" cy="22" r="2" fill="#333"/><circle cx="${cx + 6}" cy="22" r="2" fill="#333"/>`;
  const mouth = kind === 'minimi-3' ? `<path d="M${cx - 4} 29 Q${cx} 33 ${cx + 4} 29" stroke="#c47a5a" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="${cx - 9}" cy="27" r="2.2" fill="#ffb3c7"/><circle cx="${cx + 9}" cy="27" r="2.2" fill="#ffb3c7"/>` : `<path d="M${cx - 4} 29 Q${cx} 32 ${cx + 4} 29" stroke="#c47a5a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  return S(`<circle cx="${cx}" cy="21" r="14" fill="${skin}"/>${top}${glasses}${mouth}
  <path d="M${cx - 11} 36 Q${cx} 33 ${cx + 11} 36 L${cx + 13} ${h - 24} Q${cx} ${h - 18} ${cx - 13} ${h - 24} Z" fill="${shirt}"/>
  <circle cx="${cx - 14}" cy="${h - 18}" r="5" fill="${skin}"/><circle cx="${cx + 14}" cy="${h - 18}" r="5" fill="${skin}"/>
  <rect x="${cx - 11}" y="${h - 24}" width="8" height="10" fill="${pants}"/><rect x="${cx + 3}" y="${h - 24}" width="8" height="10" fill="${pants}"/>
  <ellipse cx="${cx - 7}" cy="${h - 3}" rx="6" ry="3.2" fill="#333"/><ellipse cx="${cx + 7}" cy="${h - 3}" rx="6" ry="3.2" fill="#333"/>`, w, h);
}
module.exports = { ROOM_W, ROOM_H, WALLS, FLOORS, FURNITURE, MINIMIS, CATALOG, BY_KIND, WALL_IDS, FLOOR_IDS, isMinimiKind, defaultRoomItems, seedRoom, furnitureSvg, minimiSvg };
