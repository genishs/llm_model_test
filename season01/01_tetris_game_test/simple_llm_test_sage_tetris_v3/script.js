/**
 * ATARI TETRIS 1988 - Browser Version
 * Classic Tetris clone with arcade-style gameplay
 * (credits, continue, touch controls added)
 */

// ── Audio (Web Audio API, no external files) ──
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playTone(freq, duration, type, volume) {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(volume || 0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

function playMove() { playTone(200, 0.05, 'square', 0.05); }
function playRotate() { playTone(300, 0.05, 'square', 0.05); }
function playDrop() { playTone(120, 0.1, 'triangle', 0.08); }
function playLock() { playTone(150, 0.08, 'square', 0.06); }
function playLineClear() {
  playTone(400, 0.15, 'square', 0.1);
  setTimeout(() => playTone(600, 0.15, 'square', 0.1), 80);
  setTimeout(() => playTone(800, 0.2, 'square', 0.1), 160);
}
function playTetris() {
  playTone(400, 0.15, 'square', 0.12);
  setTimeout(() => playTone(600, 0.15, 'square', 0.12), 80);
  setTimeout(() => playTone(800, 0.15, 'square', 0.12), 160);
  setTimeout(() => playTone(1000, 0.3, 'square', 0.12), 240);
}
function playGameOver() {
  playTone(300, 0.3, 'square', 0.12);
  setTimeout(() => playTone(250, 0.3, 'square', 0.12), 250);
  setTimeout(() => playTone(200, 0.5, 'square', 0.12), 500);
}
function playCoin() {
  playTone(900, 0.08, 'square', 0.1);
  setTimeout(() => playTone(1200, 0.12, 'square', 0.1), 60);
}

// ── Constants ──
const COLS = 10;
const ROWS = 20;
const CELL = 30;
const EMPTY = 0;

const COLORS = {
  1: '#00ffff', // I - cyan
  2: '#ffff00', // O - yellow
  3: '#b000b0', // T - purple
  4: '#00b000', // S - green
  5: '#ff0000', // Z - red
  6: '#0000ff', // J - blue
  7: '#ff8800', // L - orange
};

const SHAPES = {
  I: { id: 1, blocks: [[0,1],[1,1],[2,1],[3,1]], spawnX: 3 },
  O: { id: 2, blocks: [[0,0],[1,0],[0,1],[1,1]], spawnX: 4 },
  T: { id: 3, blocks: [[0,0],[1,0],[2,0],[1,1]], spawnX: 3 },
  S: { id: 4, blocks: [[1,0],[2,0],[0,1],[1,1]], spawnX: 3 },
  Z: { id: 5, blocks: [[0,0],[1,0],[1,1],[2,1]], spawnX: 3 },
  J: { id: 6, blocks: [[0,0],[0,1],[1,1],[2,1]], spawnX: 3 },
  L: { id: 7, blocks: [[2,0],[0,1],[1,1],[2,1]], spawnX: 3 },
};

const PIECE_NAMES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// Lock delay (ms)
const LOCK_DELAY = 500;
// DAS (Delayed Auto Shift)
const DAS_DELAY = 170;
const DAS_RATE = 30;
// Soft drop repeat rate
const SOFT_DROP_RATE = 50;

// Score table
const LINE_SCORES = [0, 40, 100, 300, 1200];

// Speed per level (ms per row drop)
const SPEED_TABLE = [800, 720, 640, 560, 480, 400, 320, 260, 210, 170, 130, 100, 80, 65, 50, 40, 30, 20, 10, 5];

// ── Credits & Continue ──
const INITIAL_CREDITS = 3;
const CONTINUE_TIME = 10; // seconds
const START_COST = 1;
const CONTINUE_COST = 1;

// ── Game State ──
let board = [];
let current = null;
let next = null;
let score = 0;
let level = 0;
let lines = 0;
let gameState = 'title'; // title, playing, paused, gameover
let dropCounter = 0;
let lockTimer = 0;
let isLocking = false;
let clearAnim = 0; // frames of line clear animation
let clearRows = [];
let keysDown = {};
let dasTimer = {};
let frameCount = 0;
let lastTime = 0;

let credits = INITIAL_CREDITS;
let savedState = null;
let continueCountdown = CONTINUE_TIME;
let continueInterval = null;

// ── Canvas Setup ──
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');

// ── Input ──
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  initAudio();
  const key = e.key;
  keysDown[key] = true;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(key)) {
    e.preventDefault();
  }
  if (key === 'c' || key === 'C') {
    insertCoin();
    return;
  }
  handleInput(key);
});

document.addEventListener('keyup', (e) => {
  keysDown[e.key] = false;
  delete dasTimer[e.key];
});

function handleInput(key) {
  if (gameState === 'title') {
    if (key === 'Enter' || key === ' ') {
      startGame();
    }
    return;
  }
  if (gameState === 'gameover') {
    if (key === 'Enter' || key === ' ') {
      continueGame();
    }
    return;
  }
  if (gameState === 'paused') {
    if (key === 'p' || key === 'P' || key === 'Escape') togglePause();
    return;
  }
  if (gameState !== 'playing' || !current) return;

  switch (key) {
    case 'ArrowLeft':
      movePiece(-1, 0);
      break;
    case 'ArrowRight':
      movePiece(1, 0);
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
      rotatePiece(1);
      break;
    case 'z': case 'Z':
      rotatePiece(-1);
      break;
    case ' ':
      hardDrop();
      break;
    case 'p': case 'P':
    case 'Escape':
      togglePause();
      break;
    case 'r': case 'R':
      restartGame();
      break;
  }
}

// ── Credits & Continue ──
function insertCoin() {
  credits++;
  playCoin();
  updateUI();
  if (gameState === 'gameover') {
    continueGame();
  }
}

function startGame() {
  initAudio();
  if (gameState === 'title' && credits < START_COST) {
    showMessage('NO CREDIT\nINSERT COIN (C)');
    return;
  }
  if (gameState === 'title') {
    credits -= START_COST;
  }
  resetGameState();
  hideMessage();
  gameState = 'playing';
  next = createPiece(getNextPiece());
  spawnPiece();
  updateUI();
}

function restartGame() {
  initAudio();
  resetGameState();
  hideMessage();
  gameState = 'playing';
  next = createPiece(getNextPiece());
  spawnPiece();
  updateUI();
}

function resetGameState() {
  board = [];
  for (let y = 0; y < ROWS; y++) {
    board.push(new Array(COLS).fill(EMPTY));
  }
  score = 0;
  level = 0;
  lines = 0;
  bag = [];
  isLocking = false;
  lockTimer = 0;
  clearAnim = 0;
  clearRows = [];
  dropCounter = 0;
  frameCount = 0;
  dasTimer = {};
  keysDown = {};
  savedState = null;
  stopContinueCountdown();
}

function saveGameState() {
  savedState = {
    board: board.map(row => [...row]),
    current: { name: current.name, id: current.id, blocks: current.blocks.map(b => [...b]), x: current.x, y: current.y },
    next: { name: next.name, id: next.id, blocks: next.blocks.map(b => [...b]), x: next.x, y: next.y },
    score: score,
    level: level,
    lines: lines,
    bag: [...bag],
    dropCounter: dropCounter,
    frameCount: frameCount,
  };
}

function restoreGameState(state) {
  board = state.board;
  current = state.current;
  next = state.next;
  score = state.score;
  level = state.level;
  lines = state.lines;
  bag = state.bag;
  dropCounter = state.dropCounter;
  frameCount = state.frameCount;
  isLocking = false;
  lockTimer = 0;
  clearAnim = 0;
  clearRows = [];
}

function continueGame() {
  if (savedState === null) return;
  if (credits < CONTINUE_COST) {
    showMessage('NO CREDIT\nINSERT COIN (C)');
    return;
  }
  credits -= CONTINUE_COST;
  restoreGameState(savedState);
  savedState = null;
  stopContinueCountdown();
  hideMessage();
  gameState = 'playing';
  lastTime = performance.now();
  updateUI();
}

function startContinueCountdown() {
  continueCountdown = CONTINUE_TIME;
  updateContinueMessage();
  if (continueInterval) clearInterval(continueInterval);
  continueInterval = setInterval(() => {
    continueCountdown--;
    updateContinueMessage();
    if (continueCountdown <= 0) {
      stopContinueCountdown();
      returnToTitle();
    }
  }, 1000);
}

function stopContinueCountdown() {
  if (continueInterval) {
    clearInterval(continueInterval);
    continueInterval = null;
  }
}

function updateContinueMessage() {
  showMessage(
    'GAME OVER\n' +
    'SCORE: ' + score + '\n' +
    'LEVEL: ' + level + '\n\n' +
    'INSERT COIN (C)\n' +
    'TO CONTINUE\n\n' +
    '(' + String(continueCountdown).padStart(2, '0') + ' SEC)'
  );
}

function returnToTitle() {
  stopContinueCountdown();
  savedState = null;
  gameState = 'title';
  score = 0;
  level = 0;
  lines = 0;
  updateUI();
  showTitleMessage();
}

function showTitleMessage() {
  showMessage('T E T R I S\nINSERT COIN TO START\nPRESS ENTER\nCREDIT: ' + credits);
}

// ── Piece Logic ──
function createPiece(name) {
  const shape = SHAPES[name];
  return {
    name: name,
    id: shape.id,
    blocks: shape.blocks.map(b => [...b]),
    x: shape.spawnX,
    y: 0,
  };
}

function rotateBlocks(blocks, dir) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  blocks.forEach(([x, y]) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });
  const rotated = [];
  blocks.forEach(([x, y]) => {
    if (dir === 1) {
      // 90 deg clockwise: (x,y) -> (y, w-1-x) about top-left of bounding box
      rotated.push([y, maxX - x + minX]);
    } else {
      // 90 deg counter clockwise: (x,y) -> (h-1-y, x)
      rotated.push([maxY - y + minY, x]);
    }
  });
  return rotated;
}

function isValid(piece) {
  return piece.blocks.every(([bx, by]) => {
    const x = piece.x + bx;
    const y = piece.y + by;
    return x >= 0 && x < COLS && y >= 0 && y < ROWS && board[y][x] === EMPTY;
  });
}

function tryMove(dx, dy) {
  current.x += dx;
  current.y += dy;
  if (!isValid(current)) {
    current.x -= dx;
    current.y -= dy;
    return false;
  }
  return true;
}

function movePiece(dx, dy) {
  if (tryMove(dx, dy)) {
    playMove();
    // Reset lock delay on every move
    isLocking = true;
    lockTimer = frameCount + Math.floor(LOCK_DELAY / (1000 / 60));
    return true;
  }
  return false;
}

function rotatePiece(dir) {
  const oldBlocks = current.blocks;
  const oldX = current.x;
  current.blocks = rotateBlocks(oldBlocks, dir);

  // Wall kicks
  const kicks = [0, -1, 1, -2, 2];
  let rotated = false;
  for (const kick of kicks) {
    current.x += kick;
    if (isValid(current)) {
      rotated = true;
      break;
    }
    current.x -= kick;
  }
  if (!rotated) {
    current.blocks = oldBlocks;
    current.x = oldX;
    return;
  }
  playRotate();
  isLocking = true;
  lockTimer = frameCount + Math.floor(LOCK_DELAY / (1000 / 60));
}

function softDrop() {
  if (tryMove(0, 1)) {
    score += 1 * (level + 1);
    dropCounter = 0;
    isLocking = true;
    lockTimer = frameCount + Math.floor(LOCK_DELAY / (1000 / 60));
  }
}

function hardDrop() {
  let dropped = 0;
  while (tryMove(0, 1)) {
    dropped++;
  }
  score += dropped * 2 * (level + 1);
  playDrop();
  lockPiece();
}

// ── Lock & Clear ──
function lockPiece() {
  playLock();
  current.blocks.forEach(([bx, by]) => {
    const x = current.x + bx;
    const y = current.y + by;
    if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
      board[y][x] = current.id;
    }
  });
  clearRows = [];
  for (let y = 0; y < ROWS; y++) {
    if (board[y].every(c => c !== EMPTY)) {
      clearRows.push(y);
    }
  }
  if (clearRows.length > 0) {
    clearAnim = 15;
    const count = clearRows.length;
    score += LINE_SCORES[count] * (level + 1);
    lines += count;
    if (count === 4) {
      playTetris();
    } else {
      playLineClear();
    }
    const newLevel = Math.floor(lines / 10);
    if (newLevel > level && newLevel < 20) level = newLevel;
  }
  isLocking = false;
  lockTimer = 0;
  dropCounter = 0;
  spawnPiece();
}

function removeClearedRows() {
  clearRows.sort((a, b) => b - a).forEach(y => {
    board.splice(y, 1);
    board.push(new Array(COLS).fill(EMPTY));
  });
  clearRows = [];
  clearAnim = 0;
}

function spawnPiece() {
  current = next;
  next = createPiece(getNextPiece());
  if (!isValid(current)) {
    gameState = 'gameover';
    playGameOver();
    saveGameState();
    startContinueCountdown();
  }
}

// ── 7-Bag Randomizer ──
let bag = [];
function getNextPiece() {
  if (bag.length === 0) {
    bag = [...PIECE_NAMES];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return bag.pop();
}

// ── Rendering ──
function drawBlock(context, x, y, colorId, ghost) {
  const color = COLORS[colorId];
  const px = x * CELL;
  const py = y * CELL;
  if (ghost) {
    context.fillStyle = 'rgba(255,255,255,0.15)';
    context.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
    return;
  }
  // Main color
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
  // Highlight (top-left)
  context.fillStyle = 'rgba(255,255,255,0.4)';
  context.fillRect(px + 1, py + 1, CELL - 2, 4);
  context.fillRect(px + 1, py + 1, 4, CELL - 2);
  // Shadow (bottom-right)
  context.fillStyle = 'rgba(0,0,0,0.35)';
  context.fillRect(px + 1, py + CELL - 5, CELL - 2, 4);
  context.fillRect(px + CELL - 5, py + 1, 4, CELL - 2);
  // Inner border
  context.strokeStyle = 'rgba(0,0,0,0.2)';
  context.lineWidth = 1;
  context.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4);
}

function drawBoard() {
  // Background
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Grid lines (subtle)
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * CELL, 0);
    ctx.lineTo(x * CELL, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL);
    ctx.lineTo(canvas.width, y * CELL);
    ctx.stroke();
  }

  // Board cells
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y][x] !== EMPTY) {
        if (clearAnim > 0 && clearRows.includes(y) && clearAnim % 4 < 2) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
          continue;
        }
        drawBlock(ctx, x, y, board[y][x], false);
      }
    }
  }

  // Ghost piece (destination hint)
  if (current && gameState === 'playing') {
    const savedY = current.y;
    let ghostY = current.y;
    let ok = true;
    while (ok) {
      current.y = ghostY;
      ok = isValid(current);
      if (ok) ghostY++;
    }
    current.y = ghostY - 1;
    current.blocks.forEach(([bx, by]) => {
      const x = current.x + bx;
      const y = current.y + by;
      if (y >= 0) drawBlock(ctx, x, y, current.id, true);
    });
    current.y = savedY;
  }

  // Current piece
  if (current && gameState === 'playing') {
    current.blocks.forEach(([bx, by]) => {
      const x = current.x + bx;
      const y = current.y + by;
      if (y >= 0) drawBlock(ctx, x, y, current.id, false);
    });
  }
}

function drawNext() {
  nextCtx.fillStyle = '#000';
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!next) return;
  const blockSize = 20;
  const offsetX = (nextCanvas.width - 3 * blockSize) / 2;
  const offsetY = (nextCanvas.height - 3 * blockSize) / 2;
  next.blocks.forEach(([bx, by]) => {
    const px = offsetX + bx * blockSize;
    const py = offsetY + by * blockSize;
    nextCtx.fillStyle = COLORS[next.id];
    nextCtx.fillRect(px + 1, py + 1, blockSize - 2, blockSize - 2);
    nextCtx.fillStyle = 'rgba(255,255,255,0.3)';
    nextCtx.fillRect(px + 1, py + 1, blockSize - 2, 3);
    nextCtx.fillStyle = 'rgba(0,0,0,0.3)';
    nextCtx.fillRect(px + 1, py + blockSize - 4, blockSize - 2, 3);
  });
}

function updateUI() {
  document.getElementById('score').textContent = score;
  document.getElementById('level').textContent = level;
  document.getElementById('lines').textContent = lines;
  document.getElementById('coins').textContent = credits;
}

function showMessage(text) {
  const msgLayer = document.getElementById('message-layer');
  const msgText = document.getElementById('message-text');
  msgText.textContent = text;
  msgLayer.classList.remove('hidden');
}

function hideMessage() {
  document.getElementById('message-layer').classList.add('hidden');
}

// ── Touch Controls ──
function setupTouchControls() {
  const buttons = document.querySelectorAll('.touch-btn');
  buttons.forEach(btn => {
    const key = btn.dataset.key;
    const isCoin = btn.classList.contains('coin-btn');

    const start = (e) => {
      e.preventDefault();
      initAudio();
      btn.classList.add('active');
      if (isCoin) {
        insertCoin();
        return;
      }
      keysDown[key] = true;
      handleInput(key);
    };

    const end = (e) => {
      e.preventDefault();
      btn.classList.remove('active');
      if (isCoin) return;
      keysDown[key] = false;
      delete dasTimer[key];
    };

    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('touchend', end, { passive: false });
    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', end);
    btn.addEventListener('mouseleave', end);
  });
}

// ── Game Control ──
function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    showMessage('PAUSED');
  } else if (gameState === 'paused') {
    gameState = 'playing';
    hideMessage();
    lastTime = performance.now();
  }
}

// ── Main Loop ──
function gameLoop(time) {
  requestAnimationFrame(gameLoop);
  const delta = time - lastTime;
  lastTime = time;
  frameCount++;

  if (gameState === 'playing') {
    // DAS handling for held keys
    ['ArrowLeft', 'ArrowRight', 'ArrowDown'].forEach(key => {
      if (!keysDown[key]) return;
      let t = dasTimer[key];
      if (!t) {
        t = { held: 0, lastHandled: -1 };
        dasTimer[key] = t;
      }
      t.held += delta;
      const rate = key === 'ArrowDown' ? SOFT_DROP_RATE : DAS_RATE;
      if (t.held >= DAS_DELAY) {
        const frame = Math.floor((t.held - DAS_DELAY) / rate);
        if (frame > t.lastHandled) {
          t.lastHandled = frame;
          if (key === 'ArrowDown') {
            softDrop();
          } else {
            movePiece(key === 'ArrowLeft' ? -1 : 1, 0);
          }
        }
      }
    });

    // Gravity
    const speed = SPEED_TABLE[Math.min(level, SPEED_TABLE.length - 1)];
    dropCounter += delta;
    if (dropCounter >= speed) {
      dropCounter -= speed;
      if (!movePiece(0, 1)) {
        // Can't move down - start lock timer
        if (!isLocking) {
          isLocking = true;
          lockTimer = frameCount + Math.floor(LOCK_DELAY / (1000 / 60));
        }
      }
    }

    // Lock delay
    if (isLocking && frameCount >= lockTimer) {
      if (!keysDown['ArrowLeft'] && !keysDown['ArrowRight'] && !keysDown['ArrowDown'] && !keysDown[' ']) {
        lockPiece();
      }
    }

    // Line clear animation
    if (clearAnim > 0) {
      clearAnim--;
      if (clearAnim <= 0) removeClearedRows();
    }
  }

  drawBoard();
  drawNext();
  updateUI();
}

// ── Start ──
document.addEventListener('DOMContentLoaded', () => {
  board = [];
  for (let y = 0; y < ROWS; y++) {
    board.push(new Array(COLS).fill(EMPTY));
  }
  drawBoard();
  drawNext();
  updateUI();
  showTitleMessage();
  setupTouchControls();
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
});
