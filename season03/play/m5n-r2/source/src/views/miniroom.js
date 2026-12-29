import { escapeHtml, layout } from './shared.js';
import { furniture, minimis, walls, floors } from '../miniroom.js';
import { kindSvg } from '../../public/room-art.js';
import { renderRoom } from './room.js';

function choiceButton(kind, name, active, attribute) {
  return `<button type="button" class="art-choice${active ? ' is-active' : ''}" ${attribute}="${kind}" aria-pressed="${active}">${kindSvg(kind)}<span>${escapeHtml(name)}</span></button>`;
}

function backgroundChoice(entry, active, attribute, previewClass) {
  return `<button type="button" class="background-choice${active ? ' is-active' : ''}" ${attribute}="${entry.id}" aria-pressed="${active}"><span class="background-preview ${previewClass}" data-preview="${entry.id}"></span><span>${escapeHtml(entry.name)}</span></button>`;
}

export function miniroomEditorPage({ user, room }) {
  const content = `<main class="editor-page" data-editor data-owner="${escapeHtml(user.id)}">
    <header class="editor-header">
      <a class="editor-home-link" href="/">← 짭이월드 홈</a>
      <div><p class="eyebrow">MY MINI ROOM</p><h1>${escapeHtml(user.nickname)}님의 방 꾸미기</h1></div>
      <span class="save-state" data-save-state>저장된 상태</span>
    </header>
    <div class="editor-layout">
      <section class="editor-stage" aria-label="방 편집 영역">
        ${renderRoom({ owner: user.id, room, interactive: true })}
        <div class="message-editor">
          <label for="room-message">방에 붙일 한 줄 메시지</label>
          <div><input id="room-message" data-message-input name="message" type="text" maxlength="40" value="${escapeHtml(room.message)}" placeholder="40자까지 입력할 수 있어요" autocomplete="off"><span data-message-count>${Array.from(room.message).length}/40</span></div>
        </div>
        <div class="editor-actions">
          <button type="button" class="primary-button" data-act="save">저장</button>
          <button type="button" data-act="cancel">취소</button>
          <button type="button" data-act="undo" disabled>↶ 되돌리기</button>
          <button type="button" data-act="redo" disabled>↷ 다시 실행</button>
        </div>
        <p class="editor-status" data-status data-editor-status role="status" aria-live="polite">물건을 선택해 드래그하거나 도구를 눌러 보세요.</p>
      </section>
      <aside class="editor-tools" aria-label="꾸미기 도구">
        <section><h2>벽지</h2><div class="background-grid">${walls.map((entry) => backgroundChoice(entry, room.wall === entry.id, 'data-wall', `preview-${entry.id}`)).join('')}</div></section>
        <section><h2>바닥</h2><div class="background-grid">${floors.map((entry) => backgroundChoice(entry, room.floor === entry.id, 'data-floor', `preview-${entry.id}`)).join('')}</div></section>
        <section><h2>가구 <span>최대 20개</span></h2><div class="furniture-grid">${furniture.map((entry) => choiceButton(entry.kind, entry.name, false, 'data-add')).join('')}</div></section>
        <section><h2>미니미</h2><div class="furniture-grid minimis-grid">${minimis.map((entry) => choiceButton(entry.kind, entry.name, room.items.some((item) => item.kind === entry.kind), 'data-minimi')).join('')}</div></section>
        <section><h2>선택한 물건</h2><div class="layer-actions">
          <button type="button" data-act="front">앞으로</button><button type="button" data-act="back">뒤로</button>
          <button type="button" data-act="flip">좌우 뒤집기</button><button type="button" class="danger-button" data-act="remove">삭제</button>
        </div></section>
        <p class="editor-help">가구를 끌어 놓고, 화살표 키로 이동할 수 있습니다. Delete로 삭제하고 Ctrl+Z로 되돌릴 수 있어요.</p>
      </aside>
    </div>
  </main>`;
  return layout({
    title: '미니룸 꾸미기', bodyClass: 'miniroom-page', content,
    styles: ['/room.css'], scripts: [{ src: '/miniroom.js', type: 'module' }],
  });
}
