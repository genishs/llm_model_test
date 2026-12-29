import { artDefs, itemSvg } from './roomArt.js';
import { catalog as defaultCatalog, itemSize, minimiByKind } from '../miniroomCatalog.js';
import { escapeHtml, layout } from './shared.js';

function wallMarkup(id) {
  if (id === 'wall-2') {
    return `<rect width="540" height="174" fill="#f8dce5"/><path d="M0 24h540M0 62h540M0 100h540M0 138h540" stroke="#efb9ca" stroke-width="10" opacity=".55"/><path d="M0 29h540M0 67h540M0 105h540M0 143h540" stroke="#fff4f7" stroke-width="3" opacity=".8"/>`;
  }
  if (id === 'wall-3') {
    return `<rect width="540" height="174" fill="#dceff7"/><g fill="#fff" opacity=".78"><path d="M28 43c8-18 31-17 38 0 17-8 34 5 27 20H25c-10-4-8-17 3-20Z"/><path d="M302 65c7-15 27-14 33 0 15-7 30 4 24 17H298c-9-3-7-15 4-17Z"/><path d="M446 27c6-13 24-12 29 0 13-6 26 4 21 15H442c-8-3-6-13 4-15Z"/></g><circle cx="177" cy="35" r="3" fill="#fff" opacity=".8"/><circle cx="390" cy="132" r="4" fill="#fff" opacity=".7"/>`;
  }
  if (id === 'wall-4') {
    return `<rect width="540" height="174" fill="#ddf0e7"/><path d="M0 34h540M0 68h540M0 102h540M0 136h540M54 0v174M108 0v174M162 0v174M216 0v174M270 0v174M324 0v174M378 0v174M432 0v174M486 0v174" stroke="#b9ddce" stroke-width="2" opacity=".7"/><path d="M0 35h540M0 69h540M0 103h540M0 137h540" stroke="#f5fff9" stroke-width="2" opacity=".8"/>`;
  }
  return `<rect width="540" height="174" fill="#fff5df"/><g fill="#ead6aa" opacity=".65"><circle cx="34" cy="28" r="3"/><circle cx="92" cy="57" r="3"/><circle cx="154" cy="25" r="3"/><circle cx="218" cy="69" r="3"/><circle cx="282" cy="32" r="3"/><circle cx="346" cy="58" r="3"/><circle cx="410" cy="25" r="3"/><circle cx="474" cy="67" r="3"/><circle cx="518" cy="35" r="3"/><circle cx="62" cy="125" r="3"/><circle cx="126" cy="151" r="3"/><circle cx="190" cy="119" r="3"/><circle cx="254" cy="151" r="3"/><circle cx="318" cy="119" r="3"/><circle cx="382" cy="151" r="3"/><circle cx="446" cy="119" r="3"/><circle cx="510" cy="151" r="3"/></g>`;
}

function floorMarkup(id) {
  if (id === 'floor-2') {
    return `<rect y="174" width="540" height="96" fill="#f3d6df"/><path d="M0 174h540M0 222h540M45 174v48M135 174v48M225 174v48M315 174v48M405 174v48M495 174v48M0 198h45M90 198h45M180 198h45M270 198h45M360 198h45M450 198h45M540 198h45M45 222h45M135 222h45M225 222h45M315 222h45M405 222h45M495 222h45M0 246h45M90 246h45M180 246h45M270 246h45M360 246h45M450 246h45M540 246h45" stroke="#fff1f5" stroke-width="3" opacity=".85"/>`;
  }
  if (id === 'floor-3') {
    return `<rect y="174" width="540" height="96" fill="#d9eee5"/><path d="M0 174h540M0 222h540M0 270h540M60 174v96M120 174v96M180 174v96M240 174v96M300 174v96M360 174v96M420 174v96M480 174v96M540 174v96" stroke="#b7daca" stroke-width="2"/><path d="M0 176h540M0 224h540" stroke="#f4fff9" stroke-width="3" opacity=".8"/>`;
  }
  if (id === 'floor-4') {
    return `<rect y="174" width="540" height="96" fill="#eee2cf"/><path d="M0 194h540M0 224h540M0 254h540" stroke="#ddceb5" stroke-width="3"/><path d="M40 174v20M160 194v30M280 174v20M400 194v30M500 224v46M100 224v46M220 224v46M340 224v46M460 224v46" stroke="#f8f1e5" stroke-width="3" opacity=".8"/>`;
  }
  return `<rect y="174" width="540" height="96" fill="#e5c39e"/><path d="M0 174h540M0 198h540M0 222h540M0 246h540M0 270h540" stroke="#c99e76" stroke-width="2"/><path d="M72 174v24M216 174v24M360 174v24M504 174v24M144 198v24M288 198v24M432 198v24M72 222v24M216 222v24M360 222v24M504 222v24M144 246v24M288 246v24M432 246v24" stroke="#f2d7b8" stroke-width="2" opacity=".8"/>`;
}

function itemMarkup(item, index, selectedIndex) {
  const size = itemSize(item?.kind);
  if (!size) return '';
  const selected = index === selectedIndex;
  const transform = item.flip ? ` transform="translate(${size.w} 0) scale(-1 1)"` : '';
  return `<svg class="room-item" data-item="${index}" data-kind="${escapeHtml(item.kind)}"${item.flip ? ' data-flip="1"' : ''}${selected ? ' data-selected="1"' : ''} x="${item.x}" y="${item.y}" width="${size.w}" height="${size.h}" viewBox="0 0 ${size.w} ${size.h}"><g${transform}><use href="#art-${escapeHtml(item.kind)}" width="${size.w}" height="${size.h}"></use></g>${selected ? `<rect x="1" y="1" width="${size.w - 2}" height="${size.h - 2}" rx="3" fill="none" stroke="#e58b3f" stroke-width="2" stroke-dasharray="4 3" pointer-events="none"/>` : ''}</svg>`;
}

function messageMarkup(room) {
  const message = String(room.message ?? '');
  let bubble = '';
  if (message) {
    const minimi = [...room.items].reverse().find((item) => minimiByKind.has(item.kind));
    const size = itemSize(minimi?.kind) ?? { w: 44, h: 64 };
    const x = minimi ? minimi.x : 248;
    const y = minimi ? minimi.y : 103;
    const length = Array.from(message).length;
    const width = Math.min(300, Math.max(82, length * 14 + 24));
    const height = 34;
    const bubbleX = Math.max(4, Math.min(540 - width - 4, x + size.w / 2 - width / 2));
    const bubbleY = Math.max(4, Math.min(270 - height - 4, y >= 48 ? y - height - 7 : y + size.h + 7));
    const textLength = length > 18 ? ` textLength="${width - 16}" lengthAdjust="spacingAndGlyphs"` : '';
    bubble = `<rect x="${bubbleX}" y="${bubbleY}" width="${width}" height="${height}" rx="9" fill="#fff" stroke="#d99aaf" stroke-width="2"/><path d="M${bubbleX + width / 2 - 6} ${bubbleY + height}l6 7 6-7" fill="#fff" stroke="#d99aaf" stroke-width="2" stroke-linejoin="round"/><text x="${bubbleX + width / 2}" y="${bubbleY + 22}" text-anchor="middle" font-size="12" fill="#66515b"${textLength}>${escapeHtml(message)}</text>`;
  }
  return `<g data-message="${escapeHtml(message)}">${bubble}</g>`;
}

function visitorMarkup(visitors) {
  if (!Array.isArray(visitors) || !visitors.length) return '';
  const spacing = 66;
  const start = Math.max(8, (540 - visitors.length * spacing) / 2);
  return visitors.map((visitor, index) => {
    const size = itemSize(visitor.kind) ?? { w: 44, h: 64 };
    const x = start + index * spacing;
    const y = 192;
    return `<g class="room-visitor"><svg data-visitor="${escapeHtml(visitor.username)}" data-kind="${escapeHtml(visitor.kind)}" x="${x}" y="${y}" width="${size.w}" height="${size.h}" viewBox="0 0 ${size.w} ${size.h}"><use href="#art-${escapeHtml(visitor.kind)}" width="${size.w}" height="${size.h}"></use></svg><text x="${x + size.w / 2}" y="266" text-anchor="middle" font-size="10" fill="#5c707a">${escapeHtml(visitor.nickname)}</text></g>`;
  }).join('');
}

export function renderMiniRoom(room, { editor = false, selectedIndex = -1, showVisitors = true } = {}) {
  const items = Array.isArray(room.items) ? room.items : [];
  const rootClass = `mini-room${editor ? ' mini-room--editor' : ''}`;
  return `<svg class="${rootClass}" data-room="${escapeHtml(room.owner)}" data-version="${Number(room.version)}" data-wall="${escapeHtml(room.wall)}" data-floor="${escapeHtml(room.floor)}"${editor ? ' data-editor="1"' : ''} viewBox="0 0 540 270" width="540" height="270" role="img" aria-label="540 곱하기 270 미니룸">
  ${artDefs()}
  <g class="room-background" pointer-events="none">${wallMarkup(room.wall)}${floorMarkup(room.floor)}<path d="M0 174h540" stroke="#a98368" stroke-width="3"/></g>
  <g class="room-items">${items.map((item, index) => itemMarkup(item, index, selectedIndex)).join('')}</g>
  ${messageMarkup({ ...room, items })}
  ${showVisitors ? visitorMarkup(room.visitors) : ''}
</svg>`;
}

function paletteButtons(entries, attribute) {
  return entries.map((entry) => {
    const isItem = attribute === 'data-add';
    const kindAttribute = isItem && entry.kind.startsWith('minimi-') ? 'data-minimi' : attribute;
    const value = isItem ? entry.kind : entry.id;
    const label = entry.name;
    const art = isItem ? `<span class="palette-art">${itemSvg(value)}</span>` : '<span class="swatch" aria-hidden="true"></span>';
    return `<button class="palette-button" type="button" ${kindAttribute}="${escapeHtml(value)}">${art}<span>${escapeHtml(label)}</span></button>`;
  }).join('');
}

export function renderMiniroom({ currentUser, room, catalog = defaultCatalog }) {
  const ownerPath = `/hompy/${encodeURIComponent(currentUser.id)}?tab=home`;
  const content = `<main class="miniroom-editor" data-editor-root data-owner="${escapeHtml(currentUser.id)}">
  <header class="editor-header"><div><p class="editor-eyebrow">MY LITTLE WORLD</p><h1>미니룸 꾸미기</h1></div><a class="button" href="${ownerPath}">홈으로 돌아가기</a></header>
  <div class="editor-layout">
    <section class="editor-room-column" aria-label="방 편집">
      <div class="editor-room-frame">${renderMiniRoom(room, { editor: true, showVisitors: false })}</div>
      <p class="editor-status" data-status role="status">저장했습니다</p>
      <div class="editor-actions" aria-label="선택 항목 도구">
        <button class="button" type="button" data-act="front">앞으로</button>
        <button class="button" type="button" data-act="back">뒤로</button>
        <button class="button" type="button" data-act="flip">좌우 뒤집기</button>
        <button class="button" type="button" data-act="remove">빼기</button>
        <button class="button" type="button" data-act="undo">되돌리기</button>
        <button class="button" type="button" data-act="redo">다시 실행</button>
      </div>
      <div class="editor-save-row"><button class="button button--primary" type="button" data-act="save">저장</button><button class="button" type="button" data-act="cancel">취소</button><span class="editor-hint">항목을 골라 드래그하고, 빈 곳을 누르면 선택을 해제합니다.</span></div>
      <label class="message-field">한마디<input type="text" name="message" data-message-input maxlength="40" autocomplete="off" value="${escapeHtml(room.message)}" placeholder="방에 남길 말을 적어 주세요"></label>
    </section>
    <aside class="editor-palette" aria-label="장식 카탈로그">
      <section><h2>벽지</h2><div class="palette-grid palette-grid--small">${paletteButtons(catalog.walls, 'data-wall')}</div></section>
      <section><h2>바닥</h2><div class="palette-grid palette-grid--small">${paletteButtons(catalog.floors, 'data-floor')}</div></section>
      <section><h2>가구</h2><div class="palette-grid">${paletteButtons(catalog.furniture, 'data-add')}</div></section>
      <section><h2>미니미</h2><div class="palette-grid palette-grid--small">${paletteButtons(catalog.minimis, 'data-add')}</div></section>
    </aside>
  </div>
</main>`;
  return layout({ title: '미니룸 꾸미기', bodyClass: 'miniroom-page', content, scripts: ['/miniroom.js'] });
}
