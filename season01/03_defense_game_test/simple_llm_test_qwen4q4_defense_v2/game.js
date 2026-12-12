"use strict";

// ================= 기본 설정 =================
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const COLS = 20, ROWS = 12, TILE = 40;
const W = canvas.width, H = canvas.height;
const MAX_WAVE = 20;

// ================= 경로 (웨이즈포인트: 격자 좌표) =================
const WAYPOINTS_GRID = [
  [-1, 2], [5, 2], [5, 9], [10, 9], [10, 3], [15, 3], [15, 6], [20, 6],
];
const PATH_PTS = WAYPOINTS_GRID.map(([c, r]) => [c * TILE + TILE / 2, r * TILE + TILE / 2]);

// 경로가 차지하는 격자 타일 집합
const pathTiles = new Set();
(function () {
  for (let i = 0; i < WAYPOINTS_GRID.length - 1; i++) {
    let [c1, r1] = WAYPOINTS_GRID[i];
    const [c2, r2] = WAYPOINTS_GRID[i + 1];
    const dc = Math.sign(c2 - c1), dr = Math.sign(r2 - r1);
    while (true) {
      if (c1 >= 0 && c1 < COLS && r1 >= 0 && r1 < ROWS) pathTiles.add(c1 + "," + r1);
      if (c1 === c2 && r1 === r2) break;
      c1 += dc; r1 += dr;
    }
  }
})();

// 경로 polyline 누적 길이
const segLen = [];
let PATH_TOTAL = 0;
for (let i = 0; i < PATH_PTS.length - 1; i++) {
  const dx = PATH_PTS[i + 1][0] - PATH_PTS[i][0];
  const dy = PATH_PTS[i + 1][1] - PATH_PTS[i][1];
  const len = Math.hypot(dx, dy);
  segLen.push(len);
  PATH_TOTAL += len;
}

function posAt(dist) {
  let d = dist;
  for (let i = 0; i < segLen.length; i++) {
    if (d <= segLen[i]) {
      const t = d / segLen[i];
      return [
        PATH_PTS[i][0] + (PATH_PTS[i + 1][0] - PATH_PTS[i][0]) * t,
        PATH_PTS[i][1] + (PATH_PTS[i + 1][1] - PATH_PTS[i][1]) * t,
      ];
    }
    d -= segLen[i];
  }
  return PATH_PTS[PATH_PTS.length - 1].slice();
}

// ================= 타워 정의 =================
const TOWER_TYPES = {
  gun:    { name: "건타워",   key: "1", cost: 50,  range: 100, dmg: 12,  cd: 400,  color: "#4fc3f7", desc: "빠른 연사" },
  cannon: { name: "대포",     key: "2", cost: 100, range: 115, dmg: 34,  cd: 1400, color: "#ff8a65", desc: "범위 피해", splash: 55 },
  frost:  { name: "냉각포",   key: "3", cost: 75,  range: 95,  dmg: 6,   cd: 900,  color: "#80deea", desc: "적 감속", slow: 0.5, slowTime: 1600 },
  sniper: { name: "저격포",   key: "4", cost: 150, range: 230, dmg: 70,  cd: 2100, color: "#ce93d8", desc: "장거리 · 고화력" },
};

const MAX_LEVEL = 3;
function towerStats(tw) {
  const base = TOWER_TYPES[tw.type];
  const mul = Math.pow(1.45, tw.level - 1);
  return {
    dmg: base.dmg * mul,
    range: base.range + 12 * (tw.level - 1),
    cd: base.cd * Math.pow(0.88, tw.level - 1),
  };
}
function upgradeCost(tw) { return Math.round(TOWER_TYPES[tw.type].cost * 0.9 * tw.level); }
function sellValue(tw) { return Math.round(tw.invested * 0.6); }

// ================= 적 정의 =================
const ENEMY_TYPES = {
  normal: { hp: 62,  speed: 55, reward: 8,   r: 10, color: "#ef5350", lives: 1 },
  fast:   { hp: 42,  speed: 100, reward: 10, r: 8,  color: "#ffee58", lives: 1 },
  tank:   { hp: 240, speed: 34, reward: 22,  r: 13, color: "#8d6e63", lives: 2 },
  boss:   { hp: 1500, speed: 28, reward: 120, r: 17, color: "#ab47bc", lives: 5 },
};

// ================= 게임 상태 =================
let game;
function resetGame() {
  game = {
    money: 140,
    lives: 20,
    wave: 0,
    score: 0,
    state: "idle",          // idle | wave | over | won
    paused: false,
    speed: 1,
    enemies: [],
    towers: [],
    projectiles: [],
    spawnQueue: [],
    spawnTimer: 0,
    selectedShop: null,     // 상점에서 선택한 타워 종류
    selectedTower: null,    // 맵에서 선택된 타워
    hover: null,
    time: 0,
  };
  hideOverlay();
  updateHUD();
  renderShop();
  renderTowerInfo();
}

function buildWave(n) {
  const q = [];
  const hpMul = Math.pow(1.17, n - 1);
  const count = 8 + n * 2;
  const gap = Math.max(320, 750 - n * 22);
  for (let i = 0; i < count; i++) {
    let type = "normal";
    if (n >= 2 && i % 4 === 3) type = "fast";
    if (n >= 4 && i % 5 === 4) type = "tank";
    q.push({ type, hpMul, gap });
  }
  if (n % 5 === 0) q.push({ type: "boss", hpMul, gap: gap * 2 });
  return q;
}

function startWave() {
  if (game.state !== "idle" || game.wave >= MAX_WAVE) return;
  game.wave++;
  game.spawnQueue = buildWave(game.wave);
  game.spawnTimer = 0;
  game.state = "wave";
  updateHUD();
}

function spawnEnemy(spec) {
  const base = ENEMY_TYPES[spec.type];
  game.enemies.push({
    type: spec.type,
    hp: base.hp * spec.hpMul,
    maxHp: base.hp * spec.hpMul,
    speed: base.speed,
    dist: 0,
    slowUntil: 0,
    slowFactor: 1,
    x: PATH_PTS[0][0], y: PATH_PTS[0][1],
  });
}

// ================= 업데이트 =================
function update(dt) {
  if (game.paused || game.state === "over" || game.state === "won") return;
  game.time += dt;

  // 스폰
  if (game.spawnQueue.length > 0) {
    game.spawnTimer -= dt * 1000;
    if (game.spawnTimer <= 0) {
      const spec = game.spawnQueue.shift();
      spawnEnemy(spec);
      game.spawnTimer = spec.gap;
    }
  }

  // 적 이동
  for (let i = game.enemies.length - 1; i >= 0; i--) {
    const e = game.enemies[i];
    const slowed = game.time < e.slowUntil;
    const spd = e.speed * (slowed ? e.slowFactor : 1);
    e.dist += spd * dt;
    if (e.dist >= PATH_TOTAL) {
      const base = ENEMY_TYPES[e.type];
      game.lives -= base.lives;
      game.enemies.splice(i, 1);
      if (game.lives <= 0) { game.lives = 0; endGame(false); }
      updateHUD();
      continue;
    }
    [e.x, e.y] = posAt(e.dist);
  }

  // 타워 발사
  for (const tw of game.towers) {
    tw.cool -= dt * 1000;
    if (tw.cool > 0) continue;
    const st = towerStats(tw);
    let target = null, best = -1;
    for (const e of game.enemies) {
      const d = Math.hypot(e.x - tw.x, e.y - tw.y);
      if (d <= st.range && e.dist > best) { best = e.dist; target = e; }
    }
    if (target) {
      tw.cool = st.cd;
      tw.angle = Math.atan2(target.y - tw.y, target.x - tw.x);
      const base = TOWER_TYPES[tw.type];
      game.projectiles.push({
        x: tw.x, y: tw.y,
        target,
        speed: 420,
        dmg: st.dmg,
        color: base.color,
        splash: base.splash || 0,
        slow: base.slow || 0,
        slowTime: base.slowTime || 0,
      });
    }
  }

  // 투사체
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const p = game.projectiles[i];
    if (!game.enemies.includes(p.target)) { game.projectiles.splice(i, 1); continue; }
    const dx = p.target.x - p.x, dy = p.target.y - p.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d <= Math.max(8, step)) {
      hitEnemy(p);
      game.projectiles.splice(i, 1);
    } else {
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    }
  }

  // 웨이브 종료 판정
  if (game.state === "wave" && game.spawnQueue.length === 0 && game.enemies.length === 0) {
    const bonus = 20 + game.wave * 6;
    game.money += bonus;
    game.score += game.wave * 25;
    if (game.wave >= MAX_WAVE) { endGame(true); }
    else { game.state = "idle"; }
    updateHUD();
  }
}

function hitEnemy(p) {
  const impact = { x: p.target.x, y: p.target.y };
  const victims = p.splash
    ? game.enemies.filter(e => Math.hypot(e.x - impact.x, e.y - impact.y) <= p.splash)
    : [p.target];
  for (const e of victims) {
    e.hp -= p.dmg;
    if (p.slow > 0) { e.slowUntil = game.time + p.slowTime / 1000; e.slowFactor = p.slow; }
    if (e.hp <= 0 && game.enemies.includes(e)) killEnemy(e);
  }
}

function killEnemy(e) {
  const idx = game.enemies.indexOf(e);
  if (idx === -1) return;
  const base = ENEMY_TYPES[e.type];
  game.money += base.reward;
  game.score += base.reward;
  game.enemies.splice(idx, 1);
  updateHUD();
}

function endGame(won) {
  game.state = won ? "won" : "over";
  showOverlay(
    won ? "🏆 승리!" : "💀 게임 오버",
    won
      ? `모든 웨이브를 막아냈습니다! 최종 점수: ${game.score}`
      : `코어가 파괴되었습니다. 웨이브 ${game.wave} 진행 · 점수 ${game.score}`
  );
}

// ================= 그리기 =================
function draw() {
  ctx.clearRect(0, 0, W, H);

  // 잔디 (체크무늬)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? "#16281c" : "#182d1f";
      ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
    }
  }

  // 경로
  ctx.strokeStyle = "#3d3428";
  ctx.lineWidth = TILE - 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(PATH_PTS[0][0], PATH_PTS[0][1]);
  for (let i = 1; i < PATH_PTS.length; i++) ctx.lineTo(PATH_PTS[i][0], PATH_PTS[i][1]);
  ctx.stroke();
  ctx.strokeStyle = "#4a3f30";
  ctx.lineWidth = TILE - 16;
  ctx.stroke();

  // 코어 (출구)
  const last = PATH_PTS[PATH_PTS.length - 1];
  ctx.fillStyle = "#26c6da";
  ctx.beginPath();
  ctx.arc(W - 14, last[1], 14 + Math.sin(game.time * 4) * 2, 0, Math.PI * 2);
  ctx.fill();

  // 설치 가능/불가 하이라이트
  if (game.hover && game.selectedShop) {
    const [c, r] = game.hover;
    const ok = canBuild(c, r);
    ctx.fillStyle = ok ? "rgba(80,220,120,0.25)" : "rgba(230,80,80,0.25)";
    ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
    if (ok) {
      const st = { range: TOWER_TYPES[game.selectedShop].range };
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c * TILE + TILE / 2, r * TILE + TILE / 2, st.range, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 타워
  for (const tw of game.towers) drawTower(tw);

  // 선택된 타워 사거리
  if (game.selectedTower) {
    const st = towerStats(game.selectedTower);
    ctx.strokeStyle = "rgba(120,200,255,0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(game.selectedTower.x, game.selectedTower.y, st.range, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 적
  for (const e of game.enemies) drawEnemy(e);

  // 투사체
  for (const p of game.projectiles) {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (game.paused && game.state !== "over" && game.state !== "won") {
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("일시정지", W / 2, H / 2);
    ctx.textAlign = "left";
  }
}

function drawTower(tw) {
  const base = TOWER_TYPES[tw.type];
  const { x, y } = tw;
  ctx.fillStyle = "#222a40";
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#41507a";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tw.angle);
  ctx.fillStyle = base.color;
  ctx.fillRect(0, -4, 18, 8);
  ctx.restore();

  ctx.fillStyle = base.color;
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fill();

  // 레벨 표시 (작은 점)
  ctx.fillStyle = "#ffd76a";
  for (let i = 0; i < tw.level; i++) {
    ctx.beginPath();
    ctx.arc(x - 8 + i * 8, y + 19, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEnemy(e) {
  const base = ENEMY_TYPES[e.type];
  const slowed = game.time < e.slowUntil;
  ctx.fillStyle = slowed ? "#90caf9" : base.color;
  ctx.beginPath();
  ctx.arc(e.x, e.y, base.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 체력바
  const w = base.r * 2.2;
  const ratio = Math.max(0, e.hp / e.maxHp);
  ctx.fillStyle = "#111";
  ctx.fillRect(e.x - w / 2, e.y - base.r - 9, w, 4);
  ctx.fillStyle = ratio > 0.5 ? "#66bb6a" : ratio > 0.25 ? "#ffa726" : "#ef5350";
  ctx.fillRect(e.x - w / 2, e.y - base.r - 9, w * ratio, 4);
}

// ================= 배치 판정 =================
function canBuild(c, r) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
  if (pathTiles.has(c + "," + r)) return false;
  return !game.towers.some(t => t.c === c && t.r === r);
}

function towerAt(c, r) {
  return game.towers.find(t => t.c === c && t.r === r) || null;
}

// ================= 입력 =================
function canvasPos(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return [
    Math.floor((clientX - rect.left) * (canvas.width / rect.width) / TILE),
    Math.floor((clientY - rect.top) * (canvas.height / rect.height) / TILE),
  ];
}

canvas.addEventListener("mousemove", ev => { game.hover = canvasPos(ev.clientX, ev.clientY); });
canvas.addEventListener("mouseleave", () => { game.hover = null; });

function handleTap(clientX, clientY) {
  const [c, r] = canvasPos(clientX, clientY);
  const existing = towerAt(c, r);
  if (existing) {
    game.selectedTower = existing;
    game.selectedShop = null;
  } else if (game.selectedShop) {
    const base = TOWER_TYPES[game.selectedShop];
    if (canBuild(c, r) && game.money >= base.cost) {
      game.money -= base.cost;
      game.towers.push({
        type: game.selectedShop,
        c, r,
        x: c * TILE + TILE / 2,
        y: r * TILE + TILE / 2,
        level: 1,
        cool: 0,
        angle: 0,
        invested: base.cost,
      });
      updateHUD();
      renderShop();
    }
  } else {
    game.selectedTower = null;
  }
  renderTowerInfo();
  renderShop();
}

canvas.addEventListener("click", ev => handleTap(ev.clientX, ev.clientY));

// 모바일 터치: 탭 → 설치/선택 (제스처로 인한 스크롤·줌 방지)
canvas.addEventListener("touchstart", ev => {
  ev.preventDefault();
  const t = ev.changedTouches[0];
  game.hover = canvasPos(t.clientX, t.clientY);
  handleTap(t.clientX, t.clientY);
}, { passive: false });

canvas.addEventListener("touchmove", ev => {
  ev.preventDefault();
  const t = ev.changedTouches[0];
  game.hover = canvasPos(t.clientX, t.clientY);
}, { passive: false });

canvas.addEventListener("touchend", () => { game.hover = null; });

document.addEventListener("keydown", ev => {
  const keys = Object.keys(TOWER_TYPES);
  if (ev.key >= "1" && ev.key <= "4") {
    selectShop(keys[Number(ev.key) - 1]);
  } else if (ev.key === "Escape") {
    game.selectedShop = null;
    game.selectedTower = null;
    renderShop();
    renderTowerInfo();
  } else if (ev.key === " ") {
    ev.preventDefault();
    if (game.state === "idle") startWave();
    else togglePause();
  } else if (ev.key.toLowerCase() === "f") {
    toggleSpeed();
  }
});

function selectShop(type) {
  game.selectedShop = game.selectedShop === type ? null : type;
  game.selectedTower = null;
  renderShop();
  renderTowerInfo();
}

// ================= UI =================
const uiMoney = document.getElementById("ui-money");
const uiLives = document.getElementById("ui-lives");
const uiWave = document.getElementById("ui-wave");
const uiWaveMax = document.getElementById("ui-wave-max");
const uiScore = document.getElementById("ui-score");
const btnWave = document.getElementById("btn-wave");
const btnPause = document.getElementById("btn-pause");
const btnSpeed = document.getElementById("btn-speed");
const shopEl = document.getElementById("shop");
const towerInfoEl = document.getElementById("tower-info");
const towerInfoBody = document.getElementById("tower-info-body");
const btnUpgrade = document.getElementById("btn-upgrade");
const btnSell = document.getElementById("btn-sell");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");

uiWaveMax.textContent = MAX_WAVE;

function updateHUD() {
  uiMoney.textContent = game.money;
  uiLives.textContent = game.lives;
  uiWave.textContent = game.wave;
  uiScore.textContent = game.score;
  btnWave.disabled = game.state !== "idle";
  btnWave.textContent = game.state === "idle" ? `웨이브 ${game.wave + 1} 시작` : "웨이브 진행 중…";
}

function renderShop() {
  shopEl.innerHTML = "";
  for (const [type, base] of Object.entries(TOWER_TYPES)) {
    const div = document.createElement("div");
    div.className = "shop-item";
    if (game.selectedShop === type) div.classList.add("selected");
    if (game.money < base.cost) div.classList.add("disabled");
    div.innerHTML = `
      <canvas width="34" height="34"></canvas>
      <div>
        <div class="name">[${base.key}] ${base.name}</div>
        <div class="cost">💰 ${base.cost}</div>
        <div class="desc">${base.desc}</div>
      </div>`;
    div.addEventListener("click", () => {
      if (game.money < base.cost) return;
      selectShop(type);
    });
    shopEl.appendChild(div);
    // 아이콘 그리기
    const ic = div.querySelector("canvas").getContext("2d");
    ic.fillStyle = "#222a40";
    ic.beginPath(); ic.arc(17, 17, 13, 0, Math.PI * 2); ic.fill();
    ic.fillStyle = base.color;
    ic.beginPath(); ic.arc(17, 17, 7, 0, Math.PI * 2); ic.fill();
    ic.fillRect(17, 13, 15, 8);
  }
}

function renderTowerInfo() {
  const tw = game.selectedTower;
  if (!tw) { towerInfoEl.classList.add("hidden"); return; }
  towerInfoEl.classList.remove("hidden");
  const base = TOWER_TYPES[tw.type];
  const st = towerStats(tw);
  towerInfoBody.innerHTML =
    `<b style="color:${base.color}">${base.name}</b> · Lv.${tw.level}<br>` +
    `공격력: ${st.dmg.toFixed(1)}<br>` +
    `사거리: ${Math.round(st.range)}<br>` +
    `연사: ${(1000 / st.cd).toFixed(1)}/초`;
  if (tw.level >= MAX_LEVEL) {
    btnUpgrade.disabled = true;
    btnUpgrade.textContent = "최대 레벨";
  } else {
    const cost = upgradeCost(tw);
    btnUpgrade.disabled = game.money < cost;
    btnUpgrade.textContent = `강화 💰${cost}`;
  }
  btnSell.textContent = `매각 💰${sellValue(tw)}`;
}

btnUpgrade.addEventListener("click", () => {
  const tw = game.selectedTower;
  if (!tw || tw.level >= MAX_LEVEL) return;
  const cost = upgradeCost(tw);
  if (game.money < cost) return;
  game.money -= cost;
  tw.invested += cost;
  tw.level++;
  updateHUD();
  renderTowerInfo();
  renderShop();
});

btnSell.addEventListener("click", () => {
  const tw = game.selectedTower;
  if (!tw) return;
  game.money += sellValue(tw);
  game.towers = game.towers.filter(t => t !== tw);
  game.selectedTower = null;
  updateHUD();
  renderTowerInfo();
  renderShop();
});

function togglePause() {
  if (game.state === "over" || game.state === "won") return;
  game.paused = !game.paused;
  btnPause.textContent = game.paused ? "재개" : "일시정지";
}

function toggleSpeed() {
  game.speed = game.speed === 1 ? 2 : 1;
  btnSpeed.textContent = `배속 ${game.speed}x`;
}

btnWave.addEventListener("click", startWave);
btnPause.addEventListener("click", togglePause);
btnSpeed.addEventListener("click", toggleSpeed);
document.getElementById("btn-restart").addEventListener("click", resetGame);

function showOverlay(title, text) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlay.classList.remove("hidden");
}
function hideOverlay() { overlay.classList.add("hidden"); }

// ================= 메인 루프 =================
let lastT = performance.now();
function loop(now) {
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.1) dt = 0.1;
  update(dt * game.speed);
  draw();
  requestAnimationFrame(loop);
}

resetGame();
requestAnimationFrame(loop);