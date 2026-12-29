import { kindSvg } from '/room-art.js';

const root = document.querySelector('[data-editor]');
if (root) {
  const stage = root.querySelector('.editor-stage');
  const messageInput = root.querySelector('[data-message-input]');
  const statusElement = root.querySelector('[data-editor-status]');
  const saveState = root.querySelector('[data-save-state]');
  let roomElement = root.querySelector('[data-room]');
  let catalog = null;
  let state = null;
  let currentVersion = 0;
  let savedEditable = '';
  let past = [];
  let future = [];
  let selected = -1;
  let drag = null;
  let messageBefore = null;
  let saving = false;

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const percent = (value, total) => `${(value / total) * 100}%`;
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  function definition(kind) {
    return catalog.furniture.find((entry) => entry.kind === kind)
      ?? catalog.minimis.find((entry) => entry.kind === kind);
  }

  function editable() {
    return {
      wall: state.wall,
      floor: state.floor,
      message: state.message,
      items: state.items.map((item) => ({ kind: item.kind, x: item.x, y: item.y, flip: item.flip })),
    };
  }

  function snapshot() {
    return JSON.stringify(editable());
  }

  function isDirty() {
    return snapshot() !== savedEditable;
  }

  function setStatus(message) {
    statusElement.textContent = message;
  }

  function roomMarkup() {
    const room = catalog.room;
    const items = state.items.map((item, index) => {
      const itemDefinition = definition(item.kind);
      const style = `left:${percent(item.x, room.w)};top:${percent(item.y, room.h)};width:${percent(itemDefinition.w, room.w)};height:${percent(itemDefinition.h, room.h)};z-index:${index + 1}`;
      return `<div class="room-item is-draggable${selected === index ? ' is-selected' : ''}" data-item="${index}" data-kind="${item.kind}" data-flip="${item.flip ? '1' : '0'}"${selected === index ? ' data-selected="1"' : ''} role="button" tabindex="0" aria-label="${escapeHtml(itemDefinition.name)} 선택" style="${style}">${kindSvg(item.kind)}</div>`;
    }).join('');
    let bubble = '';
    if (state.message) {
      const minimi = state.items.find((item) => item.kind.startsWith('minimi-')) ?? state.items[state.items.length - 1];
      const itemDefinition = definition(minimi.kind);
      const length = Array.from(state.message).length;
      const width = clamp(30 + length * 12, 78, 250);
      const height = length > 24 ? 48 : 36;
      const left = clamp(minimi.x + itemDefinition.w / 2 - width / 2, 4, room.w - width - 4);
      let top = minimi.y - height - 8;
      if (top < 4) top = clamp(minimi.y + itemDefinition.h + 6, 4, room.h - height - 4);
      bubble = `<div class="room-message" data-message style="left:${percent(left, room.w)};top:${percent(top, room.h)};width:${percent(width, room.w)};height:${percent(height, room.h)}"><span>${escapeHtml(state.message)}</span></div>`;
    }
    return `<div class="mini-room is-editor" data-room="${escapeHtml(root.dataset.owner)}" data-room-wall="${state.wall}" data-room-floor="${state.floor}" data-version="${currentVersion}">${items}${bubble}</div>`;
  }

  function updateControls() {
    root.querySelectorAll('[data-wall]').forEach((button) => {
      const active = button.dataset.wall === state.wall;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    root.querySelectorAll('[data-floor]').forEach((button) => {
      const active = button.dataset.floor === state.floor;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const minimiKind = state.items.find((item) => item.kind.startsWith('minimi-'))?.kind;
    root.querySelectorAll('[data-minimi]').forEach((button) => {
      const active = button.dataset.minimi === minimiKind;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    root.querySelector('[data-act="undo"]').disabled = past.length === 0;
    root.querySelector('[data-act="redo"]').disabled = future.length === 0;
    if (document.activeElement !== messageInput) messageInput.value = state.message;
    root.querySelector('[data-message-count]').textContent = `${Array.from(state.message).length}/40`;
    saveState.textContent = isDirty() ? '저장 안 됨' : '저장된 상태';
    saveState.classList.toggle('is-dirty', isDirty());
  }

  function render() {
    roomElement.outerHTML = roomMarkup();
    roomElement = root.querySelector('[data-room]');
    updateControls();
  }

  function restoreEditable(value) {
    const restored = JSON.parse(value);
    state.wall = restored.wall;
    state.floor = restored.floor;
    state.message = restored.message;
    state.items = restored.items;
  }

  function commit(change) {
    past.push(snapshot());
    if (past.length > 60) past.shift();
    future = [];
    change();
    selected = clamp(selected, -1, state.items.length - 1);
    render();
    setStatus('저장하지 않은 변화가 있습니다.');
  }

  function undo() {
    if (!past.length || saving) return;
    future.push(snapshot());
    restoreEditable(past.pop());
    selected = -1;
    render();
    setStatus('한 단계 되돌렸습니다. 저장 버튼을 눌러 반영하세요.');
  }

  function redo() {
    if (!future.length || saving) return;
    past.push(snapshot());
    restoreEditable(future.pop());
    selected = -1;
    render();
    setStatus('한 단계 다시 실행했습니다. 저장 버튼을 눌러 반영하세요.');
  }

  function addFurniture(kind) {
    if (!definition(kind) || kind.startsWith('minimi-')) return;
    if (state.items.filter((item) => !item.kind.startsWith('minimi-')).length >= 20) {
      setStatus('가구는 20개까지 놓을 수 있습니다.');
      return;
    }
    const itemDefinition = definition(kind);
    const count = state.items.length;
    const x = clamp(36 + (count * 43) % 390, 0, catalog.room.w - itemDefinition.w);
    const y = clamp(72 + (count * 31) % 145, 0, catalog.room.h - itemDefinition.h);
    commit(() => {
      state.items.push({ kind, x, y, flip: false });
      selected = state.items.length - 1;
    });
  }

  function changeMinimi(kind) {
    if (!definition(kind) || !kind.startsWith('minimi-')) return;
    const index = state.items.findIndex((item) => item.kind.startsWith('minimi-'));
    if (index < 0 || state.items[index].kind === kind) return;
    commit(() => {
      const itemDefinition = definition(kind);
      state.items[index].kind = kind;
      state.items[index].x = clamp(state.items[index].x, 0, catalog.room.w - itemDefinition.w);
      state.items[index].y = clamp(state.items[index].y, 0, catalog.room.h - itemDefinition.h);
      selected = index;
    });
  }

  function moveSelected(index, toFront) {
    if (index < 0 || index >= state.items.length) {
      setStatus('먼저 방의 물건을 선택해 주세요.');
      return;
    }
    const target = toFront ? index + 1 : index - 1;
    if (target < 0 || target >= state.items.length) return;
    commit(() => {
      [state.items[index], state.items[target]] = [state.items[target], state.items[index]];
      selected = target;
    });
  }

  function flipSelected() {
    if (selected < 0 || !state.items[selected]) {
      setStatus('먼저 방의 물건을 선택해 주세요.');
      return;
    }
    commit(() => { state.items[selected].flip = !state.items[selected].flip; });
  }

  function removeSelected() {
    if (selected < 0 || !state.items[selected]) {
      setStatus('먼저 방의 물건을 선택해 주세요.');
      return;
    }
    if (state.items[selected].kind.startsWith('minimi-')) {
      setStatus('미니미는 삭제할 수 없습니다. 다른 미니미로 바꿀 수 있어요.');
      return;
    }
    commit(() => {
      state.items.splice(selected, 1);
      selected = -1;
    });
  }

  async function request(url, options = {}) {
    const response = await fetch(url, options);
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('서버 응답을 읽을 수 없습니다.');
    }
    if (!response.ok) {
      const error = new Error(data.error ?? '요청을 처리하지 못했습니다.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function save() {
    if (saving) return;
    if (messageBefore) finalizeMessage();
    saving = true;
    setStatus('저장하는 중…');
    const payload = { version: currentVersion, ...editable() };
    const payloadString = JSON.stringify({ wall: payload.wall, floor: payload.floor, message: payload.message, items: payload.items });
    try {
      const result = await request(`/api/miniroom/${encodeURIComponent(root.dataset.owner)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      currentVersion = result.version;
      savedEditable = payloadString;
      render();
      setStatus(isDirty() ? '저장했지만 그동안 추가로 바꾼 내용이 남아 있습니다. 다시 저장해 주세요.' : `저장했습니다. 버전 ${currentVersion}`);
    } catch (error) {
      setStatus(`${error.message}${error.status === 409 ? ' 취소를 눌러 최신 방을 불러올 수 있습니다.' : ''}`);
    } finally {
      saving = false;
    }
  }

  async function cancel() {
    if (saving) return;
    setStatus('최신 저장 상태를 불러오는 중…');
    try {
      const latest = await request(`/api/miniroom/${encodeURIComponent(root.dataset.owner)}`);
      applyRoom(latest, true);
      setStatus('최신 저장 상태로 되돌렸습니다. 이제 다시 저장할 수 있습니다.');
    } catch (error) {
      setStatus(error.message);
    }
  }

  function applyRoom(room, resetHistory) {
    state = {
      wall: room.wall,
      floor: room.floor,
      message: room.message,
      items: room.items.map((item) => ({ kind: item.kind, x: item.x, y: item.y, flip: item.flip })),
    };
    currentVersion = room.version;
    savedEditable = snapshot();
    selected = -1;
    if (resetHistory) {
      past = [];
      future = [];
    }
    render();
  }

  function finalizeMessage() {
    if (messageBefore !== null && messageBefore !== snapshot()) {
      past.push(messageBefore);
      if (past.length > 60) past.shift();
      future = [];
    }
    messageBefore = null;
    updateControls();
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || saving) return;
    if (button.dataset.add) addFurniture(button.dataset.add);
    else if (button.dataset.minimi) changeMinimi(button.dataset.minimi);
    else if (button.dataset.wall && button.dataset.wall !== state.wall) {
      commit(() => { state.wall = button.dataset.wall; });
    } else if (button.dataset.floor && button.dataset.floor !== state.floor) {
      commit(() => { state.floor = button.dataset.floor; });
    } else if (button.dataset.act === 'save') save();
    else if (button.dataset.act === 'cancel') cancel();
    else if (button.dataset.act === 'undo') undo();
    else if (button.dataset.act === 'redo') redo();
    else if (button.dataset.act === 'front') moveSelected(selected, true);
    else if (button.dataset.act === 'back') moveSelected(selected, false);
    else if (button.dataset.act === 'flip') flipSelected();
    else if (button.dataset.act === 'remove') removeSelected();
  });

  messageInput.addEventListener('focus', () => { messageBefore = snapshot(); });
  messageInput.addEventListener('input', () => {
    if (messageBefore === null) messageBefore = snapshot();
    const characters = Array.from(messageInput.value);
    state.message = characters.slice(0, 40).join('');
    if (characters.length > 40) messageInput.value = state.message;
    render();
    setStatus('메시지를 저장하지 않았습니다.');
  });
  messageInput.addEventListener('change', finalizeMessage);
  messageInput.addEventListener('blur', finalizeMessage);

  stage.addEventListener('pointerdown', (event) => {
    if (saving || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const itemElement = event.target.closest('[data-item]');
    if (!itemElement || !roomElement.contains(itemElement)) {
      selected = -1;
      roomElement.querySelectorAll('[data-item]').forEach((element) => {
        element.classList.remove('is-selected');
        element.removeAttribute('data-selected');
      });
      return;
    }
    event.preventDefault();
    const index = Number(itemElement.dataset.item);
    selected = index;
    roomElement.querySelectorAll('[data-item]').forEach((element) => {
      const active = Number(element.dataset.item) === index;
      element.classList.toggle('is-selected', active);
      if (active) element.setAttribute('data-selected', '1');
      else element.removeAttribute('data-selected');
    });
    const item = state.items[index];
    drag = {
      pointerId: event.pointerId, index, element: itemElement,
      startClientX: event.clientX, startClientY: event.clientY,
      itemX: item.x, itemY: item.y, before: snapshot(), moved: false,
    };
    itemElement.setPointerCapture(event.pointerId);
  });

  stage.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const bounds = roomElement.getBoundingClientRect();
    const dx = ((event.clientX - drag.startClientX) / bounds.width) * catalog.room.w;
    const dy = ((event.clientY - drag.startClientY) / bounds.height) * catalog.room.h;
    const item = state.items[drag.index];
    const itemDefinition = definition(item.kind);
    const x = clamp(Math.round(drag.itemX + dx), 0, catalog.room.w - itemDefinition.w);
    const y = clamp(Math.round(drag.itemY + dy), 0, catalog.room.h - itemDefinition.h);
    if (x === item.x && y === item.y) return;
    item.x = x;
    item.y = y;
    drag.moved = true;
    drag.element.style.left = percent(x, catalog.room.w);
    drag.element.style.top = percent(y, catalog.room.h);
  });

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const finished = drag;
    drag = null;
    if (finished.element.hasPointerCapture(event.pointerId)) finished.element.releasePointerCapture(event.pointerId);
    if (finished.moved) {
      past.push(finished.before);
      if (past.length > 60) past.shift();
      future = [];
      render();
      setStatus('물건을 이동했습니다. 저장 버튼을 눌러 반영하세요.');
    } else {
      updateControls();
    }
  }

  stage.addEventListener('pointerup', finishDrag);
  stage.addEventListener('pointercancel', finishDrag);

  document.addEventListener('keydown', (event) => {
    if (!state || saving) return;
    const editingText = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target.isContentEditable;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !editingText) {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y' && !editingText) {
      event.preventDefault();
      redo();
      return;
    }
    if (editingText) return;
    if (event.key === 'Escape') {
      selected = -1;
      render();
      return;
    }
    if (event.key === 'Delete') {
      event.preventDefault();
      removeSelected();
      return;
    }
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!directions[event.key] || selected < 0 || !state.items[selected]) return;
    event.preventDefault();
    const [dx, dy] = directions[event.key];
    const step = event.shiftKey ? 1 : 5;
    const item = state.items[selected];
    const itemDefinition = definition(item.kind);
    commit(() => {
      item.x = clamp(item.x + dx * step, 0, catalog.room.w - itemDefinition.w);
      item.y = clamp(item.y + dy * step, 0, catalog.room.h - itemDefinition.h);
    });
  });

  Promise.all([
    request(`/api/miniroom/${encodeURIComponent(root.dataset.owner)}`),
    request('/api/miniroom-catalog'),
  ]).then(([room, roomCatalog]) => {
    catalog = roomCatalog;
    applyRoom(room, true);
    setStatus('물건을 선택해 드래그하거나 도구를 눌러 보세요.');
  }).catch((error) => setStatus(error.message));
}
