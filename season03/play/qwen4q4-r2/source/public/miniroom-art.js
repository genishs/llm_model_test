'use strict';
(function () {
  const MR_ART = (function () {
    const ROOM = { w: 540, h: 270 };
    const STROKE = '#5b4636';

    const WALLS = [
      { id: 'wall-1', name: '하늘 줄무늬' },
      { id: 'wall-2', name: '분홍 도트' },
      { id: 'wall-3', name: '민트 격자' },
      { id: 'wall-4', name: '라벤더 별' },
      { id: 'wall-5', name: '크림 다이아' },
      { id: 'wall-6', name: '레몬 꽃' }
    ];
    const FLOORS = [
      { id: 'floor-1', name: '원목 바닥' },
      { id: 'floor-2', name: '분홍 체크' },
      { id: 'floor-3', name: '초록 카펫' },
      { id: 'floor-4', name: '파랑 타일' },
      { id: 'floor-5', name: '헤링본 우드' }
    ];

    const FURNITURE = [
      { kind: 'bed', name: '침대', w: 120, h: 80 },
      { kind: 'sofa', name: '소파', w: 110, h: 70 },
      { kind: 'desk', name: '책상', w: 100, h: 70 },
      { kind: 'chair', name: '의자', w: 44, h: 60 },
      { kind: 'bookshelf', name: '책장', w: 60, h: 110 },
      { kind: 'tv', name: 'TV', w: 70, h: 60 },
      { kind: 'computer', name: '컴퓨터', w: 56, h: 50 },
      { kind: 'lamp', name: '스탠드', w: 40, h: 100 },
      { kind: 'plant', name: '화분', w: 40, h: 56 },
      { kind: 'teddy', name: '곰 인형', w: 44, h: 50 },
      { kind: 'rug', name: '러그', w: 120, h: 44 },
      { kind: 'window', name: '창문', w: 90, h: 80 }
    ];
    const MINIMIS = [
      { kind: 'minimi-1', name: '민미', w: 40, h: 64 },
      { kind: 'minimi-2', name: '소미', w: 40, h: 64 },
      { kind: 'minimi-3', name: '지미', w: 40, h: 64 },
      { kind: 'minimi-4', name: '나미', w: 40, h: 64 }
    ];

    const SIZES = {};
    for (const it of FURNITURE.concat(MINIMIS)) SIZES[it.kind] = { w: it.w, h: it.h };
    function sizeOf(kind) {
      return SIZES[kind] ? { w: SIZES[kind].w, h: SIZES[kind].h } : { w: 40, h: 40 };
    }

    function svg(w, h, inner) {
      return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">` +
        `<g stroke="${STROKE}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${inner}</g></svg>`;
    }

    const F = {};

    F.bed = () => svg(120, 80,
      `<rect x="4" y="18" width="14" height="58" rx="4" fill="#b98a5a"/>` +
      `<rect x="102" y="30" width="14" height="46" rx="4" fill="#b98a5a"/>` +
      `<rect x="12" y="42" width="96" height="30" rx="6" fill="#f7c8d8"/>` +
      `<rect x="12" y="42" width="96" height="12" rx="6" fill="#fff" stroke="none"/>` +
      `<rect x="18" y="30" width="34" height="20" rx="8" fill="#ffe9a8"/>` +
      `<rect x="12" y="54" width="96" height="10" fill="#8ecae6" stroke="none"/>`);

    F.sofa = () => svg(110, 70,
      `<rect x="10" y="14" width="90" height="26" rx="10" fill="#e76f51"/>` +
      `<rect x="4" y="26" width="20" height="34" rx="8" fill="#f4a261"/>` +
      `<rect x="86" y="26" width="20" height="34" rx="8" fill="#f4a261"/>` +
      `<rect x="16" y="34" width="78" height="24" rx="6" fill="#e76f51"/>` +
      `<rect x="24" y="22" width="28" height="16" rx="5" fill="#ffd6a5"/>` +
      `<rect x="58" y="22" width="28" height="16" rx="5" fill="#ffd6a5"/>` +
      `<rect x="14" y="56" width="8" height="10" fill="#8d5b4c"/>` +
      `<rect x="88" y="56" width="8" height="10" fill="#8d5b4c"/>`);

    F.desk = () => svg(100, 70,
      `<rect x="4" y="10" width="92" height="12" rx="3" fill="#c68642"/>` +
      `<rect x="8" y="22" width="10" height="44" fill="#a0522d"/>` +
      `<rect x="82" y="22" width="10" height="44" fill="#a0522d"/>` +
      `<rect x="52" y="22" width="34" height="20" rx="3" fill="#c68642"/>` +
      `<circle cx="69" cy="32" r="3" fill="#ffe9a8"/>` +
      `<rect x="56" y="26" width="26" height="12" rx="2" fill="#deb887" stroke="none"/>`);

    F.chair = () => svg(44, 60,
      `<rect x="10" y="4" width="24" height="26" rx="6" fill="#7fb3d5"/>` +
      `<rect x="6" y="28" width="32" height="10" rx="4" fill="#5d9bc9"/>` +
      `<rect x="8" y="38" width="6" height="18" fill="#3d6d94"/>` +
      `<rect x="30" y="38" width="6" height="18" fill="#3d6d94"/>`);

    F.bookshelf = () => svg(60, 110,
      `<rect x="4" y="4" width="52" height="102" rx="3" fill="#b98a5a"/>` +
      `<rect x="10" y="12" width="40" height="26" fill="#f5e6ca" stroke="none"/>` +
      `<rect x="10" y="46" width="40" height="26" fill="#f5e6ca" stroke="none"/>` +
      `<rect x="10" y="80" width="40" height="20" fill="#f5e6ca" stroke="none"/>` +
      `<rect x="14" y="16" width="6" height="22" fill="#e76f51"/>` +
      `<rect x="22" y="18" width="6" height="20" fill="#8ecae6"/>` +
      `<rect x="30" y="14" width="6" height="24" fill="#95d5b2"/>` +
      `<rect x="38" y="20" width="6" height="18" fill="#ffb703"/>` +
      `<rect x="14" y="52" width="8" height="20" fill="#f28482"/>` +
      `<rect x="24" y="54" width="6" height="18" fill="#b5838d"/>` +
      `<rect x="32" y="50" width="6" height="22" fill="#84a98c"/>` +
      `<rect x="14" y="84" width="30" height="12" rx="3" fill="#c9ada7" stroke="none"/>`);

    F.tv = () => svg(70, 60,
      `<rect x="4" y="6" width="62" height="42" rx="6" fill="#4a4e69"/>` +
      `<rect x="9" y="11" width="52" height="32" rx="3" fill="#9df" stroke="#9df" stroke-width="0"/>` +
      `<rect x="9" y="11" width="52" height="32" rx="3" fill="#a2d2ff"/>` +
      `<circle cx="35" cy="27" r="8" fill="#fff" stroke="none"/>` +
      `<path d="M31 27 l4 -5 l4 5 l-4 5 z" fill="#f4a261" stroke="none"/>` +
      `<rect x="24" y="48" width="22" height="6" rx="2" fill="#6d6875"/>` +
      `<rect x="14" y="54" width="42" height="4" rx="2" fill="#6d6875"/>`);

    F.computer = () => svg(56, 50,
      `<rect x="8" y="4" width="40" height="28" rx="4" fill="#adb5bd"/>` +
      `<rect x="12" y="8" width="32" height="20" rx="2" fill="#cde" stroke="none"/>` +
      `<rect x="12" y="8" width="32" height="20" rx="2" fill="#d6e8f7"/>` +
      `<path d="M16 24 l6 -8 l5 6 l4 -4 l7 6" fill="none" stroke="#5390c9" stroke-width="2"/>` +
      `<circle cx="28" cy="34" r="2" fill="#5b4636" stroke="none"/>` +
      `<rect x="14" y="42" width="28" height="6" rx="2" fill="#ced4da"/>`);

    F.lamp = () => svg(40, 100,
      `<path d="M10 6 L30 6 L36 30 L4 30 Z" fill="#ffd166"/>` +
      `<rect x="18" y="30" width="4" height="52" fill="#8d5b4c"/>` +
      `<ellipse cx="20" cy="88" rx="14" ry="6" fill="#6d4c41"/>` +
      `<circle cx="20" cy="34" r="3" fill="#fff3b0" stroke="none"/>`);

    F.plant = () => svg(40, 56,
      `<path d="M20 30 C20 18 10 12 8 4 C18 8 20 16 20 24 Z" fill="#588157"/>` +
      `<path d="M20 30 C20 18 30 12 32 4 C22 8 20 16 20 24 Z" fill="#74c69d"/>` +
      `<path d="M20 30 C14 22 6 22 2 16 C10 16 18 22 20 28 Z" fill="#74c69d"/>` +
      `<path d="M20 30 C26 22 34 22 38 16 C30 16 22 22 20 28 Z" fill="#588157"/>` +
      `<rect x="18" y="24" width="4" height="10" fill="#3a5a40"/>` +
      `<path d="M10 34 L30 34 L26 52 L14 52 Z" fill="#e07a5f"/>` +
      `<rect x="8" y="30" width="24" height="6" rx="2" fill="#e07a5f"/>`);

    F.teddy = () => svg(44, 50,
      `<circle cx="12" cy="8" r="6" fill="#c68642"/>` +
      `<circle cx="32" cy="8" r="6" fill="#c68642"/>` +
      `<circle cx="12" cy="8" r="3" fill="#f5cba7" stroke="none"/>` +
      `<circle cx="32" cy="8" r="3" fill="#f5cba7" stroke="none"/>` +
      `<circle cx="22" cy="18" r="13" fill="#c68642"/>` +
      `<ellipse cx="22" cy="22" rx="6" ry="5" fill="#f5cba7" stroke="none"/>` +
      `<circle cx="17" cy="15" r="1.6" fill="#3d2b1f" stroke="none"/>` +
      `<circle cx="27" cy="15" r="1.6" fill="#3d2b1f" stroke="none"/>` +
      `<ellipse cx="22" cy="21" rx="2" ry="1.4" fill="#3d2b1f" stroke="none"/>` +
      `<ellipse cx="22" cy="39" rx="11" ry="10" fill="#c68642"/>` +
      `<ellipse cx="22" cy="40" rx="6" ry="6" fill="#f5cba7" stroke="none"/>` +
      `<ellipse cx="10" cy="38" rx="4" ry="6" fill="#c68642"/>` +
      `<ellipse cx="34" cy="38" rx="4" ry="6" fill="#c68642"/>` +
      `<ellipse cx="16" cy="48" rx="4" ry="3" fill="#c68642"/>` +
      `<ellipse cx="28" cy="48" rx="4" ry="3" fill="#c68642"/>`);

    F.rug = () => svg(120, 44,
      `<ellipse cx="60" cy="22" rx="56" ry="18" fill="#f28482"/>` +
      `<ellipse cx="60" cy="22" rx="44" ry="13" fill="#f7ede2" stroke="none"/>` +
      `<ellipse cx="60" cy="22" rx="30" ry="8" fill="#f5cac3" stroke="none"/>` +
      `<ellipse cx="60" cy="22" rx="14" ry="4" fill="#f28482" stroke="none"/>`);

    F.window = () => svg(90, 80,
      `<rect x="4" y="4" width="82" height="72" rx="4" fill="#a2d2ff"/>` +
      `<circle cx="66" cy="20" r="9" fill="#ffd166"/>` +
      `<path d="M14 58 q10 -14 22 -2 q10 -12 22 0 q8 -8 16 -2 l0 18 l-60 0 z" fill="#fff" stroke="none" opacity="0.85"/>` +
      `<rect x="4" y="4" width="82" height="72" rx="4" fill="none"/>` +
      `<line x1="45" y1="4" x2="45" y2="76"/>` +
      `<line x1="4" y1="40" x2="86" y2="40"/>` +
      `<rect x="0" y="72" width="90" height="8" rx="3" fill="#b98a5a"/>`);

    const M = {};
    M['minimi-1'] = () => svg(40, 64,
      `<rect x="12" y="44" width="6" height="14" rx="3" fill="#415a77"/>` +
      `<rect x="22" y="44" width="6" height="14" rx="3" fill="#415a77"/>` +
      `<rect x="10" y="54" width="9" height="6" rx="3" fill="#e5e5e5"/>` +
      `<rect x="21" y="54" width="9" height="6" rx="3" fill="#e5e5e5"/>` +
      `<rect x="9" y="26" width="22" height="20" rx="7" fill="#5390d9"/>` +
      `<path d="M14 30 q-6 6 -5 12" fill="none"/>` +
      `<path d="M26 30 q6 6 5 12" fill="none"/>` +
      `<circle cx="20" cy="14" r="12" fill="#ffe3c9"/>` +
      `<path d="M8 12 q2 -10 12 -10 q10 0 12 10 q-4 -5 -8 -4 q2 -3 -2 -4 q-3 3 -8 3 q-4 1 -6 5 z" fill="#2b2118"/>` +
      `<circle cx="15" cy="15" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<circle cx="25" cy="15" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<path d="M17 20 q3 3 6 0" fill="none"/>` +
      `<circle cx="12" cy="19" r="2" fill="#f8b8c4" stroke="none"/>` +
      `<circle cx="28" cy="19" r="2" fill="#f8b8c4" stroke="none"/>`);

    M['minimi-2'] = () => svg(40, 64,
      `<path d="M8 14 q-2 22 4 30 l16 0 q6 -8 4 -30 z" fill="#8d5b4c"/>` +
      `<rect x="12" y="44" width="6" height="14" rx="3" fill="#ffe3c9"/>` +
      `<rect x="22" y="44" width="6" height="14" rx="3" fill="#ffe3c9"/>` +
      `<rect x="10" y="54" width="9" height="6" rx="3" fill="#f4a261"/>` +
      `<rect x="21" y="54" width="9" height="6" rx="3" fill="#f4a261"/>` +
      `<path d="M12 28 L28 28 L31 46 L9 46 Z" fill="#f28cb0"/>` +
      `<path d="M14 30 q-5 6 -4 12" fill="none"/>` +
      `<path d="M26 30 q5 6 4 12" fill="none"/>` +
      `<circle cx="20" cy="14" r="12" fill="#ffe3c9"/>` +
      `<path d="M8 14 q0 -12 12 -12 q12 0 12 12 q-3 -6 -7 -5 q1 -2 -3 -3 q-4 3 -9 3 q-4 1 -5 5 z" fill="#8d5b4c"/>` +
      `<path d="M30 12 q6 2 6 10 q-4 -3 -7 -4 z" fill="#8d5b4c"/>` +
      `<circle cx="15" cy="15" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<circle cx="25" cy="15" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<path d="M17 20 q3 3 6 0" fill="none"/>` +
      `<circle cx="12" cy="19" r="2" fill="#f8b8c4" stroke="none"/>` +
      `<circle cx="28" cy="19" r="2" fill="#f8b8c4" stroke="none"/>`);

    M['minimi-3'] = () => svg(40, 64,
      `<rect x="12" y="44" width="6" height="14" rx="3" fill="#6d4c41"/>` +
      `<rect x="22" y="44" width="6" height="14" rx="3" fill="#6d4c41"/>` +
      `<rect x="10" y="54" width="9" height="6" rx="3" fill="#5b4636"/>` +
      `<rect x="21" y="54" width="9" height="6" rx="3" fill="#5b4636"/>` +
      `<rect x="8" y="26" width="24" height="21" rx="8" fill="#ffc93c"/>` +
      `<path d="M12 30 q-5 6 -4 13" fill="none"/>` +
      `<path d="M28 30 q5 6 4 13" fill="none"/>` +
      `<path d="M16 26 l4 5 l4 -5 z" fill="#ffe08a" stroke="none"/>` +
      `<circle cx="20" cy="14" r="12" fill="#ffe3c9"/>` +
      `<path d="M7 16 q0 -14 13 -14 q13 0 13 14 q0 6 -3 8 q1 -8 -3 -10 q-3 3 -7 3 q-4 0 -7 -3 q-4 2 -3 10 q-3 -2 -3 -8 z" fill="#e76f51"/>` +
      `<circle cx="15" cy="16" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<circle cx="25" cy="16" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<path d="M17 21 q3 3 6 0" fill="none"/>` +
      `<circle cx="12" cy="20" r="2" fill="#f8b8c4" stroke="none"/>` +
      `<circle cx="28" cy="20" r="2" fill="#f8b8c4" stroke="none"/>`);

    M['minimi-4'] = () => svg(40, 64,
      `<rect x="12" y="44" width="6" height="14" rx="3" fill="#ffe3c9"/>` +
      `<rect x="22" y="44" width="6" height="14" rx="3" fill="#ffe3c9"/>` +
      `<rect x="10" y="54" width="9" height="6" rx="3" fill="#f4978e"/>` +
      `<rect x="21" y="54" width="9" height="6" rx="3" fill="#f4978e"/>` +
      `<rect x="9" y="26" width="22" height="20" rx="7" fill="#95d5b2"/>` +
      `<path d="M14 30 q-6 6 -5 12" fill="none"/>` +
      `<path d="M26 30 q6 6 5 12" fill="none"/>` +
      `<circle cx="20" cy="14" r="12" fill="#ffe3c9"/>` +
      `<path d="M8 12 q1 -10 12 -10 q11 0 12 10 q-5 -4 -8 -3 q-2 -3 -4 -1 q-2 -2 -4 1 q-3 -1 -8 3 z" fill="#f6e58d"/>` +
      `<circle cx="7" cy="18" r="5" fill="#f6e58d"/>` +
      `<circle cx="33" cy="18" r="5" fill="#f6e58d"/>` +
      `<circle cx="7" cy="13" r="2.4" fill="#f28cb0"/>` +
      `<circle cx="33" cy="13" r="2.4" fill="#f28cb0"/>` +
      `<circle cx="15" cy="16" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<circle cx="25" cy="16" r="1.8" fill="#2b2118" stroke="none"/>` +
      `<path d="M16 20 q4 4 8 0" fill="none"/>` +
      `<circle cx="12" cy="20" r="2" fill="#f8b8c4" stroke="none"/>` +
      `<circle cx="28" cy="20" r="2" fill="#f8b8c4" stroke="none"/>`);

    function furnitureSvg(kind) {
      return (F[kind] || F.plant)();
    }
    function minimiSvg(kind) {
      return (M[kind] || M['minimi-1'])();
    }

    return { ROOM, STROKE, WALLS, FLOORS, FURNITURE, MINIMIS, sizeOf, furnitureSvg, minimiSvg };
  })();

  if (typeof module !== 'undefined' && module.exports) module.exports = MR_ART;
  if (typeof window !== 'undefined') window.MR_ART = MR_ART;
})();