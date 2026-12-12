const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = 400;
canvas.height = 600;

// Game State
let gameState = 'START'; // START, PLAYING, GAMEOVER, CONTINUE
let distance = 0;
let coins = 0;
let score = 0;
let stage = 1;
let credits = 0;
let frameCount = 0;

// Constants
const PLAYER_SPEED = 7;
const BASE_ENEMY_SPEED = 2;
const BASE_ENEMY_HP = 1;
const BOSS_INTERVAL = 1000; // every 1000m
const METEOR_INTERVAL = 400; // every 400m

// Input
const keys = {};
let mouseX = canvas.width / 2;

function insertCoin() {
    credits++;
    updateCreditsUI();
}

function updateCreditsUI() {
    document.getElementById('start-credits').innerText = credits;
    document.getElementById('hud-credits').innerText = credits;
    document.getElementById('continue-credits').innerText = credits;
}

window.addEventListener('keydown', e => {
    if (e.code === 'KeyC') insertCoin();
    keys[e.code] = true;
});
window.addEventListener('keyup', e => keys[e.code] = false);

function getCanvasX(clientX, rect) {
    const scaleX = canvas.width / rect.width;
    return (clientX - rect.left) * scaleX;
}

canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = getCanvasX(e.clientX, rect);
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    mouseX = getCanvasX(e.touches[0].clientX, rect);
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    mouseX = getCanvasX(e.touches[0].clientX, rect);
}, { passive: false });

// Entity Classes
class Player {
    constructor() {
        this.width = 40;
        this.height = 40;
        this.x = canvas.width / 2 - this.width / 2;
        this.y = canvas.height - 80;
        this.hp = 1;
        this.shielded = false;
        this.fireRate = 15; // frames between shots
        this.fireTimer = 0;
        this.projectileCount = 1;
        this.magnetActive = false;
        this.magnetTimer = 0;
    }

    update() {
        // Movement
        if (keys['ArrowLeft']) this.x -= PLAYER_SPEED;
        if (keys['ArrowRight']) this.x += PLAYER_SPEED;
        
        // Mouse movement (interpolation)
        const targetX = mouseX - this.width / 2;
        this.x += (targetX - this.x) * 0.2;

        // Bound checks
        if (this.x < 0) this.x = 0;
        if (this.x > canvas.width - this.width) this.x = canvas.width - this.width;

        // Auto-attack
        this.fireTimer++;
        if (this.fireTimer >= this.fireRate) {
            this.shoot();
            this.fireTimer = 0;
        }

        if (this.magnetTimer > 0) this.magnetTimer--;
        if (this.magnetTimer <= 0) this.magnetActive = false;
    }

    shoot() {
        if (this.projectileCount === 1) {
            projectiles.push(new Projectile(this.x + this.width / 2, this.y));
        } else if (this.projectileCount === 2) {
            projectiles.push(new Projectile(this.x + 10, this.y));
            projectiles.push(new Projectile(this.x + this.width - 10, this.y));
        } else {
            projectiles.push(new Projectile(this.x + this.width / 2, this.y));
            projectiles.push(new Projectile(this.x + 5, this.y + 10));
            projectiles.push(new Projectile(this.x + this.width - 5, this.y + 10));
        }
    }

    draw() {
        ctx.fillStyle = '#ff4500';
        // Simple dragon shape (triangle + body)
        ctx.beginPath();
        ctx.moveTo(this.x + this.width / 2, this.y);
        ctx.lineTo(this.x, this.y + this.height);
        ctx.lineTo(this.x + this.width, this.y + this.height);
        ctx.closePath();
        ctx.fill();
        
        // Eyes
        ctx.fillStyle = 'white';
        ctx.fillRect(this.x + 10, this.y + 20, 5, 5);
        ctx.fillRect(this.x + 25, this.y + 20, 5, 5);

        if (this.shielded) {
            ctx.strokeStyle = '#00ffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(this.x + this.width / 2, this.y + this.height / 2, 30, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}

class Projectile {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 4;
        this.speed = 8;
    }

    update() {
        this.y -= this.speed;
    }

    draw() {
        ctx.fillStyle = '#ffff00';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

class Enemy {
    constructor(x, y, hp = 1, speed = BASE_ENEMY_SPEED, isBoss = false) {
        this.x = x;
        this.y = y;
        this.width = isBoss ? 80 : 30;
        this.height = isBoss ? 80 : 30;
        this.hp = hp;
        this.maxHp = hp;
        this.speed = speed;
        this.isBoss = isBoss;
        this.moveDir = 1;
    }

    update() {
        this.y += this.speed;
        if (this.isBoss) {
            this.x += this.moveDir * 2;
            if (this.x <= 0 || this.x >= canvas.width - this.width) {
                this.moveDir *= -1;
            }
        }
    }

    draw() {
        ctx.fillStyle = this.isBoss ? '#800080' : '#4caf50';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        // Health bar for bosses or high HP enemies
        if (this.maxHp > 1) {
            ctx.fillStyle = 'red';
            ctx.fillRect(this.x, this.y - 10, this.width, 5);
            ctx.fillStyle = 'lime';
            ctx.fillRect(this.x, this.y - 10, (this.hp / this.maxHp) * this.width, 5);
        }
    }
}

class Item {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type; // 'COIN', 'ATTACK', 'MAGNET', 'SHIELD'
        this.radius = 10;
        this.speed = 2;
    }

    update(player) {
        if (player.magnetActive && this.type === 'COIN') {
            const dx = player.x + player.width / 2 - this.x;
            const dy = player.y + player.height / 2 - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
                this.x += dx / dist * 5;
                this.y += dy / dist * 5;
            }
        }
        this.y += this.speed;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        if (this.type === 'COIN') ctx.fillStyle = '#ffd700';
        else if (this.type === 'ATTACK') ctx.fillStyle = '#ff0000';
        else if (this.type === 'MAGNET') ctx.fillStyle = '#0000ff';
        else if (this.type === 'SHIELD') ctx.fillStyle = '#00ffff';
        ctx.fill();
        ctx.closePath();
    }
}

class Meteor {
    constructor(warningX, warningWidth) {
        this.warningX = warningX;
        this.warningWidth = warningWidth;
        this.timer = 60; // frames of warning
        this.active = false;
        this.x = warningX + Math.random() * warningWidth;
        this.y = -50;
        this.speed = 6;
        this.radius = 20;
    }

    update() {
        if (!this.active) {
            this.timer--;
            if (this.timer <= 0) this.active = true;
        } else {
            this.y += this.speed;
        }
    }

    draw() {
        if (!this.active) {
            ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
            ctx.fillRect(this.warningX, 0, this.warningWidth, canvas.height);
        } else {
            ctx.fillStyle = '#555';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// Game Objects
let player = new Player();
let projectiles = [];
let enemies = [];
let items = [];
let meteors = [];

function resetGame() {
    player = new Player();
    projectiles = [];
    enemies = [];
    items = [];
    meteors = [];
    distance = 0;
    coins = 0;
    score = 0;
    stage = 1;
    frameCount = 0;
}

function spawnWave() {
    const scaling = 1 + (distance / 2000) + (stage * 0.2);
    const enemyHP = Math.floor(BASE_ENEMY_HP * scaling);
    const enemySpeed = BASE_ENEMY_SPEED * (1 + (distance / 5000) + (stage * 0.1));
    
    const rowY = -50;
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
        const x = (canvas.width / (count + 1)) * (i + 1) - 15;
        enemies.push(new Enemy(x, rowY, enemyHP, enemySpeed));
    }
}

function spawnBoss() {
    const hp = 20 + Math.floor(distance / 100) + (stage * 10);
    enemies.push(new Enemy(canvas.width / 2 - 40, -100, hp, 1, true));
}

function spawnMeteor() {
    const width = 80 + Math.random() * 100;
    const x = Math.random() * (canvas.width - width);
    meteors.push(new Meteor(x, width));
}

function update() {
    if (gameState !== 'PLAYING') return;

    frameCount++;
    distance += 0.1;

    player.update();

    // Spawning
    if (frameCount % 100 === 0) spawnWave();
    if (Math.floor(distance) > 0 && Math.floor(distance) % BOSS_INTERVAL === 0 && frameCount % 100 === 0) {
        spawnBoss();
    }
    if (Math.floor(distance) > 0 && Math.floor(distance) % METEOR_INTERVAL === 0 && frameCount % 150 === 0) {
        spawnMeteor();
    }

    // Updates
    projectiles.forEach((p, i) => {
        p.update();
        if (p.y < 0) projectiles.splice(i, 1);
    });

    enemies.forEach((e, i) => {
        e.update();
        if (e.y > canvas.height) enemies.splice(i, 1);

        // Collision with player
        if (
            player.x < e.x + e.width &&
            player.x + player.width > e.x &&
            player.y < e.y + e.height &&
            player.y + player.height > e.y
        ) {
            if (player.shielded) {
                player.shielded = false;
                enemies.splice(i, 1);
            } else {
                gameOver();
            }
        }

        // Collision with projectiles
        projectiles.forEach((p, pi) => {
            if (
                p.x > e.x && p.x < e.x + e.width &&
                p.y > e.y && p.y < e.y + e.height
            ) {
                e.hp--;
                projectiles.splice(pi, 1);
                    if (e.hp <= 0) {
                        score += e.isBoss ? 500 : 10;
                        if (e.isBoss) {
                            stage++;
                        }
                        dropItem(e.x + e.width / 2, e.y + e.height / 2);
                        enemies.splice(i, 1);
                    }

            }
        });
    });

    items.forEach((it, i) => {
        it.update(player);
        if (it.y > canvas.height) items.splice(i, 1);

        if (
            player.x < it.x + it.radius &&
            player.x + player.width > it.x - it.radius &&
            player.y < it.y + it.radius &&
            player.y + player.height > it.y - it.radius
        ) {
            applyItem(it.type);
            items.splice(i, 1);
        }
    });

    meteors.forEach((m, i) => {
        m.update();
        if (m.y > canvas.height + 50) meteors.splice(i, 1);

        if (m.active) {
            const dx = (player.x + player.width / 2) - m.x;
            const dy = (player.y + player.height / 2) - m.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < m.radius + 20) {
                if (player.shielded) {
                    player.shielded = false;
                    meteors.splice(i, 1);
                } else {
                    gameOver();
                }
            }
        }
    });

    // HUD Update
    document.getElementById('stage').innerText = stage;
    document.getElementById('distance').innerText = Math.floor(distance);
    document.getElementById('coins').innerText = coins;
    document.getElementById('score').innerText = score;
    document.getElementById('hud-credits').innerText = credits;
}

function dropItem(x, y) {
    const rand = Math.random();
    if (rand < 0.6) {
        items.push(new Item(x, y, 'COIN'));
    } else if (rand < 0.7) {
        items.push(new Item(x, y, 'ATTACK'));
    } else if (rand < 0.8) {
        items.push(new Item(x, y, 'MAGNET'));
    } else {
        items.push(new Item(x, y, 'SHIELD'));
    }
}

function applyItem(type) {
    if (type === 'COIN') {
        coins += 1;
        score += 5;
    } else if (type === 'ATTACK') {
        player.projectileCount = Math.min(3, player.projectileCount + 1);
        player.fireRate = Math.max(8, player.fireRate - 1);
    } else if (type === 'MAGNET') {
        player.magnetActive = true;
        player.magnetTimer = 600;
    } else if (type === 'SHIELD') {
        player.shielded = true;
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Background stars/particles (simple)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    for (let i = 0; i < 20; i++) {
        const x = (Math.sin(i + frameCount * 0.01) * 0.5 + 0.5) * canvas.width;
        const y = ((i * 30 + frameCount) % canvas.height);
        ctx.fillRect(x, y, 2, 2);
    }

    player.draw();
    projectiles.forEach(p => p.draw());
    enemies.forEach(e => e.draw());
    items.forEach(it => it.draw());
    meteors.forEach(m => m.draw());
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

function startContinue() {
    gameState = 'CONTINUE';
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('continue-screen').classList.remove('hidden');
    document.getElementById('game-over-screen').classList.add('hidden');
    updateCreditsUI();
    
    let timer = 10;
    document.getElementById('continue-timer').innerText = timer;
    
    const interval = setInterval(() => {
        if (gameState !== 'CONTINUE') {
            clearInterval(interval);
            return;
        }
        timer--;
        document.getElementById('continue-timer').innerText = timer;
        if (timer <= 0) {
            clearInterval(interval);
            showFinalGameOver();
        }
    }, 1000);
}

function continueGame() {
    if (credits <= 0) {
        alert("Please insert a coin to continue!");
        return;
    }
    credits--;
    updateCreditsUI();
    gameState = 'PLAYING';
    document.getElementById('continue-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
}

function returnToTitle() {
    gameState = 'START';
    document.getElementById('game-over-screen').classList.add('hidden');
    document.getElementById('continue-screen').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('start-screen').classList.remove('hidden');
    updateCreditsUI();
}

function showFinalGameOver() {
    gameState = 'GAMEOVER';
    document.getElementById('continue-screen').classList.add('hidden');
    document.getElementById('game-over-screen').classList.remove('hidden');
    document.getElementById('final-distance').innerText = Math.floor(distance);
    document.getElementById('final-coins').innerText = coins;
    document.getElementById('final-score').innerText = score;
}

function gameOver() {
    startContinue();
}

function startGame() {
    if (credits <= 0) {
        alert("Please insert a coin to start!");
        return;
    }
    credits--;
    updateCreditsUI();
    resetGame();
    gameState = 'PLAYING';
    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('game-over-screen').classList.add('hidden');
    document.getElementById('continue-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
}

document.getElementById('start-button').addEventListener('click', startGame);
document.getElementById('restart-button').addEventListener('click', startGame);
document.getElementById('coin-button').addEventListener('click', insertCoin);
document.getElementById('coin-button-continue').addEventListener('click', insertCoin);
document.getElementById('continue-button').addEventListener('click', continueGame);
document.getElementById('title-button').addEventListener('click', returnToTitle);

gameLoop();
