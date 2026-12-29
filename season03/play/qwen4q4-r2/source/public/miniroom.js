'use strict';
(function () {
  if (typeof document === 'undefined') return;
  const CAT = window.MR_CATALOG;
  const ART = window.MR_ART || (CAT ? null : null);
  if (!CAT || !window.MR_ART) return;
  const MR = window.MR_ART;

  const roomEl = document.querySelector('.room[data-room]');
  if (!roomEl) return;
  const owner = roomEl.getAttribute('data-room');
  const fitEl = document.getElementById('mr-fit');
  const scalerEl = document.getElementById('mr-scaler');
  const msgEl = document.getElementById('mr-message');
  const statusEl = document.querySelector('[data-status]');

  const ROOM = CAT.room;
  const FURN = new Map(CAT.furniture.map((f) => [f.kind, f]));
  const MINIMI = new Map(CAT.minimis.map((m) => [m.kind, m]));
  const WALL_IDS = new Set(CAT.walls.map((w) => w.id));
  const FLOOR_IDS = new Set(CAT.floors.map((f) => f.id));

  function sizeOf(kind) {
    if (FURN.has(kind)) return { w: FURN.get(kind).w, h: FURN.get(kind).h };
    if (MINIMI.has(kind)) return { w: MINIMI.get(kind).w, h: MINIMI.get(kind).h };
    return { w: 40, h: 40 };
  }
  function isMinimi(kind) { return MINIMI.has(kind); }
  function artOf(kind) { return isMinimi(kind) ? MR.minimiSvg(kind) : MR.furnitureSvg(kind); }

  // ----- 상태 -----
  let state = { wall: roomEl.getAttribute('data-wall') || 'wall-1', floor: roomEl.getAttribute('data-floor') || 'floor-1', message: msgEl ? msgEl.value : '', items: [], version: 0 };
  let visitors = [];
  let selected = -1;
  let history = [];
  let future = [];
  let savedCore = null;
  let rejected = false;
  let savedOnce = false;
  let scale = 1;

  function coreOf(s) {
    return { wall: s.wall, floor: s.floor, message: s.message, items: s.items.map((it) => ({ kind: it.kind, x: it.x, y: it.y, flip: it.flip })) };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function coreKey(c) { return JSON.stringify(c); }
  function isDirty() { return savedCore != null && coreKey(coreOf(state)) !== coreKey(savedCore); }

  function clampItem(it) {
    const size = sizeOf(it.kind);
    it.x = Math.max(0, Math.min(Math.round(it.x), ROOM.w - size.w));
    it.y = Math.max(0, Math.min(Math.round(it.y), ROOM.h - size.h));
    return it;
  }

  function pushHistory() {
    history.push(coreOf(state));
    if (history.length > 50) history.shift();
    future = [];
  }

  // ----- 그리기 -----
  function render() {
    roomEl.classList.toggle('wall-none', true);
    roomEl.setAttribute('data-wall', state.wall);
    roomEl.setAttribute('data-floor', state.floor);

    let wallEl = roomEl.querySelector('.room-wall');
    let floorEl = roomEl.querySelector('.room-floor');
    if (wallEl) { wallEl.className = `room-wall ${state.wall}`; }
    if (floorEl) { floorEl.className = `room-floor ${state.floor}`; }

    const oldItems = roomEl.querySelectorAll('.room-item');
    oldItems.forEach((el) => el.remove());
    const anchor = roomEl.querySelector('.room-bubble');
    if (anchor) anchor.remove();
    roomEl.querySelectorAll('.room-visitor').forEach((el) => el.remove());

    const frag = document.createDocumentFragment();
    state.items.forEach((it, i) => {
      const size = sizeOf(it.kind);
      const el = document.createElement('div');
      el.className = 'room-item room-item-editable';
      el.setAttribute('data-item', String(i));
      el.setAttribute('data-kind', it.kind);
      if (it.flip) el.setAttribute('data-flip', '1');
      if (i === selected) el.setAttribute('data-selected', '1');
      el.style.left = `${it.x}px`;
      el.style.top = `${it.y}px`;
      el.style.width = `${size.w}px`;
      el.style.height = `${size.h}px`;
      const art = document.createElement('div');
      art.className = 'room-art' + (it.flip ? ' flipped' : '');
      art.innerHTML = artOf(it.kind);
      el.appendChild(art);
      frag.appendChild(el);
    });
    const bubbleAnchor = roomEl.querySelector('.room-base');
    roomEl.insertBefore(frag, bubbleAnchor ? bubbleAnchor.nextSibling : null);

    visitors.forEach((v, i) => {
      const size = sizeOf(v.kind);
      const left = Math.min(300 + i * 56, ROOM.w - size.w - 4);
      const top = ROOM.h - size.h - 6;
      const el = document.createElement('div');
      el.className = 'room-visitor';
      el.setAttribute('data-visitor', v.username);
      el.setAttribute('title', v.nickname);
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      el.style.width = `${size.w}px`;
      el.style.height = `${size.h}px`;
      const art = document.createElement('div');
      art.className = 'room-art';
      art.innerHTML = artOf(v.kind);
      el.appendChild(art);
      const name = document.createElement('span');
      name.className = 'visitor-name';
      name.textContent = v.nickname;
      el.appendChild(name);
      roomEl.appendChild(el);
    });

    if (state.message) {
      const b = document.createElement('div');
      b.className = 'room-bubble';
      b.setAttribute('data-message', state.message);
      let left = 6, top = 4;
      const anchorItem = state.items.find((it) => isMinimi(it.kind)) || state.items[0];
      if (anchorItem) {
        const size = sizeOf(anchorItem.kind);
        left = Math.max(6, Math.min(Math.round(anchorItem.x + size.w / 2 - 80), ROOM.w - 166));
        top = Math.max(4, anchorItem.y - 40);
      }
      b.style.left = `${left}px`;
      b.style.top = `${top}px`;
      b.textContent = state.message;
      roomEl.appendChild(b);
    }

    document.querySelectorAll('[data-wall]').forEach((el) => {
      if (el.hasAttribute('data-wall')) el.classList.toggle('mr-active', el.getAttribute('data-wall') === state.wall);
    });
    document.querySelectorAll('[data-floor]').forEach((el) => {
      el.classList.toggle('mr-active', el.getAttribute('data-floor') === state.floor);
    });
    document.querySelectorAll('[data-minimi]').forEach((el) => {
      const cur = state.items.find((it) => isMinimi(it.kind));
      el.classList.toggle('mr-active', !!cur && cur.kind === el.getAttribute('data-minimi'));
    });
    if (msgEl && msgEl.value !== state.message) msgEl.value = state.message;
    updateStatus();
  }

  function updateStatus() {
    if (!statusEl) return;
    if (rejected) { statusEl.textContent = rejectedReason; return; }
    if (isDirty()) { statusEl.textContent = '저장 안 됨'; return; }
    statusEl.textContent = savedOnce ? '저장했습니다' : '';
  }
  let rejectedReason = '';

  // ----- 크기 맞추기 -----
  function rescale() {
    if (!fitEl || !scalerEl) return;
    const w = fitEl.clientWidth || ROOM.w;
    scale = Math.min(1, w / ROOM.w);
    scalerEl.style.transform = `scale(${scale})`;
    fitEl.style.height = `${Math.round(ROOM.h * scale)}px`;
  }

  // ----- 선택 -----
  function selectItem(i) {
    selected = i;
    roomEl.querySelectorAll('.room-item').forEach((el, idx) => {
      if (idx === i) el.setAttribute('data-selected', '1');
      else el.removeAttribute('data-selected');
    });
  }

  // ----- 동작 -----
  function act(name) {
    if (name === 'save') return save();
    if (name === 'cancel') return cancel();
    if (name === 'undo') return undo();
    if (name === 'redo') return redo();

    const it = state.items[selected];
    if (!it) { rejected = false; rejectedReason = ''; updateStatus(); statusEl.textContent = '먼저 방 안의 것을 누르세요'; return; }

    if (name === 'front') {
      if (selected < state.items.length - 1) {
        pushHistory();
        [state.items[selected], state.items[selected + 1]] = [state.items[selected + 1], state.items[selected]];
        selected += 1;
        rejected = false;
        render();
      }
    } else if (name === 'back') {
      if (selected > 0) {
        pushHistory();
        [state.items[selected], state.items[selected - 1]] = [state.items[selected - 1], state.items[selected]];
        selected -= 1;
        rejected = false;
        render();
      }
    } else if (name === 'flip') {
      pushHistory();
      it.flip = !it.flip;
      rejected = false;
      render();
    } else if (name === 'remove') {
      if (isMinimi(it.kind)) {
        statusEl.textContent = '미니미는 뺄 수 없어요';
        return;
      }
      pushHistory();
      state.items.splice(selected, 1);
      selected = -1;
      rejected = false;
      render();
    }
  }

  function undo() {
    if (!history.length) return;
    future.push(coreOf(state));
    state = Object.assign(state, history.pop());
    selected = -1;
    rejected = false;
    render();
  }
  function redo() {
    if (!future.length) return;
    history.push(coreOf(state));
    state = Object.assign(state, future.pop());
    selected = -1;
    rejected = false;
    render();
  }

  function save() {
    const payload = {
      version: state.version,
      wall: state.wall,
      floor: state.floor,
      message: state.message,
      items: state.items.map((it) => ({ kind: it.kind, x: it.x, y: it.y, flip: it.flip })),
    };
    fetch(`/api/miniroom/${encodeURIComponent(owner)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (res.ok && typeof data.version === 'number') {
        state.version = data.version;
        savedCore = coreOf(state);
        rejected = false;
        rejectedReason = '';
        savedOnce = true;
        updateStatus();
      } else {
        rejected = true;
        rejectedReason = (data && data.error) || '저장하지 못했습니다';
        updateStatus();
      }
    }).catch(() => {
      rejected = true;
      rejectedReason = '네트워크 오류로 저장하지 못했습니다';
      updateStatus();
    });
  }

  function cancel() {
    if (rejected) {
      fetchRoom(true);
      return;
    }
    if (savedCore) {
      state = Object.assign(state, clone(savedCore));
      selected = -1;
      rejected = false;
      rejectedReason = '';
      render();
    }
  }

  function fetchRoom(resetAll) {
    fetch(`/api/miniroom/${encodeURIComponent(owner)}`, { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (!data) return;
        state = {
          wall: data.wall, floor: data.floor, message: data.message,
          items: data.items.map((it) => ({ kind: it.kind, x: it.x, y: it.y, flip: it.flip })),
          version: data.version,
        };
        if (Array.isArray(data.visitors)) visitors = data.visitors;
        savedCore = coreOf(state);
        selected = -1;
        rejected = false;
        rejectedReason = '';
        if (resetAll) { history = []; future = []; }
        render();
      })
      .catch(() => {});
  }

  // ----- 방 안 것 누르기/끌기 -----
  let drag = null;
  roomEl.addEventListener('pointerdown', (e) => {
    const itemEl = e.target.closest('.room-item');
    if (!itemEl) return;
    const idx = Number(itemEl.getAttribute('data-item'));
    if (!Number.isInteger(idx) || !state.items[idx]) return;
    selectItem(idx);
    e.preventDefault();
    const it = state.items[idx];
    drag = {
      idx,
      startX: e.clientX,
      startY: e.clientY,
      itemX: it.x,
      itemY: it.y,
      before: coreOf(state),
      moved: false,
    };
    try { itemEl.setPointerCapture(e.pointerId); } catch {}
  });
  roomEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const it = state.items[drag.idx];
    if (!it) return;
    const size = sizeOf(it.kind);
    const dx = (e.clientX - drag.startX) / scale;
    const dy = (e.clientY - drag.startY) / scale;
    if (Math.abs(e.clientX - drag.startX) > 2 || Math.abs(e.clientY - drag.startY) > 2) drag.moved = true;
    it.x = Math.max(0, Math.min(Math.round(drag.itemX + dx), ROOM.w - size.w));
    it.y = Math.max(0, Math.min(Math.round(drag.itemY + dy), ROOM.h - size.h));
    const el = roomEl.querySelector(`.room-item[data-item="${drag.idx}"]`);
    if (el) { el.style.left = `${it.x}px`; el.style.top = `${it.y}px`; }
    e.preventDefault();
  });
  function endDrag(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved) {
      history.push(d.before);
      if (history.length > 50) history.shift();
      future = [];
      rejected = false;
      updateStatus();
    }
  }
  roomEl.addEventListener('pointerup', endDrag);
  roomEl.addEventListener('pointercancel', endDrag);

  // ----- 키보드 -----
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const it = state.items[selected];
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
      e.preventDefault();
      redo();
      return;
    }
    if (!it) return;
    const size = sizeOf(it.kind);
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = e.shiftKey ? -1 : -5;
    else if (e.key === 'ArrowRight') dx = e.shiftKey ? 1 : 5;
    else if (e.key === 'ArrowUp') dy = e.shiftKey ? -1 : -5;
    else if (e.key === 'ArrowDown') dy = e.shiftKey ? 1 : 5;
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (isMinimi(it.kind)) { statusEl.textContent = '미니미는 뺄 수 없어요'; return; }
      pushHistory();
      state.items.splice(selected, 1);
      selected = -1;
      rejected = false;
      render();
      return;
    } else return;
    e.preventDefault();
    const nx = Math.max(0, Math.min(it.x + dx, ROOM.w - size.w));
    const ny = Math.max(0, Math.min(it.y + dy, ROOM.h - size.h));
    if (nx === it.x && ny === it.y) return;
    pushHistory();
    it.x = nx;
    it.y = ny;
    const el = roomEl.querySelector(`.room-item[data-item="${selected}"]`);
    if (el) { el.style.left = `${nx}px`; el.style.top = `${ny}px`; }
    rejected = false;
    updateStatus();
  });

  // ----- 고르기 단추 -----
  document.addEventListener('click', (e) => {
    const wallBtn = e.target.closest('[data-wall]');
    if (wallBtn && WALL_IDS.has(wallBtn.getAttribute('data-wall'))) {
      pushHistory();
      state.wall = wallBtn.getAttribute('data-wall');
      rejected = false;
      render();
      return;
    }
    const floorBtn = e.target.closest('[data-floor]');
    if (floorBtn && FLOOR_IDS.has(floorBtn.getAttribute('data-floor'))) {
      pushHistory();
      state.floor = floorBtn.getAttribute('data-floor');
      rejected = false;
      render();
      return;
    }
    const miniBtn = e.target.closest('[data-minimi]');
    if (miniBtn && MINIMI.has(miniBtn.getAttribute('data-minimi'))) {
      const cur = state.items.find((x) => isMinimi(x.kind));
      if (cur && cur.kind === miniBtn.getAttribute('data-minimi')) return;
      pushHistory();
      if (cur) {
        cur.kind = miniBtn.getAttribute('data-minimi');
        clampItem(cur);
      } else {
        const kind = miniBtn.getAttribute('data-minimi');
        const size = sizeOf(kind);
        state.items.push(clampItem({ kind, x: Math.round((ROOM.w - size.w) / 2), y: Math.round((ROOM.h - size.h) / 2), flip: false }));
      }
      rejected = false;
      render();
      return;
    }
    const addBtn = e.target.closest('[data-add]');
    if (addBtn && FURN.has(addBtn.getAttribute('data-add'))) {
      const kind = addBtn.getAttribute('data-add');
      const furnCount = state.items.filter((x) => !isMinimi(x.kind)).length;
      if (furnCount >= 20) {
        statusEl.textContent = '가구는 20개까지 놓을 수 있어요';
        return;
      }
      pushHistory();
      const size = sizeOf(kind);
      const it = clampItem({ kind, x: Math.round((ROOM.w - size.w) / 2), y: Math.round((ROOM.h - size.h) / 2), flip: false });
      state.items.push(it);
      selected = state.items.length - 1;
      rejected = false;
      render();
    }
  });

  // ----- 메시지 -----
  if (msgEl) {
    msgEl.addEventListener('input', () => {
      state.message = msgEl.value;
      rejected = false;
      rejectedReason = '';
      updateStatus();
      const old = roomEl.querySelector('.room-bubble');
      if (state.message) {
        if (old) old.setAttribute('data-message', state.message);
        else render();
      } else if (old) {
        render();
      } else {
        render();
      }
    });
  }

  // ----- 동작 단추 -----
  document.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => act(btn.getAttribute('data-act')));
  });

  // ----- 시작 -----
  rescale();
  window.addEventListener('resize', rescale);
  // 서버가 그린 방을 초기 상태(items)로 삼고, 최신 version 을 서버에서 받아온다
  fetchRoom(true);
})();