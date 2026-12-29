'use strict';
const roomEl = document.querySelector('[data-room]');
const statusEl = document.querySelector('[data-status]');
const msgInput = document.querySelector('input[name="message"]');
if (roomEl && statusEl) {
  const owner = roomEl.dataset.room;
  const initial = JSON.parse(document.getElementById('miniroom-state').textContent);
  const art = JSON.parse(document.getElementById('miniroom-art').textContent);
  let catalog = null;
  const state = { version: initial.version || 0, wall: initial.wall, floor: initial.floor, message: initial.message || '', items: JSON.parse(JSON.stringify(initial.items || [])) };
  let saved = snapshotAll();
  let selected = null;
  let undoStack = [], redoStack = [];
  function snapshotAll() { return { version: state.version, wall: state.wall, floor: state.floor, message: state.message, items: JSON.parse(JSON.stringify(state.items)) }; }
  function snapshotEdit() { return { wall: state.wall, floor: state.floor, items: JSON.parse(JSON.stringify(state.items)) }; }
  function dims(kind) { const d = catalog ? [...catalog.furniture, ...catalog.minimis].find((x) => x.kind === kind) : null; return d || { w: 40, h: 40 }; }
  const isMinimi = (k) => (catalog ? catalog.minimis.some((m) => m.kind === k) : k.startsWith('minimi-'));
  function clamp(it) { const d = dims(it.kind); it.x = Math.max(0, Math.min(540 - d.w, Math.round(it.x))); it.y = Math.max(0, Math.min(270 - d.h, Math.round(it.y))); }
  function isDirty() { return JSON.stringify({ wall: state.wall, floor: state.floor, message: state.message, items: state.items }) !== JSON.stringify({ wall: saved.wall, floor: saved.floor, message: saved.message, items: saved.items }); }
  function setStatus(text) { statusEl.textContent = text; }
  function refreshStatus() { setStatus(isDirty() ? '저장 안 됨' : '저장했습니다'); }
  function render() {
    roomEl.className = `room wall-${state.wall}`;
    let html = `<div class="room-floor floor-${state.floor}"></div>`;
    state.items.forEach((it, idx) => {
      const d = dims(it.kind);
      html += `<div class="room-item${it.flip ? ' flipped' : ''}" data-item="${idx}" data-kind="${it.kind}"${it.flip ? ' data-flip="1"' : ''}${selected === idx ? ' data-selected="1"' : ''} tabindex="0" style="left:${(it.x / 540 * 100).toFixed(4)}%;top:${(it.y / 270 * 100).toFixed(4)}%;width:${(d.w / 540 * 100).toFixed(4)}%;height:${(d.h / 270 * 100).toFixed(4)}%">${art[it.kind] || ''}</div>`;
    });
    if (state.message) {
      const mi = state.items.findIndex((it) => isMinimi(it.kind));
      const it = state.items[mi]; const d = it ? dims(it.kind) : null;
      let left = 50, top = 20;
      if (it && d) { left = Math.min(78, Math.max(2, ((it.x + d.w / 2) / 540) * 100 - 12)); top = Math.max(1, (it.y / 270) * 100 - 18); }
      html += `<div class="room-bubble" data-message style="left:${left.toFixed(2)}%;top:${top.toFixed(2)}%"></div>`;
    }
    roomEl.innerHTML = html;
    const bubble = roomEl.querySelector('[data-message]');
    if (bubble) bubble.textContent = state.message;
    document.querySelectorAll('[data-wall]').forEach((b) => b.classList.toggle('current', b.dataset.wall === state.wall));
    document.querySelectorAll('[data-floor]').forEach((b) => b.classList.toggle('current', b.dataset.floor === state.floor));
    document.querySelectorAll('[data-minimi]').forEach((b) => b.classList.toggle('current', state.items.find((it) => isMinimi(it.kind))?.kind === b.dataset.minimi));
    refreshStatus();
  }
  function pushHistory() { undoStack.push(snapshotEdit()); redoStack = []; }
  function applySnapshot(snap) { state.wall = snap.wall; state.floor = snap.floor; state.items = JSON.parse(JSON.stringify(snap.items)); selected = null; render(); }
  function doUndo() { if (!undoStack.length) return; redoStack.push(snapshotEdit()); applySnapshot(undoStack.pop()); }
  function doRedo() { if (!redoStack.length) return; undoStack.push(snapshotEdit()); applySnapshot(redoStack.pop()); }
  roomEl.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.room-item');
    if (!el) { selected = null; render(); return; }
    const idx = Number(el.dataset.item); const it = state.items[idx];
    if (!it) return;
    selected = idx;
    const rect = roomEl.getBoundingClientRect();
    const startX = e.clientX, startY = e.clientY;
    const orig = { x: it.x, y: it.y };
    const before = snapshotEdit();
    let moved = false;
    try { el.setPointerCapture(e.pointerId); } catch {}
    const move = (ev) => {
      const dx = Math.round((ev.clientX - startX) / rect.width * 540);
      const dy = Math.round((ev.clientY - startY) / rect.height * 270);
      if (dx || dy) moved = true;
      it.x = orig.x + dx; it.y = orig.y + dy; clamp(it);
      el.style.left = (it.x / 540 * 100).toFixed(4) + '%';
      el.style.top = (it.y / 270 * 100).toFixed(4) + '%';
      el.dataset.selected = '1';
    };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      if (moved) { undoStack.push(before); redoStack = []; }
      render();
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    e.preventDefault();
  });
  document.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '')) return;
    const step = e.shiftKey ? 1 : 5;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); doRedo(); return; }
    if (selected === null || !state.items[selected]) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (isMinimi(state.items[selected].kind)) { setStatus('미니미는 빼지 못합니다'); return; }
      e.preventDefault(); pushHistory(); state.items.splice(selected, 1); selected = null; render(); return;
    }
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (delta) { e.preventDefault(); pushHistory(); const it = state.items[selected]; it.x += delta[0]; it.y += delta[1]; clamp(it); render(); }
  });
  document.querySelectorAll('[data-wall]').forEach((b) => b.addEventListener('click', () => { pushHistory(); state.wall = b.dataset.wall; render(); }));
  document.querySelectorAll('[data-floor]').forEach((b) => b.addEventListener('click', () => { pushHistory(); state.floor = b.dataset.floor; render(); }));
  document.querySelectorAll('[data-minimi]').forEach((b) => b.addEventListener('click', () => {
    const it = state.items.find((x) => isMinimi(x.kind)); if (!it || it.kind === b.dataset.minimi) return;
    pushHistory(); it.kind = b.dataset.minimi; clamp(it); render();
  }));
  document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
    const kind = b.dataset.add;
    if (state.items.filter((it) => !isMinimi(it.kind)).length >= 20) { setStatus('가구는 20개까지 놓을 수 있습니다'); return; }
    const d = dims(kind); const n = state.items.length;
    pushHistory();
    state.items.push({ kind, x: Math.round(200 + (n % 5) * 22), y: Math.round(110 + (n % 4) * 18), flip: false });
    clamp(state.items[state.items.length - 1]); selected = state.items.length - 1; render();
  }));
  document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.act;
    if (act === 'undo') return doUndo();
    if (act === 'redo') return doRedo();
    if (act === 'save') {
      setStatus('저장 중...');
      try {
        const res = await fetch(`/api/miniroom/${encodeURIComponent(owner)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: state.version, wall: state.wall, floor: state.floor, message: state.message, items: state.items }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { setStatus('저장에 실패했습니다: ' + (data.error || res.status)); return; }
        state.version = data.version; saved = snapshotAll(); setStatus('저장했습니다');
      } catch { setStatus('저장에 실패했습니다'); }
      return;
    }
    if (act === 'cancel') {
      try {
        const res = await fetch(`/api/miniroom/${encodeURIComponent(owner)}`);
        if (res.ok) {
          const data = await res.json();
          state.version = data.version; state.wall = data.wall; state.floor = data.floor; state.message = data.message;
          state.items = data.items; undoStack = []; redoStack = []; selected = null;
          if (msgInput) msgInput.value = state.message;
          render(); return;
        }
      } catch {}
      state.wall = saved.wall; state.floor = saved.floor; state.message = saved.message; state.items = JSON.parse(JSON.stringify(saved.items));
      undoStack = []; redoStack = []; selected = null;
      if (msgInput) msgInput.value = state.message;
      render(); return;
    }
    if (selected === null || !state.items[selected]) { setStatus('먼저 방 안의 것을 골라 주세요'); return; }
    const it = state.items[selected];
    if (act === 'front' && selected < state.items.length - 1) { pushHistory(); [state.items[selected], state.items[selected + 1]] = [state.items[selected + 1], state.items[selected]]; selected += 1; render(); }
    else if (act === 'back' && selected > 0) { pushHistory(); [state.items[selected], state.items[selected - 1]] = [state.items[selected - 1], state.items[selected]]; selected -= 1; render(); }
    else if (act === 'flip') { pushHistory(); it.flip = !it.flip; render(); }
    else if (act === 'remove') {
      if (isMinimi(it.kind)) { setStatus('미니미는 빼지 못합니다'); return; }
      pushHistory(); state.items.splice(selected, 1); selected = null; render();
    }
  }));
  if (msgInput) msgInput.addEventListener('input', () => { state.message = msgInput.value; refreshStatus(); render(); });
  fetch('/api/miniroom-catalog').then((r) => r.json()).then((c) => { catalog = c; render(); }).catch(() => render());
  render();
}
