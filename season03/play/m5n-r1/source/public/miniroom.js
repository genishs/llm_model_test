document.addEventListener('DOMContentLoaded', () => {
  const editor = document.querySelector('[data-editor-root]');
  if (!editor) return;
  const svg = editor.querySelector('[data-room]');
  const messageInput = editor.querySelector('[data-message-input]');
  const status = editor.querySelector('[data-status]');
  const owner = editor.dataset.owner;
  const namespace = 'http://www.w3.org/2000/svg';
  const defs = svg.querySelector('defs');
  let catalog = null;
  let sizes = new Map();
  let room = null;
  let savedRoom = null;
  let selected = -1;
  let history = [];
  let redoHistory = [];
  let drag = null;
  let suppressClick = false;
  let saving = false;

  function svgNode(name, attributes = {}, text = null) {
    const node = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    if (text !== null) node.textContent = text;
    return node;
  }

  function copyRoom(value) {
    return {
      owner: value.owner,
      version: Number(value.version),
      wall: value.wall,
      floor: value.floor,
      message: String(value.message ?? ''),
      items: value.items.map((item) => ({ kind: item.kind, x: Number(item.x), y: Number(item.y), flip: Boolean(item.flip) })),
    };
  }

  function sizeOf(kind) {
    return sizes.get(kind) ?? null;
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function setStatus(text, dirty = false) {
    status.textContent = text;
    status.dataset.dirty = dirty ? '1' : '0';
  }

  function markDirty() {
    setStatus('저장 안 됨', true);
  }

  function checkpoint(snapshot = room) {
    history.push(copyRoom(snapshot));
    if (history.length > 60) history.shift();
    redoHistory = [];
  }

  function addBackground(parent) {
    const wallColors = { 'wall-1': '#fff5df', 'wall-2': '#f8dce5', 'wall-3': '#dceff7', 'wall-4': '#ddf0e7' };
    const floorColors = { 'floor-1': '#e5c39e', 'floor-2': '#f3d6df', 'floor-3': '#d9eee5', 'floor-4': '#eee2cf' };
    const background = svgNode('g', { class: 'room-background', 'pointer-events': 'none' });
    background.append(svgNode('rect', { width: 540, height: 174, fill: wallColors[room.wall] ?? wallColors['wall-1'] }));
    if (room.wall === 'wall-2') {
      for (let y = 24; y < 174; y += 38) background.append(svgNode('path', { d: `M0 ${y}h540`, stroke: '#efb9ca', 'stroke-width': 10, opacity: '.55' }));
    } else if (room.wall === 'wall-3') {
      for (const [cx, cy] of [[65, 50], [330, 72], [470, 35]]) {
        background.append(svgNode('path', { d: `M${cx - 28} ${cy}c8-18 31-17 38 0 17-8 34 5 27 20H${cx - 31}c-10-4-8-17 3-20Z`, fill: '#fff', opacity: '.78' }));
      }
    } else if (room.wall === 'wall-4') {
      for (let x = 54; x < 540; x += 54) background.append(svgNode('path', { d: `M${x} 0v174`, stroke: '#b9ddce', 'stroke-width': 2 }));
      for (let y = 34; y < 174; y += 34) background.append(svgNode('path', { d: `M0 ${y}h540`, stroke: '#b9ddce', 'stroke-width': 2 }));
    } else {
      for (let x = 34; x < 540; x += 64) for (let y = 28; y < 174; y += 48) background.append(svgNode('circle', { cx: x, cy: y, r: 3, fill: '#ead6aa', opacity: '.65' }));
    }
    background.append(svgNode('rect', { y: 174, width: 540, height: 96, fill: floorColors[room.floor] ?? floorColors['floor-1'] }));
    for (let y = 198; y < 270; y += 24) background.append(svgNode('path', { d: `M0 ${y}h540`, stroke: room.floor === 'floor-3' ? '#b7daca' : '#c99e76', 'stroke-width': 2, opacity: '.65' }));
    for (let x = 72; x < 540; x += 144) background.append(svgNode('path', { d: `M${x} 174v96`, stroke: room.floor === 'floor-3' ? '#b7daca' : '#f2d7b8', 'stroke-width': 2, opacity: '.65' }));
    background.append(svgNode('path', { d: 'M0 174h540', stroke: '#a98368', 'stroke-width': 3 }));
    parent.append(background);
  }

  function addItemNode(parent, item, index) {
    const size = sizeOf(item.kind);
    if (!size) return;
    const node = svgNode('svg', {
      class: 'room-item',
      'data-item': index,
      'data-kind': item.kind,
      x: item.x,
      y: item.y,
      width: size.w,
      height: size.h,
      viewBox: `0 0 ${size.w} ${size.h}`,
    });
    if (item.flip) node.setAttribute('data-flip', '1');
    if (index === selected) node.setAttribute('data-selected', '1');
    const group = svgNode('g');
    if (item.flip) group.setAttribute('transform', `translate(${size.w} 0) scale(-1 1)`);
    group.append(svgNode('use', { href: `#art-${item.kind}`, width: size.w, height: size.h }));
    node.append(group);
    if (index === selected) node.append(svgNode('rect', { x: 1, y: 1, width: size.w - 2, height: size.h - 2, rx: 3, fill: 'none', stroke: '#e58b3f', 'stroke-width': 2, 'stroke-dasharray': '4 3', 'pointer-events': 'none' }));
    parent.append(node);
  }

  function addMessage(parent) {
    const group = svgNode('g', { 'data-message': room.message });
    if (!room.message) {
      parent.append(group);
      return;
    }
    const minimi = [...room.items].reverse().find((item) => item.kind.startsWith('minimi-'));
    const size = sizeOf(minimi?.kind) ?? { w: 44, h: 64 };
    const x = minimi ? minimi.x : 248;
    const y = minimi ? minimi.y : 103;
    const length = Array.from(room.message).length;
    const width = Math.min(300, Math.max(82, length * 14 + 24));
    const height = 34;
    const bubbleX = clamp(x + size.w / 2 - width / 2, 4, 540 - width - 4);
    const bubbleY = clamp(y >= 48 ? y - height - 7 : y + size.h + 7, 4, 270 - height - 4);
    group.append(svgNode('rect', { x: bubbleX, y: bubbleY, width, height, rx: 9, fill: '#fff', stroke: '#d99aaf', 'stroke-width': 2 }));
    group.append(svgNode('path', { d: `M${bubbleX + width / 2 - 6} ${bubbleY + height}l6 7 6-7`, fill: '#fff', stroke: '#d99aaf', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const textAttributes = { x: bubbleX + width / 2, y: bubbleY + 22, 'text-anchor': 'middle', 'font-size': 12, fill: '#66515b' };
    if (length > 18) {
      textAttributes.textLength = width - 16;
      textAttributes.lengthAdjust = 'spacingAndGlyphs';
    }
    group.append(svgNode('text', textAttributes, room.message));
    parent.append(group);
  }

  function render() {
    if (!room || !defs) return;
    svg.dataset.wall = room.wall;
    svg.dataset.floor = room.floor;
    svg.dataset.version = String(room.version);
    svg.replaceChildren(defs);
    addBackground(svg);
    const items = svgNode('g', { class: 'room-items' });
    room.items.forEach((item, index) => addItemNode(items, item, index));
    svg.append(items);
    addMessage(svg);
    if (document.activeElement !== messageInput && messageInput.value !== room.message) messageInput.value = room.message;
  }

  async function request(url, options = {}) {
    const response = await fetch(url, options);
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = { error: '서버 응답이 올바르지 않습니다.' };
    }
    if (!response.ok) {
      const error = new Error(data.error || '요청을 처리할 수 없습니다.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function addItem(kind) {
    if (!room || saving) return;
    const size = sizeOf(kind);
    if (!size) return;
    const isMinimi = kind.startsWith('minimi-');
    if (!isMinimi && room.items.filter((item) => !item.kind.startsWith('minimi-')).length >= 20) {
      setStatus('가구는 20개까지 놓을 수 있습니다.', true);
      return;
    }
    checkpoint();
    if (isMinimi) room.items = room.items.filter((item) => !item.kind.startsWith('minimi-'));
    const offset = (room.items.length % 5) * 7;
    const item = {
      kind,
      x: clamp(Math.round((540 - size.w) / 2 + offset), 0, 540 - size.w),
      y: clamp(Math.round((270 - size.h) / 2 + offset), 0, 270 - size.h),
      flip: false,
    };
    room.items.push(item);
    selected = room.items.length - 1;
    markDirty();
    render();
  }

  function selectedItem() {
    return room.items[selected] ?? null;
  }

  function moveSelected(direction) {
    if (!room || saving) return;
    if (!selectedItem()) {
      setStatus('항목을 먼저 골라 주세요.', true);
      return;
    }
    const next = direction === 'front' ? selected + 1 : selected - 1;
    if (next < 0 || next >= room.items.length) return;
    checkpoint();
    [room.items[selected], room.items[next]] = [room.items[next], room.items[selected]];
    selected = next;
    markDirty();
    render();
  }

  function flipSelected() {
    if (!room || saving) return;
    const item = selectedItem();
    if (!item) {
      setStatus('항목을 먼저 골라 주세요.', true);
      return;
    }
    checkpoint();
    item.flip = !item.flip;
    markDirty();
    render();
  }

  function removeSelected() {
    if (!room || saving) return;
    const item = selectedItem();
    if (!item) {
      setStatus('항목을 먼저 골라 주세요.', true);
      return;
    }
    if (item.kind.startsWith('minimi-')) {
      setStatus('미니미는 하나를 남겨야 합니다.', true);
      return;
    }
    checkpoint();
    room.items.splice(selected, 1);
    selected = -1;
    markDirty();
    render();
  }

  function undo() {
    if (!history.length) {
      setStatus('되돌릴 작업이 없습니다.', true);
      return;
    }
    redoHistory.push(copyRoom(room));
    room = history.pop();
    selected = -1;
    markDirty();
    render();
  }

  function redo() {
    if (!redoHistory.length) {
      setStatus('다시 실행할 작업이 없습니다.', true);
      return;
    }
    history.push(copyRoom(room));
    room = redoHistory.pop();
    selected = -1;
    markDirty();
    render();
  }

  async function cancel() {
    try {
      const latest = await request(`/api/miniroom/${encodeURIComponent(owner)}`);
      room = copyRoom(latest);
      savedRoom = copyRoom(room);
      selected = -1;
      history = [];
      redoHistory = [];
      messageInput.value = room.message;
      setStatus('변경을 취소했습니다.');
      render();
    } catch (error) {
      setStatus(error.message || '최신 방을 불러오지 못했습니다.', true);
    }
  }

  async function save() {
    if (!room || saving) return;
    saving = true;
    const controls = [...editor.querySelectorAll('button, input')];
    for (const control of controls) control.disabled = true;
    const payload = {
      version: room.version,
      wall: room.wall,
      floor: room.floor,
      message: room.message,
      items: room.items.map((item) => ({ kind: item.kind, x: item.x, y: item.y, flip: item.flip })),
    };
    try {
      const result = await request(`/api/miniroom/${encodeURIComponent(owner)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      room.version = Number(result.version);
      for (const snapshot of [...history, ...redoHistory]) snapshot.version = room.version;
      savedRoom = copyRoom(room);
      setStatus('저장했습니다.');
      render();
    } catch (error) {
      setStatus(error.message || '저장하지 못했습니다.', true);
    } finally {
      saving = false;
      for (const control of controls) control.disabled = false;
    }
  }

  function pointFromEvent(event) {
    const rect = svg.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * 540 / rect.width,
      y: (event.clientY - rect.top) * 270 / rect.height,
    };
  }

  svg.addEventListener('pointerdown', (event) => {
    if (!room || event.button !== 0 || saving) return;
    const itemNode = event.target.closest?.('[data-item]');
    if (!itemNode || !svg.contains(itemNode)) {
      selected = -1;
      render();
      return;
    }
    const index = Number(itemNode.dataset.item);
    const item = room.items[index];
    if (!item) return;
    selected = index;
    const point = pointFromEvent(event);
    drag = { pointerId: event.pointerId, index, offsetX: point.x - item.x, offsetY: point.y - item.y, before: copyRoom(room), moved: false };
    render();
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  svg.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const item = room.items[drag.index];
    if (!item) return;
    const point = pointFromEvent(event);
    const size = sizeOf(item.kind);
    const x = clamp(Math.round(point.x - drag.offsetX), 0, 540 - size.w);
    const y = clamp(Math.round(point.y - drag.offsetY), 0, 270 - size.h);
    if (x === item.x && y === item.y) return;
    if (!drag.moved) {
      checkpoint(drag.before);
      drag.moved = true;
    }
    item.x = x;
    item.y = y;
    markDirty();
    render();
    event.preventDefault();
  });

  function finishDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressClick = true;
      window.setTimeout(() => { suppressClick = false; }, 0);
    }
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    drag = null;
  }

  svg.addEventListener('pointerup', finishDrag);
  svg.addEventListener('pointercancel', finishDrag);
  svg.addEventListener('click', (event) => {
    if (suppressClick) return;
    const itemNode = event.target.closest?.('[data-item]');
    selected = itemNode && svg.contains(itemNode) ? Number(itemNode.dataset.item) : -1;
    render();
  });

  document.addEventListener('keydown', (event) => {
    if (!room || saving || event.target === messageInput || event.target.closest?.('[name="message"]')) return;
    const command = event.ctrlKey || event.metaKey;
    if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (command && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      redo();
      return;
    }
    const item = selectedItem();
    if (!item) return;
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (directions[event.key]) {
      event.preventDefault();
      const size = sizeOf(item.kind);
      const step = event.shiftKey ? 1 : 5;
      const [dx, dy] = directions[event.key];
      checkpoint();
      item.x = clamp(item.x + dx * step, 0, 540 - size.w);
      item.y = clamp(item.y + dy * step, 0, 270 - size.h);
      markDirty();
      render();
    } else if (event.key === 'Delete') {
      event.preventDefault();
      removeSelected();
    }
  });

  messageInput.addEventListener('input', () => {
    if (!room || saving) return;
    room.message = Array.from(messageInput.value).slice(0, 40).join('');
    if (messageInput.value !== room.message) messageInput.value = room.message;
    markDirty();
    render();
  });

  editor.querySelectorAll('[data-add], [data-minimi]').forEach((button) => button.addEventListener('click', () => addItem(button.dataset.add ?? button.dataset.minimi)));
  editor.querySelectorAll('[data-wall]').forEach((button) => button.addEventListener('click', () => {
    if (!room || saving) return;
    checkpoint();
    room.wall = button.dataset.wall;
    markDirty();
    render();
  }));
  editor.querySelectorAll('[data-floor]').forEach((button) => button.addEventListener('click', () => {
    if (!room || saving) return;
    checkpoint();
    room.floor = button.dataset.floor;
    markDirty();
    render();
  }));
  editor.querySelectorAll('[data-act]').forEach((button) => button.addEventListener('click', () => {
    const action = button.dataset.act;
    if (action === 'front') moveSelected('front');
    else if (action === 'back') moveSelected('back');
    else if (action === 'flip') flipSelected();
    else if (action === 'remove') removeSelected();
    else if (action === 'undo') undo();
    else if (action === 'redo') redo();
    else if (action === 'save') save();
    else if (action === 'cancel') cancel();
  }));

  async function initialize() {
    try {
      const [nextCatalog, nextRoom] = await Promise.all([
        request('/api/miniroom-catalog'),
        request(`/api/miniroom/${encodeURIComponent(owner)}`),
      ]);
      catalog = nextCatalog;
      sizes = new Map([...catalog.furniture, ...catalog.minimis].map((entry) => [entry.kind, entry]));
      room = copyRoom(nextRoom);
      savedRoom = copyRoom(room);
      history = [];
      redoHistory = [];
      selected = -1;
      setStatus('저장했습니다.');
      render();
    } catch (error) {
      setStatus(error.message || '방을 불러오지 못했습니다.', true);
    }
  }

  initialize();
});
