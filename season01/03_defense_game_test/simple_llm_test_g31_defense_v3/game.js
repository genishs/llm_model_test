const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const creditsEl = document.getElementById('credits');
const healthEl = document.getElementById('health');
const waveEl = document.getElementById('wave');
const overlay = document.getElementById('overlay');
const overlayText = document.getElementById('overlay-text');
const startBtn = document.getElementById('start-btn');

canvas.width = 800;
canvas.height = 600;

let gameRunning = false;
let credits = 100;
let health = 10;
let wave = 1;
let bossSpawnedThisWave = false;
let enemies = [];
let towers = [];
let projectiles = [];
let frameCount = 0;

const TOWER_COST = 25;
const TOWER_RANGE = 150;
const TOWER_DAMAGE = 1;
const TOWER_FIRE_RATE = 30;

class Enemy {
    constructor(wave) {
        this.x = canvas.width;
        this.y = Math.random() * (canvas.height - 40) + 20;
        this.speed = 1 + Math.random() * 0.5 + (wave * 0.1);
        this.hp = 2 + Math.floor(wave * 0.5);
        this.maxHp = this.hp;
        this.size = 20;
        this.color = '#ff3333';
    }

    update() {
        this.x -= this.speed;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.size, this.size);
        
        // HP bar
        ctx.fillStyle = '#550000';
        ctx.fillRect(this.x, this.y - 10, this.size, 5);
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y - 10, (this.hp / this.maxHp) * this.size, 5);
    }
}

class Boss extends Enemy {
    constructor(wave) {
        super(wave);
        this.hp = 20 + (wave * 10);
        this.maxHp = this.hp;
        this.size = 50;
        this.speed = 0.5 + (wave * 0.05);
        this.color = '#aa00ff';
        this.startY = this.y;
        this.angle = 0;
    }

    update() {
        this.angle += 0.05;
        this.y = this.startY + Math.sin(this.angle) * 50;
        this.x -= this.speed;
    }
}

class Tower {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = 30;
        this.timer = 0;
    }

    update() {
        this.timer++;
        if (this.timer >= TOWER_FIRE_RATE) {
            const target = this.findTarget();
            if (target) {
                projectiles.push(new Projectile(this.x + this.size/2, this.y + this.size/2, target));
                this.timer = 0;
            }
        }
    }

    findTarget() {
        for (let enemy of enemies) {
            const dist = Math.hypot(enemy.x - this.x, enemy.y - this.y);
            if (dist < TOWER_RANGE) return enemy;
        }
        return null;
    }

    draw() {
        ctx.fillStyle = '#00ccff';
        ctx.fillRect(this.x, this.y, this.size, this.size);
        ctx.strokeStyle = 'rgba(0, 204, 255, 0.2)';
        ctx.beginPath();
        ctx.arc(this.x + this.size/2, this.y + this.size/2, TOWER_RANGE, 0, Math.PI * 2);
        ctx.stroke();
    }
}

class Projectile {
    constructor(x, y, target) {
        this.x = x;
        this.y = y;
        this.target = target;
        this.speed = 5;
        this.damage = TOWER_DAMAGE;
        this.size = 4;
    }

    update() {
        const angle = Math.atan2(this.target.y + this.target.size/2 - this.y, this.target.x + this.target.size/2 - this.x);
        this.x += Math.cos(angle) * this.speed;
        this.y += Math.sin(angle) * this.speed;

        const dist = Math.hypot(this.target.x - this.x, this.target.y - this.y);
        if (dist < this.target.size) {
            this.target.hp -= this.damage;
            return true; // hit
        }
        return false;
    }

    draw() {
        ctx.fillStyle = '#ffff00';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function spawnEnemy() {
    if (wave % 4 === 0) {
        if (!bossSpawnedThisWave) {
            enemies.push(new Boss(wave));
            bossSpawnedThisWave = true;
        }
    } else {
        enemies.push(new Enemy(wave));
    }
}

function gameLoop() {
    if (!gameRunning) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    frameCount++;

    // Spawn logic
    if (frameCount % Math.max(20, 100 - wave * 5) === 0) {
        spawnEnemy();
    }

    // Wave progression
    if (frameCount % 1000 === 0) {
        wave++;
        bossSpawnedThisWave = false;
        waveEl.innerText = wave + (wave % 4 === 0 ? " (BOSS)" : "");
    }

    // Update & Draw Towers
    towers.forEach(t => {
        t.update();
        t.draw();
    });

    // Update & Draw Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        if (p.update() || p.target.hp <= 0) {
            projectiles.splice(i, 1);
        } else {
            p.draw();
        }
    }

    // Update & Draw Enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.update();
        e.draw();

        if (e.x < 0) {
            health--;
            healthEl.innerText = health;
            enemies.splice(i, 1);
            if (health <= 0) gameOver();
        } else if (e.hp <= 0) {
            credits += 10;
            creditsEl.innerText = credits;
            enemies.splice(i, 1);
        }
    }

    requestAnimationFrame(gameLoop);
}

function gameOver() {
    gameRunning = false;
    overlay.style.display = 'flex';
    overlayText.innerText = 'CORE BREACHED!';
    startBtn.innerText = 'REBOOT SYSTEM';
}

function startGame() {
    credits = 100;
    health = 10;
    wave = 1;
    bossSpawnedThisWave = false;
    enemies = [];
    towers = [];
    projectiles = [];
    frameCount = 0;
    creditsEl.innerText = credits;
    healthEl.innerText = health;
    waveEl.innerText = wave + (wave % 4 === 0 ? " (BOSS)" : "");
    overlay.style.display = 'none';
    gameRunning = true;
    gameLoop();
}

function handlePlaceTower(clientX, clientY) {
    if (!gameRunning) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX - 15;
    const y = (clientY - rect.top) * scaleY - 15;

    if (credits >= TOWER_COST) {
        towers.push(new Tower(x, y));
        credits -= TOWER_COST;
        creditsEl.innerText = credits;
    }
}

canvas.addEventListener('mousedown', (e) => {
    handlePlaceTower(e.clientX, e.clientY);
});

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    handlePlaceTower(touch.clientX, touch.clientY);
}, { passive: false });

startBtn.addEventListener('click', startGame);
