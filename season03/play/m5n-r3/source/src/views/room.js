import { escapeHtml } from './shared.js';
import { miniroomCatalog, ROOM_WIDTH, ROOM_HEIGHT, itemSize } from '../miniroom.js';

const minimiByKind = new Map(miniroomCatalog.minimis.map((entry) => [entry.kind, entry]));
const minimiKinds = new Set(minimiByKind.keys());
const defaultMinimi = miniroomCatalog.minimis[0];

const wallThemes = new Map([
  ['wall-1', { base: '#fff3ec', pattern: '#f4d5c7', accent: '#eebcac', trim: '#f8e4da', type: 'dots' }],
  ['wall-2', { base: '#edf8ff', pattern: '#d5edfa', accent: '#b9dff2', trim: '#e2f3fc', type: 'stripes' }],
  ['wall-3', { base: '#eefaf3', pattern: '#d5f0e1', accent: '#b9e2cc', trim: '#e2f5eb', type: 'grid' }],
  ['wall-4', { base: '#f5f1fd', pattern: '#e7def7', accent: '#d4c5ee', trim: '#eee7fa', type: 'stars' }],
]);

const floorThemes = new Map([
  ['floor-1', { base: '#e9cda9', pattern: '#c99e76', accent: '#f4dfc2', type: 'planks' }],
  ['floor-2', { base: '#f6e8cf', pattern: '#ddc39e', accent: '#fff4df', type: 'cream' }],
  ['floor-3', { base: '#dceef4', pattern: '#b7d9e5', accent: '#f2fbfd', type: 'tiles' }],
  ['floor-4', { base: '#dcefd8', pattern: '#b6d9ae', accent: '#eff9eb', type: 'mat' }],
]);

function dimension(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function numberOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function cssNumber(value) {
  return String(Math.round(value * 1000000) / 1000000);
}

function percent(value, total) {
  return `${cssNumber((value / total) * 100)}%`;
}

function safeId(value) {
  return String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '-') || 'default';
}

function sizeFor(kind) {
  return itemSize(kind) ?? defaultMinimi;
}

function minimiArt(body, hair, accent, variant) {
  const hairShape = variant === 1
    ? '<path d="M27 38C24 13 38 7 51 8c18 0 27 13 23 34l-7-8-3-15c-10 9-22 13-37 12Z" fill="' + hair + '" stroke="#765f67" stroke-width="1.5" stroke-linejoin="round"/>'
    : variant === 2
      ? '<path d="M28 34 25 19l10 5L39 10l9 9 10-11 4 12 12-4-5 18c-13-2-25-7-32-20Z" fill="' + hair + '" stroke="#59566f" stroke-width="1.5" stroke-linejoin="round"/>'
      : variant === 3
        ? '<path d="M27 39C24 12 39 6 52 8c17 2 25 16 21 36l-8-5-4-17c-9 9-20 13-34 12Z" fill="' + hair + '" stroke="#66728e" stroke-width="1.5" stroke-linejoin="round"/><path d="M29 35v25M72 34v26" stroke="' + hair + '" stroke-width="7" stroke-linecap="round"/>'
        : '<path d="M27 35C26 12 40 7 53 8c15 1 23 12 21 29-8-2-14-8-17-15-8 9-18 13-30 13Z" fill="' + hair + '" stroke="#765f67" stroke-width="1.5" stroke-linejoin="round"/>';
  const accessory = variant === 2
    ? '<circle cx="72" cy="19" r="5" fill="' + accent + '" stroke="#fff" stroke-width="2"/>'
    : variant === 3
      ? '<path d="m75 12 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="' + accent + '" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>'
      : '';
  return `<ellipse cx="50" cy="95" rx="25" ry="4" fill="#b9a8b4" opacity=".35"/>
  <path d="M39 82v11M61 82v11" stroke="#8b7180" stroke-width="8" stroke-linecap="round"/>
  <path d="M32 57 21 69M68 57l11 12" stroke="${body}" stroke-width="9" stroke-linecap="round"/>
  <rect x="28" y="50" width="44" height="35" rx="15" fill="${body}" stroke="#8b7180" stroke-width="1.5"/>
  <circle cx="50" cy="35" r="23" fill="#f8d8bf" stroke="#b98f82" stroke-width="1.5"/>
  ${hairShape}
  <circle cx="41" cy="37" r="2.2" fill="#51434d"/><circle cx="59" cy="37" r="2.2" fill="#51434d"/>
  <circle cx="35" cy="44" r="3" fill="#f2b6b6" opacity=".65"/><circle cx="65" cy="44" r="3" fill="#f2b6b6" opacity=".65"/>
  <path d="M46 45q4 4 8 0" fill="none" stroke="#a66f73" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M42 61h16" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
  ${accessory}`;
}

function artwork(kind) {
  switch (kind) {
    case 'bed':
      return `<ellipse cx="50" cy="94" rx="43" ry="4" fill="#c9b4aa" opacity=".35"/>
      <rect x="8" y="18" width="84" height="70" rx="8" fill="#c89e8e" stroke="#a77e72" stroke-width="2"/>
      <rect x="12" y="25" width="76" height="54" rx="6" fill="#fff9f3"/>
      <rect x="15" y="28" width="25" height="18" rx="6" fill="#f6d8df" stroke="#d9aebd" stroke-width="1.5"/>
      <path d="M43 28h42v50H43Z" fill="#cde4f6"/>
      <path d="M43 46c12-8 25 8 42 0v32H43Z" fill="#a9cfee"/>
      <path d="M48 51c9-4 18 4 29 0" fill="none" stroke="#e5f4fc" stroke-width="2" stroke-linecap="round"/>
      <rect x="12" y="78" width="7" height="14" rx="2" fill="#a77e72"/><rect x="81" y="78" width="7" height="14" rx="2" fill="#a77e72"/>`;
    case 'sofa':
      return `<ellipse cx="50" cy="94" rx="42" ry="4" fill="#b7a8b4" opacity=".35"/>
      <rect x="12" y="22" width="76" height="52" rx="15" fill="#c9b9e8" stroke="#9c87bd" stroke-width="2"/>
      <rect x="18" y="40" width="64" height="30" rx="10" fill="#ded2f2"/>
      <rect x="8" y="48" width="17" height="30" rx="8" fill="#b7a2dc" stroke="#9c87bd" stroke-width="2"/>
      <rect x="75" y="48" width="17" height="30" rx="8" fill="#b7a2dc" stroke="#9c87bd" stroke-width="2"/>
      <rect x="20" y="50" width="60" height="19" rx="7" fill="#eee6f8"/>
      <path d="M50 43v17" stroke="#b7a2dc" stroke-width="1.5"/>
      <circle cx="35" cy="51" r="2" fill="#b7a2dc"/><circle cx="65" cy="51" r="2" fill="#b7a2dc"/>
      <path d="M20 76v12M80 76v12" stroke="#8f7aa9" stroke-width="5" stroke-linecap="round"/>`;
    case 'desk':
      return `<ellipse cx="50" cy="94" rx="40" ry="4" fill="#b7a8a0" opacity=".3"/>
      <path d="M17 42v48M83 42v48" stroke="#a87e68" stroke-width="7" stroke-linecap="round"/>
      <rect x="10" y="30" width="80" height="12" rx="4" fill="#d5a886" stroke="#a87e68" stroke-width="2"/>
      <rect x="55" y="48" width="27" height="25" rx="3" fill="#edc9a9" stroke="#a87e68" stroke-width="1.5"/>
      <path d="M61 56h15M61 63h15" stroke="#b98e73" stroke-width="2" stroke-linecap="round"/>
      <rect x="20" y="27" width="25" height="7" rx="2" fill="#b9dff2" transform="rotate(-8 20 27)"/>
      <path d="M25 25v-12" stroke="#8c7aa9" stroke-width="2"/><circle cx="25" cy="11" r="3" fill="#f2c9d8"/>`;
    case 'chair':
      return `<ellipse cx="50" cy="95" rx="25" ry="4" fill="#b7a8b4" opacity=".3"/>
      <rect x="25" y="10" width="50" height="40" rx="13" fill="#f2c9d8" stroke="#c794aa" stroke-width="2"/>
      <rect x="31" y="17" width="38" height="25" rx="9" fill="#fbe4ec"/>
      <rect x="18" y="50" width="64" height="17" rx="7" fill="#e9b5ca" stroke="#c794aa" stroke-width="2"/>
      <path d="M27 66v25M73 66v25M27 80h46" stroke="#a87e91" stroke-width="5" stroke-linecap="round"/>
      <circle cx="50" cy="27" r="4" fill="#fff3f7"/>`;
    case 'bookshelf':
      return `<ellipse cx="50" cy="96" rx="32" ry="3" fill="#b7a8a0" opacity=".3"/>
      <rect x="12" y="5" width="76" height="88" rx="5" fill="#c99e7e" stroke="#9e765e" stroke-width="2"/>
      <rect x="18" y="11" width="64" height="76" fill="#f5dfc5"/>
      <path d="M18 35h64M18 59h64M18 83h64" stroke="#a87e68" stroke-width="4"/>
      <rect x="23" y="17" width="8" height="18" rx="1" fill="#e9a9bb"/><rect x="33" y="14" width="9" height="21" rx="1" fill="#a9cfee"/><rect x="44" y="19" width="7" height="16" rx="1" fill="#f2d58e"/><rect x="53" y="15" width="10" height="20" rx="1" fill="#b9dfc8"/>
      <rect x="25" y="42" width="9" height="17" rx="1" fill="#b9c8ef"/><rect x="36" y="39" width="8" height="20" rx="1" fill="#f2c9d8"/><rect x="46" y="44" width="12" height="15" rx="1" fill="#f2d58e"/>
      <rect x="23" y="66" width="12" height="17" rx="1" fill="#a9cfee"/><rect x="37" y="63" width="8" height="20" rx="1" fill="#e9a9bb"/><rect x="47" y="68" width="9" height="15" rx="1" fill="#b9dfc8"/>
      <circle cx="68" cy="73" r="7" fill="#f6d8df"/><path d="M68 80v7" stroke="#8caf91" stroke-width="2"/>`;
    case 'tv':
      return `<ellipse cx="50" cy="95" rx="37" ry="4" fill="#a8b4c4" opacity=".3"/>
      <path d="M35 14 25 5M65 14l10-9" stroke="#8796aa" stroke-width="3" stroke-linecap="round"/>
      <rect x="8" y="14" width="84" height="58" rx="10" fill="#9fb2c8" stroke="#71869e" stroke-width="2"/>
      <rect x="14" y="20" width="65" height="43" rx="6" fill="#d9f0f7"/>
      <circle cx="34" cy="35" r="8" fill="#f7d58e"/><path d="M17 55q17-20 32-5t31-2v15H17Z" fill="#b9dfc8"/>
      <circle cx="86" cy="29" r="3" fill="#f2c9d8"/><circle cx="86" cy="40" r="3" fill="#f7e4a8"/>
      <path d="M50 72v12M32 88h36" stroke="#71869e" stroke-width="5" stroke-linecap="round"/>`;
    case 'computer':
      return `<ellipse cx="50" cy="95" rx="38" ry="4" fill="#a8b4c4" opacity=".3"/>
      <rect x="12" y="8" width="76" height="50" rx="8" fill="#b8c7dc" stroke="#8295ad" stroke-width="2"/>
      <rect x="18" y="14" width="64" height="38" rx="4" fill="#e3f5fb"/>
      <path d="M25 25h25M25 32h38M25 39h18" stroke="#a9cfee" stroke-width="3" stroke-linecap="round"/>
      <circle cx="69" cy="24" r="5" fill="#f2c9d8"/>
      <path d="M50 58v14M35 76h30" stroke="#8295ad" stroke-width="5" stroke-linecap="round"/>
      <rect x="18" y="79" width="52" height="10" rx="4" fill="#e7edf5" stroke="#8295ad" stroke-width="1.5"/>
      <path d="M25 84h38" stroke="#b8c7dc" stroke-width="2" stroke-dasharray="3 3"/>
      <ellipse cx="82" cy="84" rx="7" ry="5" fill="#f2c9d8" stroke="#c794aa" stroke-width="1.5"/>`;
    case 'lamp':
      return `<ellipse cx="50" cy="94" rx="20" ry="4" fill="#c9b68e" opacity=".3"/>
      <ellipse cx="50" cy="40" rx="24" ry="18" fill="#fff2b8" opacity=".35"/>
      <path d="M50 45v43" stroke="#a88d68" stroke-width="5" stroke-linecap="round"/>
      <path d="M28 12h44l10 30H18Z" fill="#f7df9d" stroke="#c5a66c" stroke-width="2" stroke-linejoin="round"/>
      <path d="M25 42h50" stroke="#fff6cf" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="50" cy="88" rx="20" ry="7" fill="#d8b986" stroke="#a88d68" stroke-width="2"/>
      <path d="M35 82h30" stroke="#f7df9d" stroke-width="2" stroke-linecap="round"/>`;
    case 'plant':
      return `<ellipse cx="50" cy="95" rx="25" ry="4" fill="#a8b4a0" opacity=".3"/>
      <path d="M50 68V28M50 52 32 35M50 58l20-20" stroke="#7fa47f" stroke-width="3" stroke-linecap="round"/>
      <path d="M49 40C28 42 20 28 25 18c15 0 25 8 24 22Z" fill="#a9d9b5" stroke="#7fa47f" stroke-width="1.5"/>
      <path d="M51 50C52 28 65 18 78 22c0 15-10 25-27 28Z" fill="#8fc9a4" stroke="#7fa47f" stroke-width="1.5"/>
      <path d="M48 62C30 62 22 52 25 42c14-2 24 6 23 20Z" fill="#c2e6c9" stroke="#7fa47f" stroke-width="1.5"/>
      <path d="M37 68h26l-4 25H41Z" fill="#e9b18f" stroke="#b97f68" stroke-width="2" stroke-linejoin="round"/>
      <rect x="34" y="65" width="32" height="9" rx="4" fill="#f2c9a8" stroke="#b97f68" stroke-width="2"/>
      <circle cx="30" cy="20" r="4" fill="#f2c9d8"/><circle cx="76" cy="22" r="4" fill="#f7df9d"/>`;
    case 'teddy':
      return `<ellipse cx="50" cy="95" rx="27" ry="4" fill="#b7a8a0" opacity=".3"/>
      <circle cx="28" cy="22" r="12" fill="#d8ae8e" stroke="#a87e68" stroke-width="2"/><circle cx="72" cy="22" r="12" fill="#d8ae8e" stroke="#a87e68" stroke-width="2"/>
      <circle cx="28" cy="22" r="6" fill="#f2c9b8"/><circle cx="72" cy="22" r="6" fill="#f2c9b8"/>
      <ellipse cx="50" cy="68" rx="24" ry="27" fill="#d8ae8e" stroke="#a87e68" stroke-width="2"/>
      <circle cx="50" cy="35" r="25" fill="#e5bfa0" stroke="#a87e68" stroke-width="2"/>
      <ellipse cx="50" cy="42" rx="12" ry="9" fill="#f7dfc9"/>
      <circle cx="40" cy="32" r="2.5" fill="#5f4b4b"/><circle cx="60" cy="32" r="2.5" fill="#5f4b4b"/>
      <path d="M47 39q3-3 6 0-1 4-3 4t-3-4Z" fill="#8c6564"/><path d="M50 43v4M50 47q-5 5-9 0M50 47q5 5 9 0" fill="none" stroke="#8c6564" stroke-width="1.5" stroke-linecap="round"/>
      <ellipse cx="25" cy="65" rx="9" ry="15" fill="#d8ae8e" stroke="#a87e68" stroke-width="2" transform="rotate(25 25 65)"/>
      <ellipse cx="75" cy="65" rx="9" ry="15" fill="#d8ae8e" stroke="#a87e68" stroke-width="2" transform="rotate(-25 75 65)"/>
      <ellipse cx="37" cy="88" rx="10" ry="7" fill="#e5bfa0" stroke="#a87e68" stroke-width="2"/><ellipse cx="63" cy="88" rx="10" ry="7" fill="#e5bfa0" stroke="#a87e68" stroke-width="2"/>
      <path d="M42 62h16" stroke="#f2c9d8" stroke-width="4" stroke-linecap="round"/>`;
    case 'rug':
      return `<ellipse cx="50" cy="55" rx="48" ry="40" fill="#d7c4e8" stroke="#b39ccc" stroke-width="2"/>
      <ellipse cx="50" cy="55" rx="39" ry="30" fill="#eee5f7" stroke="#c9b5df" stroke-width="2" stroke-dasharray="4 3"/>
      <path d="M25 55h50M50 30v50" stroke="#d7c4e8" stroke-width="3" stroke-linecap="round"/>
      <circle cx="50" cy="55" r="8" fill="#f7df9d" stroke="#d3b76f" stroke-width="1.5"/>
      <path d="M10 48v14M90 48v14" stroke="#b39ccc" stroke-width="2" stroke-linecap="round"/>`;
    case 'window':
      return `<rect x="8" y="6" width="84" height="80" rx="5" fill="#f7f1e8" stroke="#b9a58f" stroke-width="3"/>
      <rect x="15" y="13" width="70" height="60" fill="#d9f0f7"/>
      <circle cx="68" cy="27" r="9" fill="#f7df9d"/>
      <path d="M17 50q12-17 25 0t25 0v23H17Z" fill="#c2e6c9"/>
      <path d="M50 13v60M15 43h70" stroke="#f7f1e8" stroke-width="5"/>
      <path d="M8 6C18 25 18 50 8 80M92 6C82 25 82 50 92 80" fill="none" stroke="#e9b5ca" stroke-width="7" stroke-linecap="round"/>
      <rect x="4" y="80" width="92" height="7" rx="3" fill="#d5bda4" stroke="#b9a58f" stroke-width="1.5"/>`;
    case 'minimi-1':
      return minimiArt('#b9dfc8', '#8c6f62', '#f2c9d8', 0);
    case 'minimi-2':
      return minimiArt('#f2c9d8', '#b77f91', '#f7df9d', 1);
    case 'minimi-3':
      return minimiArt('#c9b9e8', '#59566f', '#a9cfee', 2);
    case 'minimi-4':
      return minimiArt('#f7df9d', '#8fa9d6', '#f2c9d8', 3);
    default:
      return `<rect x="15" y="15" width="70" height="70" rx="18" fill="#eee5f7" stroke="#b39ccc" stroke-width="3"/><circle cx="50" cy="43" r="12" fill="#f2c9d8"/><path d="M30 70q20-18 40 0" fill="none" stroke="#b39ccc" stroke-width="4" stroke-linecap="round"/>`;
  }
}

export function artSvg(kind, w, h) {
  const size = sizeFor(kind);
  const width = dimension(w, size.w);
  const height = dimension(h, size.h);
  const key = String(kind ?? '');
  return `<svg width="100%" height="100%" viewBox="0 0 ${cssNumber(width)} ${cssNumber(height)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" style="display:block"><g transform="scale(${cssNumber(width / 100)} ${cssNumber(height / 100)})">${artwork(key)}</g></svg>`;
}

function wallPattern(id, theme) {
  if (theme.type === 'dots') {
    return `<pattern id="${id}" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="3" fill="${theme.pattern}"/><circle cx="27" cy="27" r="2" fill="${theme.accent}" opacity=".65"/></pattern>`;
  }
  if (theme.type === 'stripes') {
    return `<pattern id="${id}" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(25)"><rect width="12" height="30" fill="${theme.pattern}"/><path d="M20 0v30" stroke="${theme.accent}" stroke-width="2" opacity=".55"/></pattern>`;
  }
  if (theme.type === 'grid') {
    return `<pattern id="${id}" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 0h32v32" fill="none" stroke="${theme.pattern}" stroke-width="2"/><circle cx="16" cy="16" r="2" fill="${theme.accent}"/></pattern>`;
  }
  return `<pattern id="${id}" width="48" height="48" patternUnits="userSpaceOnUse"><path d="m12 5 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="${theme.pattern}"/><circle cx="36" cy="34" r="3" fill="${theme.accent}" opacity=".7"/></pattern>`;
}

function floorPattern(id, theme) {
  if (theme.type === 'planks') {
    return `<pattern id="${id}" width="90" height="36" patternUnits="userSpaceOnUse"><path d="M0 0h90M0 18h90M45 0v18M0 18v18" fill="none" stroke="${theme.pattern}" stroke-width="2"/><path d="M8 8h25M53 27h25" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" opacity=".7"/></pattern>`;
  }
  if (theme.type === 'cream') {
    return `<pattern id="${id}" width="72" height="28" patternUnits="userSpaceOnUse"><path d="M0 0h72M0 14h72M36 0v14M0 14v14" fill="none" stroke="${theme.pattern}" stroke-width="1.5"/><path d="M8 7h18M44 21h18" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round"/></pattern>`;
  }
  if (theme.type === 'tiles') {
    return `<pattern id="${id}" width="54" height="54" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="52" height="52" fill="none" stroke="${theme.pattern}" stroke-width="2"/><path d="M27 1v52M1 27h52" stroke="${theme.accent}" stroke-width="1" opacity=".8"/></pattern>`;
  }
  return `<pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2" fill="${theme.pattern}"/><path d="m18 14 3 3-3 3-3-3Z" fill="${theme.accent}"/></pattern>`;
}

export function backgroundSvg(wall, floor) {
  const wallId = String(wall ?? 'wall-1');
  const floorId = String(floor ?? 'floor-1');
  const wallTheme = wallThemes.get(wallId) ?? wallThemes.get('wall-1');
  const floorTheme = floorThemes.get(floorId) ?? floorThemes.get('floor-1');
  const wallPatternId = `room-wall-${safeId(wallId)}`;
  const floorPatternId = `room-floor-${safeId(floorId)}`;
  return `<svg width="100%" height="100%" viewBox="0 0 540 270" preserveAspectRatio="none" aria-hidden="true" focusable="false" style="display:block" data-wall="${escapeHtml(wallId)}" data-floor="${escapeHtml(floorId)}"><defs>${wallPattern(wallPatternId, wallTheme)}${floorPattern(floorPatternId, floorTheme)}</defs><rect width="540" height="270" fill="${wallTheme.base}"/><rect width="540" height="190" fill="url(#${wallPatternId})"/><path d="M0 176h540" stroke="${wallTheme.accent}" stroke-width="3" opacity=".65"/><rect y="179" width="540" height="11" fill="${wallTheme.trim}"/><rect y="190" width="540" height="80" fill="${floorTheme.base}"/><rect y="190" width="540" height="80" fill="url(#${floorPatternId})"/><path d="M0 190h540" stroke="${floorTheme.pattern}" stroke-width="2"/><path d="M0 202h540" stroke="#fff" stroke-width="2" opacity=".35"/></svg>`;
}

function geometryFor(item) {
  const size = sizeFor(item?.kind);
  const width = dimension(size.w, defaultMinimi.w);
  const height = dimension(size.h, defaultMinimi.h);
  return {
    x: clamp(numberOr(item?.x, 0), 0, ROOM_WIDTH - width),
    y: clamp(numberOr(item?.y, 0), 0, ROOM_HEIGHT - height),
    w: width,
    h: height,
  };
}

function overlaps(first, second) {
  return first.x < second.x + second.w && first.x + first.w > second.x && first.y < second.y + second.h && first.y + first.h > second.y;
}

function visitorGeometry(visitor, index, visitors, occupied) {
  const size = sizeFor(visitor?.kind);
  const width = dimension(size.w, defaultMinimi.w);
  const height = dimension(size.h, defaultMinimi.h);
  const count = Math.max(visitors.length, 1);
  const slot = ROOM_WIDTH / count;
  const baseX = clamp(slot * index + (slot - width) / 2, 0, ROOM_WIDTH - width);
  const baseY = ROOM_HEIGHT - height - 6;
  const candidates = [];
  for (let row = 0; row < 3; row += 1) {
    const y = clamp(baseY - row * (height + 8), 0, ROOM_HEIGHT - height);
    for (const offset of [0, -slot / 2, slot / 2, -slot, slot]) {
      candidates.push({ x: clamp(baseX + offset, 0, ROOM_WIDTH - width), y, w: width, h: height });
    }
  }
  return candidates.find((candidate) => !occupied.some((other) => overlaps(candidate, other))) ?? candidates[0];
}

function itemMarkup(item, index, editor, selected) {
  const kind = String(item?.kind ?? '');
  const geometry = geometryFor(item);
  const flipped = item?.flip === true;
  const isSelected = Boolean(editor) && selected === index;
  const style = `position:absolute;left:${percent(geometry.x, ROOM_WIDTH)};top:${percent(geometry.y, ROOM_HEIGHT)};width:${percent(geometry.w, ROOM_WIDTH)};height:${percent(geometry.h, ROOM_HEIGHT)};z-index:${index + 1}${isSelected ? ';outline:2px solid #9b82b5;outline-offset:2px' : ''}`;
  return `<div class="room-item${isSelected ? ' room-item--selected' : ''}" data-item="${index}" data-kind="${escapeHtml(kind)}"${flipped ? ' data-flip="1"' : ''}${isSelected ? ' data-selected="1"' : ''} style="${style}">${artSvg(kind, geometry.w, geometry.h)}</div>`;
}

function messageMarkup(message, items) {
  if (!message) return '';
  const minimiIndex = items.findIndex((item) => minimiKinds.has(String(item?.kind ?? '')));
  const minimi = minimiIndex >= 0 ? geometryFor(items[minimiIndex]) : { x: 246, y: 90, w: 48, h: 68 };
  const width = 240;
  const height = 54;
  const x = clamp(minimi.x + (minimi.w - width) / 2, 0, ROOM_WIDTH - width);
  const above = minimi.y - height - 8;
  const below = minimi.y + minimi.h + 8;
  const y = clamp(above >= 0 ? above : below, 0, ROOM_HEIGHT - height);
  const style = `position:absolute;left:${percent(x, ROOM_WIDTH)};top:${percent(y, ROOM_HEIGHT)};width:${percent(width, ROOM_WIDTH)};height:${percent(height, ROOM_HEIGHT)};z-index:${items.length + 10};box-sizing:border-box;padding:6px 10px;border:2px solid #e7c9d4;border-radius:14px;background:#fffafc;color:#6f5964;font-size:11px;line-height:1.25;overflow-wrap:anywhere;overflow:hidden`;
  return `<div class="room-message" data-message style="${style}">${escapeHtml(message)}</div>`;
}

export function roomMarkup(room, options = {}) {
  const data = room && typeof room === 'object' ? room : {};
  const settings = options && typeof options === 'object' ? options : {};
  const items = Array.isArray(data.items) ? data.items : [];
  const visitors = Array.isArray(settings.visitors) ? settings.visitors : Array.isArray(data.visitors) ? data.visitors : [];
  const owner = String(data.owner ?? '');
  const wall = String(data.wall ?? 'wall-1');
  const floor = String(data.floor ?? 'floor-1');
  const message = String(data.message ?? '');
  const occupied = items.map((item) => geometryFor(item));
  const visitorMarkup = visitors.map((visitor, index) => {
    const kind = String(visitor?.kind ?? 'minimi-1');
    const username = String(visitor?.username ?? '');
    const nickname = String(visitor?.nickname ?? username);
    const geometry = visitorGeometry(visitor, index, visitors, occupied);
    occupied.push(geometry);
    const flipped = visitor?.flip === true;
    const zIndex = items.length + index + 1;
    const style = `position:absolute;left:${percent(geometry.x, ROOM_WIDTH)};top:${percent(geometry.y, ROOM_HEIGHT)};width:${percent(geometry.w, ROOM_WIDTH)};height:${percent(geometry.h, ROOM_HEIGHT)};z-index:${zIndex}`;
    return `<div class="room-item room-visitor" data-visitor="${escapeHtml(username)}" data-kind="${escapeHtml(kind)}"${flipped ? ' data-flip="1"' : ''} style="${style}">${artSvg(kind, geometry.w, geometry.h)}<span class="room-visitor-name" style="position:absolute;left:0;right:0;bottom:2px;padding:1px 3px;box-sizing:border-box;border-radius:7px;background:rgba(255,255,255,.88);color:#6f5964;font-size:10px;line-height:14px;text-align:center;overflow-wrap:anywhere;pointer-events:none">${escapeHtml(nickname)}</span></div>`;
  }).join('');
  const stageClass = `room-stage${settings.editor ? ' room-stage--editor' : ''}`;
  return `<div class="${stageClass}" data-room="${escapeHtml(owner)}" style="position:relative;width:100%;aspect-ratio:2/1;overflow:hidden;isolation:isolate;background:#f7f2ee">
  <div class="room-background" style="position:absolute;inset:0;z-index:0">${backgroundSvg(wall, floor)}</div>
  ${items.map((item, index) => itemMarkup(item, index, settings.editor, settings.selected)).join('')}
  ${messageMarkup(message, items)}
  ${visitorMarkup}
</div>`;
}
