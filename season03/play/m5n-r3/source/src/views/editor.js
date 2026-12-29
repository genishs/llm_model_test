import { escapeHtml, layout } from './shared.js';
import { roomMarkup, artSvg, backgroundSvg } from './room.js';
import { miniroomCatalog } from '../miniroom.js';

function catalogButton(attribute, value, name, entry, extra = '') {
  return `<button class="editor-choice" type="button" ${attribute}="${escapeHtml(value)}"${extra}>${entry ? `<span class="editor-choice-art">${artSvg(entry.kind, entry.w, entry.h)}</span>` : ''}<span class="editor-choice-name">${escapeHtml(name)}</span></button>`;
}

function artTemplates(entries) {
  return entries.map((entry) => `<template data-art-kind="${escapeHtml(entry.kind)}">${artSvg(entry.kind, entry.w, entry.h)}</template>`).join('');
}

function backgroundTemplates(catalog, room) {
  const wall = String(room?.wall ?? 'wall-1');
  const floor = String(room?.floor ?? 'floor-1');
  const walls = Array.isArray(catalog.walls) ? catalog.walls : [];
  const floors = Array.isArray(catalog.floors) ? catalog.floors : [];
  return [
    ...walls.map((entry) => `<template data-background-wall="${escapeHtml(entry.id)}">${backgroundSvg(entry.id, floor)}</template>`),
    ...floors.map((entry) => `<template data-background-floor="${escapeHtml(entry.id)}">${backgroundSvg(wall, entry.id)}</template>`),
  ].join('');
}

export function renderEditor({ currentUser, room, catalog = miniroomCatalog }) {
  const ownerId = String(room?.owner ?? currentUser?.id ?? '');
  const homeOwner = String(currentUser?.id ?? ownerId);
  const homeUrl = `/hompy/${encodeURIComponent(homeOwner)}?tab=home`;
  const nickname = String(currentUser?.nickname ?? ownerId);
  const furniture = Array.isArray(catalog.furniture) ? catalog.furniture : [];
  const minimis = Array.isArray(catalog.minimis) ? catalog.minimis : [];
  const walls = Array.isArray(catalog.walls) ? catalog.walls : [];
  const floors = Array.isArray(catalog.floors) ? catalog.floors : [];
  const wallButtons = walls.map((entry) => catalogButton('data-wall', entry.id, entry.name)).join('');
  const floorButtons = floors.map((entry) => catalogButton('data-floor', entry.id, entry.name)).join('');
  const furnitureButtons = furniture.map((entry) => catalogButton('data-add', entry.kind, entry.name, entry)).join('');
  const minimiButtons = minimis.map((entry) => catalogButton('data-add', entry.kind, entry.name, entry, ` data-minimi="${escapeHtml(entry.kind)}"`)).join('');
  const content = `<main class="editor-app" data-owner='${escapeHtml(ownerId)}' data-state='${escapeHtml(JSON.stringify(room))}' data-catalog='${escapeHtml(JSON.stringify(catalog))}'>
  <header class="editor-header">
    <a class="editor-back" href="${homeUrl}">홈으로</a>
    <div class="editor-heading">
      <h1 class="editor-title">미니룸 꾸미기</h1>
      <p class="editor-subtitle">${escapeHtml(nickname)}님의 방을 꾸며 보세요</p>
    </div>
  </header>
  <div class="editor-workspace">
    <section class="editor-room-panel" aria-label="미니룸 편집">
      <div class="editor-room">${roomMarkup(room, { editor: true, selected: null })}</div>
      <div class="editor-message-panel">
        <label class="editor-message-label" for="editor-message">방 메시지</label>
        <input class="editor-message-input" type="text" id="editor-message" name="message" maxlength="40" value="${escapeHtml(room?.message ?? '')}">
      </div>
      <p class="editor-status" data-status role="status">저장했습니다</p>
      <div class="editor-controls" aria-label="방 편집 작업">
        <button class="editor-control editor-control--save" type="button" data-act="save">저장</button>
        <button class="editor-control" type="button" data-act="cancel">취소</button>
        <button class="editor-control" type="button" data-act="undo">되돌리기</button>
        <button class="editor-control" type="button" data-act="redo">다시 실행</button>
        <button class="editor-control" type="button" data-act="front">앞으로</button>
        <button class="editor-control" type="button" data-act="back">뒤로</button>
        <button class="editor-control" type="button" data-act="flip">좌우 뒤집기</button>
        <button class="editor-control" type="button" data-act="remove">빼기</button>
      </div>
    </section>
    <aside class="editor-catalog" aria-label="방 꾸미기 카탈로그">
      <section class="editor-catalog-section editor-walls">
        <h2 class="editor-catalog-title">벽지</h2>
        <div class="editor-choice-grid">${wallButtons}</div>
      </section>
      <section class="editor-catalog-section editor-floors">
        <h2 class="editor-catalog-title">바닥</h2>
        <div class="editor-choice-grid">${floorButtons}</div>
      </section>
      <section class="editor-catalog-section editor-furniture">
        <h2 class="editor-catalog-title">가구</h2>
        <div class="editor-choice-grid">${furnitureButtons}</div>
      </section>
      <section class="editor-catalog-section editor-minimis">
        <h2 class="editor-catalog-title">미니미</h2>
        <div class="editor-choice-grid">${minimiButtons}</div>
      </section>
    </aside>
  </div>
  <div class="editor-templates" hidden>
    ${artTemplates([...furniture, ...minimis])}
    ${backgroundTemplates(catalog, room)}
  </div>
</main>`;
  return layout({ title: '미니룸 꾸미기', bodyClass: 'editor-page', content });
}
