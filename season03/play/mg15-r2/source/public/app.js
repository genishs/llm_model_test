document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-open-hompy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.openHompy;
      const win = window.open(url, 'hompy', 'width=900,height=600,noopener');
      if (!win) window.location.href = url;
    });
  });
  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      if (!window.confirm(form.dataset.confirm)) e.preventDefault();
    });
  });
  document.querySelectorAll('[data-counter]').forEach((ta) => {
    const max = ta.dataset.max || '500';
    const counter = (ta.closest('form') || document).querySelector('[data-count]');
    const update = () => { if (counter) counter.textContent = `${[...ta.value].length}/${max}`; };
    ta.addEventListener('input', update); update();
  });
});
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-wave-select]').forEach((sel) => {
    sel.addEventListener('change', () => { if (sel.value) window.location.href = sel.value; });
  });
});
document.addEventListener('DOMContentLoaded', () => {
  const editor = document.getElementById('miniroom-editor');
  if (!editor) return;
  const dataEl = document.getElementById('miniroom-data');
  const { catalog, initial, svg } = JSON.parse(dataEl.textContent);
  const roomEl = editor.querySelector('.room');
  const wrapEl = editor.querySelector('.editor-room');
  const statusEl = editor.querySelector('[data-status]');
  const noticeEl = document.getElementById('editor-notice');
  const msgInput = editor.querySelector('input[name="message"]');
  const sizeOf = (kind) => catalog.furniture.find((x) => x.kind === kind) || catalog.minimis.find((x) => x.kind === kind);
  const isMinimi = (kind) => catalog.minimis.some((x) => x.kind === kind);
  const clamp = (it) => { const sz = sizeOf(it.kind); it.x = Math.max(0, Math.min(540 - sz.w, it.x)); it.y = Math.max(0, Math.min(270 - sz.h, it.y)); };
  let state = JSON.parse(JSON.stringify(initial));
  let saved = JSON.parse(JSON.stringify(initial));
  let selected = -1;
  let undoStack = []; let redoStack = [];
  const snapshot = () => JSON.parse(JSON.stringify({ wall: state.wall, floor: state.floor, message: state.message, items: state.items }));
  const pushUndo = (snap) => { undoStack.push(snap || snapshot()); if (undoStack.length > 100) undoStack.shift(); redoStack = []; };
  const applySnap = (snap) => { state = JSON.parse(JSON.stringify(snap)); if (selected >= state.items.length) selected = -1; msgInput.value = state.message; render(); };
  function render() {
    roomEl.className = `room ${state.wall} ${state.floor}`;
    roomEl.innerHTML = '<div class="room-wall" aria-hidden="true"></div><div class="room-floor" aria-hidden="true"></div>';
    state.items.forEach((it, i) => {
      const sz = sizeOf(it.kind); const d = document.createElement('div');
      d.className = 'room-item' + (it.flip ? ' flipped' : '');
      d.dataset.item = i; d.dataset.kind = it.kind;
      if (it.flip) d.dataset.flip = '1';
      if (i === selected) d.dataset.selected = '1';
      d.style.left = it.x + 'px'; d.style.top = it.y + 'px'; d.style.width = sz.w + 'px'; d.style.height = sz.h + 'px';
      d.innerHTML = svg[it.kind] || '';
      roomEl.appendChild(d);
    });
    if (state.message) {
      const mi = state.items.find((x) => isMinimi(x.kind));
      const bw = Math.min(190, Math.max(64, [...state.message].length * 11 + 26));
      let bx = mi ? Math.round(mi.x + (sizeOf(mi.kind)?.w || 40) / 2 - bw / 2) : 270 - bw / 2;
      bx = Math.max(4, Math.min(540 - bw - 4, bx));
      let by = mi ? mi.y - 46 : 4;
      if (by < 4) by = mi ? mi.y + (sizeOf(mi.kind)?.h || 64) + 4 : 4;
      const b = document.createElement('div');
      b.className = 'room-bubble'; b.dataset.message = state.message;
      b.style.left = bx + 'px'; b.style.top = by + 'px'; b.style.maxWidth = bw + 'px';
      b.textContent = state.message; roomEl.appendChild(b);
    }
    const dirty = JSON.stringify({ wall: state.wall, floor: state.floor, message: state.message, items: state.items }) !== JSON.stringify({ wall: saved.wall, floor: saved.floor, message: saved.message, items: saved.items });
    statusEl.textContent = dirty ? '저장 안 됨' : '저장했습니다';
  }
  function fitRoom() {
    const avail = wrapEl.clientWidth;
    if (!avail) return;
    const scale = Math.min(1, avail / 540);
    roomEl.style.transform = scale < 1 ? `scale(${scale})` : '';
    roomEl.style.transformOrigin = 'top left';
    wrapEl.style.height = (270 * scale) + 'px';
  }
  window.addEventListener('resize', fitRoom);
  editor.querySelector('[data-room]') && fitRoom();
  setTimeout(fitRoom, 0);
  const notice = (m) => { noticeEl.textContent = m || ''; };
  roomEl.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.room-item'); if (!el) { selected = -1; render(); return; }
    selected = Number(el.dataset.item); render();
    const it = state.items[selected]; if (!it) return;
    const startX = e.clientX; const startY = e.clientY;
    const ox = it.x; const oy = it.y;
    const scale = (roomEl.getBoundingClientRect().width / 540) || 1;
    const before = snapshot(); let moved = false;
    try { el.setPointerCapture(e.pointerId); } catch {}
    const move = (ev) => {
      const nx = Math.round(ox + (ev.clientX - startX) / scale);
      const ny = Math.round(oy + (ev.clientY - startY) / scale);
      if (nx !== it.x || ny !== it.y) moved = true;
      it.x = nx; it.y = ny; clamp(it); render();
      const cur = roomEl.querySelector(`[data-item="${selected}"]`);
      if (cur) { try { cur.setPointerCapture(e.pointerId); } catch {} }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (moved) pushUndo(before);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    e.preventDefault();
  });
  const moveSelected = (dx, dy) => {
    if (selected < 0 || !state.items[selected]) return;
    const before = snapshot(); state.items[selected].x += dx; state.items[selected].y += dy; clamp(state.items[selected]); pushUndo(before); render();
  };
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); if (undoStack.length) { redoStack.push(snapshot()); applySnap(undoStack.pop()); } return; }
    if ((e.ctrlKey || e.metaKey) && ((e.key.toLowerCase() === 'y') || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); if (redoStack.length) { undoStack.push(snapshot()); applySnap(redoStack.pop()); } return; }
    if (!editor.contains(document.activeElement) && selected < 0) return;
    const step = e.shiftKey ? 1 : 5;
    if (e.key === 'ArrowLeft') { e.preventDefault(); moveSelected(-step, 0); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); moveSelected(step, 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSelected(0, -step); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); moveSelected(0, step); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); doAction('remove'); }
  });
  function doAction(act) {
    if (act === 'undo') { if (undoStack.length) { redoStack.push(snapshot()); applySnap(undoStack.pop()); } return; }
    if (act === 'redo') { if (redoStack.length) { undoStack.push(snapshot()); applySnap(redoStack.pop()); } return; }
    if (act === 'save') return doSave();
    if (act === 'cancel') return doCancel();
    if (selected < 0 || !state.items[selected]) { notice('먼저 옮길 것을 눌러 선택해 주세요.'); return; }
    const before = snapshot(); const it = state.items[selected];
    if (act === 'front' && selected < state.items.length - 1) { state.items.splice(selected, 1); state.items.splice(selected + 1, 0, it); selected++; }
    else if (act === 'back' && selected > 0) { state.items.splice(selected, 1); state.items.splice(selected - 1, 0, it); selected--; }
    else if (act === 'flip') { it.flip = !it.flip; }
    else if (act === 'remove') {
      if (isMinimi(it.kind)) { notice('미니미는 뺄 수 없습니다.'); return; }
      state.items.splice(selected, 1); selected = -1;
    } else return;
    pushUndo(before); notice(''); render();
  }
  async function doSave() {
    const payload = { version: state.version, wall: state.wall, floor: state.floor, message: state.message, items: state.items };
    try {
      const r = await fetch(`/api/miniroom/${encodeURIComponent(state.owner)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { notice(data.error || '저장에 실패했습니다.'); return; }
      state.version = data.version; saved = snapshot(); notice(''); render();
    } catch { notice('저장에 실패했습니다.'); }
  }
  async function doCancel() {
    try {
      const r = await fetch(`/api/miniroom/${encodeURIComponent(state.owner)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { notice(data.error || '불러오기에 실패했습니다.'); return; }
      state = { owner: state.owner, version: data.version, wall: data.wall, floor: data.floor, message: data.message, items: data.items };
      saved = snapshot(); undoStack = []; redoStack = []; selected = -1; msgInput.value = state.message; notice(''); render();
    } catch { notice('불러오기에 실패했습니다.'); }
  }
  editor.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]'); if (add) {
      const kind = add.dataset.add; const sz = sizeOf(kind);
      if (state.items.filter((x) => !isMinimi(x.kind)).length >= 20) { notice('가구는 최대 20개까지 놓을 수 있습니다.'); return; }
      pushUndo(); state.items.push({ kind, x: Math.round(270 - sz.w / 2), y: Math.round(135 - sz.h / 2), flip: false });
      clamp(state.items[state.items.length - 1]); selected = state.items.length - 1; notice(''); render(); return;
    }
    const w = e.target.closest('[data-wall]'); if (w) { if (state.wall !== w.dataset.wall) { pushUndo(); state.wall = w.dataset.wall; render(); } return; }
    const f = e.target.closest('[data-floor]'); if (f) { if (state.floor !== f.dataset.floor) { pushUndo(); state.floor = f.dataset.floor; render(); } return; }
    const mm = e.target.closest('[data-minimi]'); if (mm) {
      const idx = state.items.findIndex((x) => isMinimi(x.kind));
      if (idx >= 0 && state.items[idx].kind !== mm.dataset.minimi) { pushUndo(); state.items[idx].kind = mm.dataset.minimi; clamp(state.items[idx]); render(); }
      return;
    }
    const actBtn = e.target.closest('[data-act]'); if (actBtn) doAction(actBtn.dataset.act);
  });
  msgInput.addEventListener('input', () => { state.message = msgInput.value; render(); });
  render(); fitRoom();
});
