document.addEventListener('DOMContentLoaded', () => {
  const roomEl = document.querySelector('[data-room]');
  const layer = document.getElementById('roomLayer');
  const statusEl = document.querySelector('[data-status]');
  const msgInput = document.getElementById('messageInput');
  if (!roomEl || !layer) return;
  const username = roomEl.dataset.room;
  let catalog = null, draft = null, saved = null, savedVersion = 0;
  let selected = -1, undoStack = [], redoStack = [], statusOverride = null;
  const BY = new Map();
  const pct = (v, t) => (v / t * 100).toFixed(4) + '%';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const snap = () => ({ wall: draft.wall, floor: draft.floor, message: draft.message, items: clone(draft.items) });
  function pushUndo() { undoStack.push(snap()); if (undoStack.length > 100) undoStack.shift(); redoStack = []; statusOverride = null; }
  function isDirty() { return saved && JSON.stringify(snap()) !== JSON.stringify(saved); }
  function setStatus(t) { statusOverride = t; if (statusEl) statusEl.textContent = t; }
  function refreshStatus() {
    if (!statusEl) return;
    if (statusOverride !== null) { statusEl.textContent = statusOverride; return; }
    statusEl.textContent = !draft ? '불러오는 중…' : (isDirty() ? '저장 안 됨' : '저장했습니다');
  }
  const S = (inner, w, h) => `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">${inner}</svg>`;
  function furnitureSvg(kind) {
    const d = BY.get(kind); if (!d) return '';
    const w = d.w, h = d.h;
    const map = {
      bed: `<rect x="2" y="${h-22}" width="${w-4}" height="18" rx="6" fill="#8b5a2b"/><rect x="6" y="${h-38}" width="${w-12}" height="16" rx="7" fill="#ff9fc3"/><rect x="10" y="${h-34}" width="34" height="11" rx="5" fill="#fff"/><rect x="6" y="${h-22}" width="${w-12}" height="6" fill="#fff0f6"/>`,
      sofa: `<rect x="4" y="${h-32}" width="${w-8}" height="26" rx="10" fill="#7ec3ee"/><rect x="4" y="12" width="${w-8}" height="26" rx="10" fill="#5aa9dc"/><rect x="${w/2-3}" y="14" width="6" height="24" fill="#4a93c9"/><rect x="14" y="${h-30}" width="14" height="22" rx="6" fill="#ffcf7a"/><rect x="${w-28}" y="${h-30}" width="14" height="22" rx="6" fill="#ffcf7a"/>`,
      desk: `<rect x="3" y="8" width="${w-6}" height="8" rx="3" fill="#b07a45"/><rect x="8" y="16" width="6" height="${h-16}" fill="#8b5a2b"/><rect x="${w-14}" y="16" width="6" height="${h-16}" fill="#8b5a2b"/><rect x="8" y="${h-16}" width="${w-16}" height="10" fill="#9a6838"/><rect x="${w/2-16}" y="20" width="32" height="10" rx="2" fill="#ffe9a8" stroke="#d9a441"/>`,
      chair: `<path d="M8 4 Q${w/2} 0 ${w-8} 4 L${w-8} ${h-18} L8 ${h-18} Z" fill="#ff8a5c"/><rect x="12" y="${h-16}" width="6" height="12" fill="#8b5a2b"/><rect x="${w-18}" y="${h-16}" width="6" height="12" fill="#8b5a2b"/>`,
      bookshelf: `<rect x="3" y="2" width="${w-6}" height="${h-4}" rx="3" fill="#8b5a2b"/><rect x="7" y="6" width="${w-14}" height="${h-12}" fill="#c99a63"/>${[0,1,2].map(i=>`<rect x="7" y="${8+i*28}" width="${w-14}" height="4" fill="#8b5a2b"/><rect x="10" y="${14+i*28}" width="7" height="16" fill="#e74c3c"/><rect x="19" y="${15+i*28}" width="6" height="15" fill="#2ecc71"/><rect x="27" y="${13+i*28}" width="8" height="17" fill="#f1c40f"/>`).join('')}`,
      tv: `<rect x="4" y="4" width="${w-8}" height="${h-20}" rx="4" fill="#333"/><rect x="9" y="9" width="${w-18}" height="${h-30}" fill="#aee3ff"/><path d="M12 ${h-24} L${w-16} 14 L${w-12} 18 L16 ${h-20} Z" fill="#fff" opacity=".7"/>`,
      computer: `<rect x="${w/2-24}" y="4" width="48" height="34" rx="3" fill="#333"/><rect x="${w/2-19}" y="9" width="38" height="24" fill="#cfefff"/><rect x="${w/2-4}" y="38" width="8" height="6" fill="#666"/><rect x="${w/2-20}" y="44" width="40" height="6" rx="3" fill="#888"/>`,
      lamp: `<path d="M${w/2} 4 L${w-4} ${h-34} L4 ${h-34} Z" fill="#ffd166" stroke="#e0a81e" stroke-width="2"/><rect x="${w/2-4}" y="${h-34}" width="8" height="18" fill="#999"/><ellipse cx="${w/2}" cy="${h-4}" rx="12" ry="4" fill="#777"/>`,
      plant: `<path d="M${w/2} 6 Q${w/2-14} 18 ${w/2-10} 30 M${w/2} 6 Q${w/2} 16 ${w/2} 28 M${w/2} 6 Q${w/2+14} 18 ${w/2+10} 30" stroke="#3e9b4f" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="${w/2-12}" cy="12" rx="8" ry="5" fill="#5cb85c"/><ellipse cx="${w/2+12}" cy="12" rx="8" ry="5" fill="#5cb85c"/><ellipse cx="${w/2}" cy="8" rx="8" ry="5" fill="#7ccb7c"/><path d="M${w/2-12} 30 L${w/2+12} 30 L${w/2+8} ${h-4} L${w/2-8} ${h-4} Z" fill="#e67e6e"/>`,
      teddy: `<circle cx="${w/2-12}" cy="10" r="7" fill="#c98d5a"/><circle cx="${w/2+12}" cy="10" r="7" fill="#c98d5a"/><circle cx="${w/2}" cy="18" r="13" fill="#d9a06a"/><circle cx="${w/2-5}" cy="16" r="2" fill="#333"/><circle cx="${w/2+5}" cy="16" r="2" fill="#333"/><ellipse cx="${w/2}" cy="21" rx="5" ry="3.5" fill="#f0d0a8"/><path d="M${w/2-8} 30 Q${w/2} 42 ${w/2+8} 30 L${w/2+6} ${h-6} L${w/2-6} ${h-6} Z" fill="#c98d5a"/>`,
      rug: `<rect x="3" y="3" width="${w-6}" height="${h-6}" rx="8" fill="#ff8a9e"/><rect x="10" y="10" width="${w-20}" height="${h-20}" rx="6" fill="#ffd6e0"/><circle cx="${w/2}" cy="${h/2}" r="12" fill="#fff" opacity=".8"/>`,
      window: `<rect x="3" y="3" width="${w-6}" height="${h-6}" rx="4" fill="#8fb8d8"/><rect x="8" y="8" width="${w-16}" height="${h-16}" fill="#bde8ff"/><circle cx="${w-20}" cy="18" r="8" fill="#ffd166"/><line x1="${w/2}" y1="8" x2="${w/2}" y2="${h-8}" stroke="#8fb8d8" stroke-width="4"/><line x1="8" y1="${h/2}" x2="${w-8}" y2="${h/2}" stroke="#8fb8d8" stroke-width="4"/>`,
    };
    return S(map[kind] || '', w, h);
  }
  function minimiSvg(kind) {
    const d = BY.get(kind); if (!d) return '';
    const w = d.w, h = d.h, cx = w / 2;
    const hair = kind === 'minimi-4' ? '#dfe6ee' : kind === 'minimi-2' ? '#7a4a21' : '#333';
    const shirt = { 'minimi-1': '#ff7aa2', 'minimi-2': '#5aa9dc', 'minimi-3': '#ff9f2e', 'minimi-4': '#9b7ed9' }[kind] || '#7ec3ee';
    let top = '';
    if (kind === 'minimi-1') top = `<path d="M${cx-14} 16 Q${cx} 2 ${cx+14} 16 L${cx+14} 30 Q${cx} 22 ${cx-14} 30 Z" fill="${hair}"/>`;
    else if (kind === 'minimi-2') top = `<path d="M${cx-14} 18 Q${cx} 0 ${cx+14} 18 L${cx+14} 34 L${cx-14} 34 Z" fill="${hair}"/>`;
    else if (kind === 'minimi-3') top = `<path d="M${cx-13} 18 Q${cx} 6 ${cx+13} 18 L${cx+13} 26 L${cx-13} 26 Z" fill="${hair}"/><rect x="${cx-16}" y="10" width="32" height="9" rx="4.5" fill="#e63946"/>`;
    else top = `<path d="M${cx-14} 16 Q${cx} 4 ${cx+14} 16 L${cx+14} 28 Q${cx} 20 ${cx-14} 28 Z" fill="${hair}"/>`;
    const face = kind === 'minimi-4'
      ? `<circle cx="${cx-6}" cy="22" r="6" fill="none" stroke="#333" stroke-width="1.6"/><circle cx="${cx+6}" cy="22" r="6" fill="none" stroke="#333" stroke-width="1.6"/>`
      : `<circle cx="${cx-6}" cy="22" r="2" fill="#333"/><circle cx="${cx+6}" cy="22" r="2" fill="#333"/>`;
    return S(`<circle cx="${cx}" cy="21" r="14" fill="#ffe0bd"/>${top}${face}<path d="M${cx-4} 29 Q${cx} 32 ${cx+4} 29" stroke="#c47a5a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M${cx-11} 36 Q${cx} 33 ${cx+11} 36 L${cx+13} ${h-24} Q${cx} ${h-18} ${cx-13} ${h-24} Z" fill="${shirt}"/><circle cx="${cx-14}" cy="${h-18}" r="5" fill="#ffe0bd"/><circle cx="${cx+14}" cy="${h-18}" r="5" fill="#ffe0bd"/><rect x="${cx-11}" y="${h-24}" width="8" height="10" fill="#4a6fa5"/><rect x="${cx+3}" y="${h-24}" width="8" height="10" fill="#4a6fa5"/><ellipse cx="${cx-7}" cy="${h-3}" rx="6" ry="3.2" fill="#333"/><ellipse cx="${cx+7}" cy="${h-3}" rx="6" ry="3.2" fill="#333"/>`, w, h);
  }
  const itemSvg = (it) => catalog.minimis.some((m) => m.kind === it.kind) ? minimiSvg(it.kind) : furnitureSvg(it.kind);
  const isMinimi = (k) => catalog && catalog.minimis.some((m) => m.kind === k);
  function clampItem(it) {
    const d = BY.get(it.kind); if (!d) return;
    it.x = Math.max(0, Math.min(540 - d.w, Math.round(it.x)));
    it.y = Math.max(0, Math.min(270 - d.h, Math.round(it.y)));
  }
  function render() {
    if (!catalog || !draft) return;
    roomEl.className = `room wall-${draft.wall}`;
    const floorEl = roomEl.querySelector('.room-floor');
    if (floorEl) floorEl.className = `room-floor floor-${draft.floor}`;
    let html = draft.items.map((it, i) => {
      const d = BY.get(it.kind);
      return `<div class="room-item" data-item="${i}" data-kind="${it.kind}"${it.flip ? ' data-flip="1"' : ''}${i === selected ? ' data-selected="1"' : ''} style="left:${pct(it.x, 540)};top:${pct(it.y, 270)};width:${pct(d.w, 540)};height:${pct(d.h, 270)}"><div class="room-item-inner${it.flip ? ' flipped' : ''}">${itemSvg(it)}</div></div>`;
    }).join('');
    const mi = draft.items.findIndex((it) => isMinimi(it.kind));
    if (draft.message && mi >= 0) {
      const it = draft.items[mi], d = BY.get(it.kind);
      const bl = Math.max(4, Math.min(540 - 168, it.x));
      const bt = it.y >= 72 ? Math.max(4, it.y - 42) : Math.min(270 - 44, it.y + d.h + 6);
      const safe = draft.message.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      html += `<div class="speech-bubble" data-message style="left:${pct(bl, 540)};top:${pct(bt, 270)};width:${pct(168, 540)}">${safe}</div>`;
    }
    layer.innerHTML = html;
    layer.querySelectorAll('.room-item').forEach((el) => el.addEventListener('pointerdown', (e) => onItemDown(e, Number(el.dataset.item))));
    document.querySelectorAll('[data-wall]').forEach((b) => b.classList.toggle('active', b.dataset.wall === draft.wall));
    document.querySelectorAll('[data-floor]').forEach((b) => b.classList.toggle('active', b.dataset.floor === draft.floor));
    document.querySelectorAll('[data-minimi]').forEach((b) => {
      const cur = draft.items.find((it) => isMinimi(it.kind));
      b.classList.toggle('active', cur && cur.kind === b.dataset.minimi);
    });
    if (msgInput && msgInput.value !== draft.message) msgInput.value = draft.message;
    refreshStatus();
  }
  function renderPicks() {
    const wallRow = document.getElementById('wallRow'), floorRow = document.getElementById('floorRow');
    const minimiRow = document.getElementById('minimiRow'), furRow = document.getElementById('furnitureRow');
    wallRow.innerHTML = catalog.walls.map((x) => `<button type="button" class="pick-btn" data-wall="${x.id}"><span class="swatch wall-${x.id}"></span>${x.name}</button>`).join('');
    floorRow.innerHTML = catalog.floors.map((x) => `<button type="button" class="pick-btn" data-floor="${x.id}"><span class="swatch floor-${x.id}"></span>${x.name}</button>`).join('');
    minimiRow.innerHTML = catalog.minimis.map((x) => `<button type="button" class="pick-btn" data-minimi="${x.kind}">${minimiSvg(x.kind)}<span>${x.name}</span></button>`).join('');
    furRow.innerHTML = catalog.furniture.map((x) => `<button type="button" class="pick-btn" data-add="${x.kind}">${furnitureSvg(x.kind)}<span>${x.name}</span></button>`).join('');
    wallRow.querySelectorAll('[data-wall]').forEach((b) => b.addEventListener('click', () => { pushUndo(); draft.wall = b.dataset.wall; render(); }));
    floorRow.querySelectorAll('[data-floor]').forEach((b) => b.addEventListener('click', () => { pushUndo(); draft.floor = b.dataset.floor; render(); }));
    minimiRow.querySelectorAll('[data-minimi]').forEach((b) => b.addEventListener('click', () => {
      pushUndo();
      const it = draft.items.find((x) => isMinimi(x.kind));
      if (it) { it.kind = b.dataset.minimi; clampItem(it); }
      render();
    }));
    furRow.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
      const def = BY.get(b.dataset.add);
      const count = draft.items.filter((x) => !isMinimi(x.kind)).length;
      if (count >= 20) { setStatus('가구는 최대 20개까지 놓을 수 있습니다'); return; }
      pushUndo();
      const it = { kind: def.kind, x: Math.round(270 - def.w / 2 + ((count % 4) - 1.5) * 28), y: 150 + (count % 3) * 16, flip: false };
      clampItem(it);
      draft.items.push(it); selected = draft.items.length - 1; render();
    }));
  }
  function toRoomCoords(e) {
    const r = roomEl.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * 540, y: (e.clientY - r.top) / r.height * 270 };
  }
  function onItemDown(e, idx) {
    e.preventDefault();
    selected = idx;
    const it = draft.items[idx];
    const start = toRoomCoords(e);
    const off = { x: start.x - it.x, y: start.y - it.y };
    const before = snap();
    const el = e.currentTarget;
    try { el.setPointerCapture(e.pointerId); } catch {}
    el.classList.add('dragging');
    const move = (ev) => {
      const p = toRoomCoords(ev);
      it.x = Math.round(p.x - off.x); it.y = Math.round(p.y - off.y);
      clampItem(it);
      el.style.left = pct(it.x, 540); el.style.top = pct(it.y, 270);
      statusOverride = null; refreshStatus();
    };
    const up = () => {
      el.classList.remove('dragging');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (JSON.stringify(before.items) !== JSON.stringify(draft.items)) {
        undoStack.push(before); if (undoStack.length > 100) undoStack.shift(); redoStack = [];
      }
      render();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    renderSelectionOnly();
  }
  function renderSelectionOnly() {
    layer.querySelectorAll('.room-item').forEach((el) => {
      if (Number(el.dataset.item) === selected) el.setAttribute('data-selected', '1'); else el.removeAttribute('data-selected');
    });
  }
  layer.addEventListener('pointerdown', (e) => {
    if (e.target === layer || e.target.classList.contains('room-floor')) { selected = -1; renderSelectionOnly(); refreshStatus(); }
  });
  document.querySelectorAll('[data-act]').forEach((btn) => btn.addEventListener('click', async () => {
    const act = btn.dataset.act;
    if (act === 'undo') { if (!undoStack.length) return; redoStack.push(snap()); draft = undoStack.pop(); selected = -1; statusOverride = null; render(); return; }
    if (act === 'redo') { if (!redoStack.length) return; undoStack.push(snap()); draft = redoStack.pop(); selected = -1; statusOverride = null; render(); return; }
    if (act === 'save') { await save(); return; }
    if (act === 'cancel') { await loadRoom(); return; }
    if (selected < 0 || !draft.items[selected]) return;
    if (act === 'front' && selected < draft.items.length - 1) { pushUndo(); [draft.items[selected], draft.items[selected + 1]] = [draft.items[selected + 1], draft.items[selected]]; selected++; render(); }
    else if (act === 'back' && selected > 0) { pushUndo(); [draft.items[selected], draft.items[selected - 1]] = [draft.items[selected - 1], draft.items[selected]]; selected--; render(); }
    else if (act === 'flip') { pushUndo(); draft.items[selected].flip = !draft.items[selected].flip; render(); }
    else if (act === 'remove') {
      if (isMinimi(draft.items[selected].kind)) { setStatus('미니미는 뺄 수 없습니다'); return; }
      pushUndo(); draft.items.splice(selected, 1); selected = -1; render();
    }
  }));
  async function save() {
    setStatus('저장 중…');
    try {
      const res = await fetch(`/api/miniroom/${encodeURIComponent(username)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: savedVersion, wall: draft.wall, floor: draft.floor, message: draft.message, items: draft.items }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setStatus(data.error || '저장이 거부되었습니다'); return; }
      savedVersion = data.version; saved = snap(); statusOverride = null; refreshStatus();
    } catch { setStatus('저장에 실패했습니다'); }
  }
  async function loadRoom() {
    const res = await fetch(`/api/miniroom/${encodeURIComponent(username)}`);
    if (!res.ok) { setStatus('방을 불러오지 못했습니다'); return; }
    const data = await res.json();
    savedVersion = data.version;
    draft = { wall: data.wall, floor: data.floor, message: data.message, items: data.items };
    saved = snap(); selected = -1; undoStack = []; redoStack = []; statusOverride = null; render();
  }
  if (msgInput) msgInput.addEventListener('input', () => { if (!draft) return; draft.message = msgInput.value; statusOverride = null; renderBubbleOnly(); refreshStatus(); });
  function renderBubbleOnly() { render(); if (document.activeElement === msgInput) { msgInput.focus(); msgInput.setSelectionRange(msgInput.value.length, msgInput.value.length); } }
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); document.querySelector('[data-act="undo"]')?.click(); return; }
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')) { e.preventDefault(); document.querySelector('[data-act="redo"]')?.click(); return; }
    if (selected < 0 || !draft || !draft.items[selected]) return;
    const step = e.shiftKey ? 1 : 5;
    const it = draft.items[selected];
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); pushUndo();
      if (e.key === 'ArrowLeft') it.x -= step; if (e.key === 'ArrowRight') it.x += step;
      if (e.key === 'ArrowUp') it.y -= step; if (e.key === 'ArrowDown') it.y += step;
      clampItem(it); render(); return;
    }
    if (e.key === 'Delete') {
      if (isMinimi(it.kind)) { setStatus('미니미는 뺄 수 없습니다'); return; }
      e.preventDefault(); pushUndo(); draft.items.splice(selected, 1); selected = -1; render();
    }
  });
  (async () => {
    try {
      const [cRes, rRes] = await Promise.all([fetch('/api/miniroom-catalog'), fetch(`/api/miniroom/${encodeURIComponent(username)}`)]);
      catalog = await cRes.json();
      catalog.furniture.forEach((d) => BY.set(d.kind, d));
      catalog.minimis.forEach((d) => BY.set(d.kind, d));
      const data = await rRes.json();
      savedVersion = data.version;
      draft = { wall: data.wall, floor: data.floor, message: data.message, items: data.items };
      saved = snap();
      renderPicks(); render();
    } catch { setStatus('불러오지 못했습니다'); }
  })();
});
