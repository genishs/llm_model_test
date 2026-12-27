const sqlite = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.DATA_DIR || './data';
const DB_PATH = path.join(DATA_DIR, 'database.db');

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const db = new sqlite.DatabaseSync(DB_PATH);

function initDb() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            nickname TEXT NOT NULL,
            mood TEXT NOT NULL,
            mood_text TEXT,
            profile_text TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            total_visitors INTEGER DEFAULT 0,
            today_visitors INTEGER DEFAULT 0,
            last_visit_date TEXT
        );

        CREATE TABLE IF NOT EXISTS guestbook (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            writer_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (writer_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS visits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            visitor_id INTEGER NOT NULL,
            visit_date TEXT NOT NULL,
            UNIQUE(user_id, visitor_id, visit_date),
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (visitor_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS diaries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            diary_date TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS photos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            filename TEXT NOT NULL,
            title TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS boards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS ilchon (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            requester_id INTEGER NOT NULL,
            receiver_id INTEGER NOT NULL,
            requester_call_receiver TEXT NOT NULL,
            receiver_call_requester TEXT NOT NULL,
            message TEXT,
            status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(requester_id, receiver_id),
            FOREIGN KEY (requester_id) REFERENCES users(id),
            FOREIGN KEY (receiver_id) REFERENCES users(id)
        );
    `);

    // Migration: Add privacy column to diaries
    try {
        db.exec('ALTER TABLE diaries ADD COLUMN privacy TEXT DEFAULT \'public\'');
    } catch (e) {
        // Column might already exist
    }
}


async function seedDb(auth) {
    const userCount = db.prepare('SELECT count(*) as count FROM users').get().count;
    if (userCount > 0) return;

    const seeds = [
        { username: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루', total: 100, today: 0 },
        { username: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져', total: 50, today: 0 },
        { username: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더', total: 30, today: 0 },
    ];

    for (const seed of seeds) {
        const { hash, salt } = auth.hashPassword('pass1234!');
        db.prepare(`
            INSERT INTO users (username, password_hash, salt, nickname, mood, mood_text, profile_text, total_visitors, today_visitors)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(seed.username, hash, salt, seed.nickname, seed.mood, seed.mood_text, '안녕하세요!', seed.total, seed.today);
    }

    const minjun = db.prepare('SELECT id FROM users WHERE username = ?').get('minjun').id;
    const soyeon = db.prepare('SELECT id FROM users WHERE username = ?').get('soyeon').id;
    const jiho = db.prepare('SELECT id FROM users WHERE username = ?').get('jiho').id;

    db.prepare('INSERT INTO guestbook (user_id, writer_id, content) VALUES (?, ?, ?)')
      .run(minjun, soyeon, '민준아 생일 축하해!');
    db.prepare('INSERT INTO guestbook (user_id, writer_id, content) VALUES (?, ?, ?)')
      .run(minjun, soyeon, '오늘 같이 점심 먹자');

    // v3 Seeds
    db.prepare(`
        INSERT OR IGNORE INTO ilchon (requester_id, receiver_id, requester_call_receiver, receiver_call_requester, status)
        VALUES (?, ?, ?, ?, 'accepted')
    `).run(minjun, soyeon, '단짝', '듬직이');

    db.prepare(`
        INSERT OR IGNORE INTO ilchon (requester_id, receiver_id, requester_call_receiver, receiver_call_requester, message, status)
        VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(jiho, minjun, '형님', '막내', '일촌 해요!');
}

module.exports = {
    db,
    initDb,
    seedDb
};
