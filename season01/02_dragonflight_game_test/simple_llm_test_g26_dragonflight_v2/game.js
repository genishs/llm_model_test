/**
 * Dragon Flight - Game Logic
 * A vertical scrolling shooter
 */

// --- Constants & Configuration ---
const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 640;
const PLAYER_SIZE = 40;
const BULLET_SIZE = 6;
const ENEMY_SIZE = 40;
const COIN_SIZE = 15;
const ITEM_SIZE = 25;

const COLORS = {
    PLAYER: '#44ff44',
    ENEMY: '#ff4444',
    BULLET: '#ffff00',
    COIN: '#ffd700',
    POWERUP_FIRE_RATE: '#ff00ff',
    POWERUP_MAGNET: '#00ffff',
    POWERUP_SHIELD: '#ffffff',
    METEOR: '#888888',
    BOSS: '#aa00ff',
    TEXT: '#ffffff',
    PARTICLE_EXPLOSION: '#ff8800'
};

// --- Math & Utilities ---
const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

// --- Audio Manager (Web Audio API) ---
class AudioManager {
    constructor() {
        this.audioCtx = null;
    }

    init() {
        if (this.audioCtx) return;
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    playShootSound() {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(440, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(10, this.audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.1);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.1);
    }

    playExplosionSound() {
        if (!this.audioCtx) return;
        const bufferSize = this.audioCtx.sampleRate * 0.2;
        const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        const noise = this.audioCtx.createBufferSource();
        noise.buffer = buffer;
        const filter = this.audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, this.audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(10, this.audioCtx.currentTime + 0.2);
        const gain = this.audioCtx.createGain();
        gain.gain.setValueAtTime(0.3, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.2);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.audioCtx.destination);
        noise.start();
    }

    playCoinSound() {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, this.audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.1);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.1);
    }

    playPowerupSound() {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, this.audioCtx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.3);
    }
}

// --- Base Entity Class ---
class Entity {
    constructor(x, y, radius) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.markedForDeletion = false;
    }
    update(deltaTime) {}
    draw(ctx) {}
}

class Particle extends Entity {
    constructor(x, y, color) {
        super(x, y, Math.random() * 3 + 1);
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = (Math.random() - 0.5) * 6;
        this.life = 1.0;
        this.decay = 0.02 + Math.random() * 0.03;
        this.color = color;
    }
    update(deltaTime) {
        super.update(deltaTime);
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        if (this.life <= 0) this.markedForDeletion = true;
    }
    draw(ctx) {
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

class Projectile extends Entity {
    constructor(x, y, speed, color = COLORS.BULLET) {
        super(x, y, 5);
        this.speed = speed;
        this.color = color;
    }
    update() {
        this.y -= this.speed;
        if (this.y < -20) this.markedForDeletion = true;
    }
    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        // Glow effect
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class Player extends Entity {
    constructor(canvasWidth, canvasHeight) {
        super(canvasWidth / 2, canvasHeight - 80, 20);
        this.width = PLAYER_SIZE;
        this.height = PLAYER_SIZE;
        this.speed = 7;
        this.input = { left: false, right: false };
        this.fireRate = 300; // ms between shots
        this.lastShotTime = 0;
        this.magnetRange = 0;
        this.shield = 0; // duration
        this.color = COLORS.PLAYER;
    }

    update(deltaTime, inputHandler) {
        // Keyboard Movement
        if (inputHandler.keys['ArrowLeft'] || inputHandler.keys['KeyA']) {
            this.x -= this.speed;
        }
        if (inputHandler.keys['ArrowRight'] || inputHandler.keys['KeyD']) {
            this.x += this.speed;
        }

        // Mouse/Touch Movement (if active)
        if (inputHandler.mouseX !== null) {
            const dx = inputHandler.mouseX - this.x;
            this.x += dx * 0.2; // Smoothing
        }

        this.x = clamp(this.x, this.width, CANVAS_WIDTH - this.width);
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Draw Dragon Body (Procedural)
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;

        // Body
        ctx.beginPath();
        ctx.moveTo(0, -20); // Nose
        ctx.lineTo(-20, 15); // Wing bottom left
        ctx.lineTo(0, 5);   // Body bottom
        ctx.lineTo(20, 15);  // Wing bottom right
        ctx.closePath();
        ctx.fill();

        // Eyes
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(-5, -5, 3, 0, Math.PI * 2);
        ctx.arc(5, -5, 3, 0, Math.PI * 2);
        ctx.fill();

        // Shield effect
        if (this.shield > 0) {
            ctx.strokeStyle = COLORS.POWERUP_SHIELD;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 35, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }
}

class Enemy extends Entity {
    constructor(x, y, type = 'basic') {
        super(x, y, 20);
        this.type = type;
        this.speed = 2 + Math.random() * 2;
        this.hp = type === 'boss' ? 50 : 3;
        this.maxHp = this.hp;
        this.width = ENEMY_SIZE;
        this.height = ENEMY_SIZE;
        this.color = type === 'boss' ? COLORS.BOSS : COLORS.ENEMY;
        this.shootTimer = Math.random() * 100;
    }

    update() {
        this.y += this.speed;
        if (this.y > CANVAS_HEIGHT + 50) this.markedForDeletion = true;

        // Boss behavior or enemy shooting? Let's keep it simple: enemies move down.
        // Bosses could shoot, but let's stick to simple requirements for now.
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        // Draw Enemy Dragon
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.moveTo(0, 20);  // Tail
        ctx.lineTo(-20, -10); // Wing left
        ctx.lineTo(0, -5);   // Body
        ctx.lineTo(20, -10);  // Wing right
        ctx.closePath();
        ctx.fill();

        // Health Bar
        if (this.maxHp > 1) {
            ctx.fillStyle = 'red';
            ctx.fillRect(-20, -25, 40, 4);
            ctx.fillStyle = 'lime';
            ctx.fillRect(-20, -25, (this.hp / this.maxHp) * 40, 4);
        }

        ctx.restore();
    }
}

class Meteor extends Entity {
    constructor(x, y, speed) {
        super(x, y, 30);
        this.speed = speed;
        this.warning = true;
        this.warningTimer = 60; // frames
        this.warningX = x;
        this.warningY = y;
    }

    update() {
        if (this.warning) {
            this.warningTimer--;
            if (this.warningTimer <= 0) {
                this.warning = false;
                this.y = this.warningY;
                this.x = this.warningX;
            }
        } else {
            this.y += this.speed;
            if (this.y > CANVAS_HEIGHT + 100) this.markedForDeletion = true;
        }
    }

    draw(ctx) {
        if (this.warning) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(this.warningX - 40, this.warningY);
            ctx.lineTo(this.warningX + 40, this.warningY);
            ctx.stroke();
            ctx.setLineDash([]);
        } else {
            ctx.fillStyle = COLORS.METEOR;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

class Item extends Entity {
    constructor(x, y, type) {
        super(x, y, 12);
        this.type = type; // 'coin', 'fire_rate', 'magnet', 'shield'
        this.color = this.getColor();
    }

    getColor() {
        switch(this.type) {
            case 'coin': return COLORS.COIN;
            case 'fire_rate': return COLORS.POWERUP_FIRE_RATE;
            case 'magnet': return COLORS.POWERUP_MAGNET;
            case 'shield': return COLORS.POWERUP_SHIELD;
            default: return '#fff';
        }
    }

    update() {
        this.y += 2;
        if (this.y > CANVAS_HEIGHT + 20) this.markedForDeletion = true;
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.stroke();
    }
}

// --- Game Engine ---
class GameEngine {
    constructor(canvas, hud) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.hud = hud;
        this.audio = new AudioManager();
        
        this.player = null;
        this.entities = [];
        this.projectiles = [];
        this.enemies = [];
        this.items = [];
        this.particles = [];
        this.meteors = [];
        
        this.score = 0;
        this.distance = 0;
        this.coins = 0;
        this.gameState = 'START'; // START, PLAYING, GAMEOVER
        this.lastTime = 0;
        
        this.spawnTimer = 0;
        this.bossTimer = 0;
        this.difficulty = 1;

        this.input = {
            keys: {},
            mouseX: null
        };

        this.setupInput();
    }

    setupInput() {
        window.addEventListener('keydown', (e) => this.input.keys[e.code] = true);
        window.addEventListener('keyup', (e) => this.input.keys[e.code] = false);
        const updateMousePos = (clientX) => {
            const rect = this.canvas.getBoundingClientRect();
            this.input.mouseX = (clientX - rect.left) * (this.canvas.width / rect.width);
        };
        this.canvas.addEventListener('mousemove', (e) => updateMousePos(e.clientX));
        this.canvas.addEventListener('mouseleave', () => this.input.mouseX = null);
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            updateMousePos(e.touches[0].clientX);
        }, { passive: false });
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            updateMousePos(e.touches[0].clientX);
        }, { passive: false });
        this.canvas.addEventListener('touchend', () => this.input.mouseX = null);
    }

    start() {
        this.audio.init();
        this.gameState = 'PLAYING';
        this.player = new Player(CANVAS_WIDTH, CANVAS_HEIGHT);
        this.score = 0;
        this.distance = 0;
        this.coins = 0;
        this.difficulty = 1;
        this.entities = [];
        this.projectiles = [];
        this.enemies = [];
        this.items = [];
        this.particles = [];
        this.meteors = [];
        this.spawnTimer = 0;
        this.bossTimer = 0;
        this.requestAnimationFrame = requestAnimationFrame(this.loop.bind(this));
    }

    gameOver() {
        this.gameState = 'GAMEOVER';
        this.audio.playExplosionSound();
        document.getElementById('final-score').innerText = Math.floor(this.score);
        document.getElementById('overlay-gameover').classList.remove('hidden');
    }

    spawn() {
        this.spawnTimer++;
        const spawnRate = Math.max(30, 100 - (this.difficulty * 2));
        
        if (this.spawnTimer % Math.floor(spawnRate) === 0) {
            // Spawn Enemy
            const x = 50 + Math.random() * (CANVAS_WIDTH - 100);
            this.enemies.push(new Enemy(x, -50));
        }

        // Spawn Meteor
        if (Math.random() < 0.005) {
            const x = 50 + Math.random() * (CANVAS_WIDTH - 100);
            this.meteors.push(new Meteor(x, -50, 4 + this.difficulty));
        }

        // Boss Spawn
        if (this.gameState === 'PLAYING' && this.score > 0 && Math.floor(this.score) % 2000 < 10) {
             // This is a crude way to trigger a boss every 2000 score
             // Let's use a counter instead
        }
        
        // Simple boss logic: every 1000 score points
        this.bossTimer++;
        if (this.bossTimer > 2000) {
            this.enemies.push(new Enemy(CANVAS_WIDTH / 2, -100, 'boss'));
            this.bossTimer = 0;
        }

        // Increase difficulty
        this.difficulty += 0.0001;
    }

    update(deltaTime) {
        if (this.gameState !== 'PLAYING') return;

        this.distance += 0.1 * this.difficulty;
        this.score += 0.01 * this.difficulty;
        this.updateHUD();

        this.player.update(deltaTime, this.input);
        if (this.player.shield > 0) this.player.shield -= deltaTime;

        // Auto-shoot
        const now = Date.now();
        if (now - this.player.lastShotTime > this.player.fireRate) {
            this.projectiles.push(new Projectile(this.player.x, this.player.y - 20));
            this.player.lastShotTime = now;
            this.audio.playShootSound();
        }

        this.spawn();

        // Update all entities
        this.projectiles.forEach(p => p.update(deltaTime));
        this.enemies.forEach(e => e.update(deltaTime));
        this.items.forEach(i => i.update(deltaTime));
        this.meteors.forEach(m => m.update(deltaTime));
        this.particles.forEach(p => p.update(deltaTime));

        this.checkCollisions();

        // Cleanup
        this.projectiles = this.projectiles.filter(p => !p.markedForDeletion);
        this.enemies = this.enemies.filter(e => !e.markedForDeletion);
        this.items = this.items.filter(i => !i.markedForDeletion);
        this.meteors = this.meteors.filter(m => !m.markedForDeletion);
        this.particles = this.particles.filter(p => !p.markedForDeletion);
    }

    checkCollisions() {
        // Projectiles vs Enemies
        for (let p of this.projectiles) {
            for (let e of this.enemies) {
                const dist = Math.hypot(p.x - e.x, p.y - e.y);
                if (dist < e.radius + p.radius) {
                    p.markedForDeletion = true;
                    e.hp -= 1;
                    if (e.hp <= 0) {
                        e.markedForDeletion = true;
                        this.score += e.type === 'boss' ? 500 : 100;
                        this.createExplosion(e.x, e.y, e.type === 'boss' ? COLORS.BOSS : COLORS.ENEMY);
                        this.audio.playExplosionSound();
                        
                        // Drop items
                        if (Math.random() < 0.3) {
                            const types = ['coin', 'coin', 'fire_rate', 'magnet', 'shield'];
                            const type = types[Math.floor(Math.random() * types.length)];
                            this.items.push(new Item(e.x, e.y, type));
                        }
                    }
                }
            }
        }

        // Player vs Enemies
        for (let e of this.enemies) {
            const dist = Math.hypot(this.player.x - e.x, this.player.y - e.y);
            if (dist < this.player.radius + e.radius) {
                if (this.player.shield > 0) {
                    this.player.shield = 0;
                    e.markedForDeletion = true;
                    this.createExplosion(e.x, e.y, COLORS.ENEMY);
                } else {
                    this.gameOver();
                }
            }
        }

        // Player vs Items
        for (let i of this.items) {
            const dist = Math.hypot(this.player.x - i.x, this.player.y - i.y);
            if (dist < this.player.radius + i.radius) {
                i.markedForDeletion = true;
                this.handleItemCollection(i.type);
            }
        }

        // Player vs Meteors
        for (let m of this.meteors) {
            if (!m.warning) {
                const dist = Math.hypot(this.player.x - m.x, this.player.y - m.y);
                if (dist < this.player.radius + m.radius) {
                    if (this.player.shield > 0) {
                        this.player.shield = 0;
                        m.markedForDeletion = true;
                        this.createExplosion(m.x, m.y, COLORS.METEOR);
                    } else {
                        this.gameOver();
                    }
                }
            }
        }

        // Magnet effect
        if (this.player.magnetRange > 0) {
            this.items.forEach(item => {
                const dist = Math.hypot(this.player.x - item.x, this.player.y - item.y);
                if (dist < this.player.magnetRange) {
                    const dx = this.player.x - item.x;
                    const dy = this.player.y - item.y;
                    item.x += dx * 0.1;
                    item.y += dy * 0.1;
                }
            });
        }
    }

    handleItemCollection(type) {
        switch(type) {
            case 'coin':
                this.coins += 5;
                this.score += 50;
                this.audio.playCoinSound();
                break;
            case 'fire_rate':
                this.player.fireRate = 100;
                setTimeout(() => this.player.fireRate = 300, 5000);
                this.audio.playPowerupSound();
                break;
            case 'magnet':
                this.player.magnetRange = 150;
                setTimeout(() => this.player.magnetRange = 0, 5000);
                this.audio.playPowerupSound();
                break;
            case 'shield':
                this.player.shield = 5000;
                this.audio.playPowerupSound();
                break;
        }
    }

    createExplosion(x, y, color) {
        for (let i = 0; i < 15; i++) {
            this.particles.push(new Particle(x, y, color));
        }
    }

    updateHUD() {
        document.getElementById('score').innerText = Math.floor(this.score);
        document.getElementById('distance').innerText = Math.floor(this.distance);
        document.getElementById('coins').innerText = this.coins;
    }

    draw() {
        this.ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        
        // Background (simple scrolling effect)
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        
        // Stars (simulated with particles or simple rects)
        this.ctx.fillStyle = '#fff';
        for(let i=0; i<20; i++) {
            const x = (Math.sin(Date.now() * 0.001 + i) * 0.5 + 0.5) * CANVAS_WIDTH;
            const y = ((Date.now() * 0.1 + i * 100) % CANVAS_HEIGHT);
            this.ctx.fillRect(x, y, 2, 2);
        }

        this.meteors.forEach(m => m.draw(this.ctx));
        this.items.forEach(i => i.draw(this.ctx));
        this.projectiles.forEach(p => p.draw(this.ctx));
        this.enemies.forEach(e => e.draw(this.ctx));
        this.player.draw(this.ctx);
        this.particles.forEach(p => p.draw(this.ctx));
    }

    loop(time) {
        const deltaTime = time - this.lastTime;
        this.lastTime = time;

        this.update(deltaTime);
        this.draw();

        if (this.gameState === 'PLAYING') {
            this.requestAnimationFrame(this.loop.bind(this));
        }
    }
}

// --- Initialize ---
window.addEventListener('load', () => {
    const canvas = document.getElementById('gameCanvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const hud = document.getElementById('hud');
    
    const engine = new GameEngine(canvas, hud);

    document.getElementById('btn-start').addEventListener('click', () => {
        document.getElementById('overlay-start').classList.add('hidden');
        engine.start();
    });

    document.getElementById('btn-restart').addEventListener('click', () => {
        document.getElementById('overlay-gameover').classList.add('hidden');
        engine.start();
    });
});
