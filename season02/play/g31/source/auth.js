const crypto = require('node:crypto');
const { db } = require('./db');

const SESSION_TIMEOUT = 60 * 60 * 1000; // 1 hour

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return { hash, salt };
}

function verifyPassword(password, hash, salt) {
    const currentHash = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(currentHash, 'hex'));
}

const sessions = new Map();

function createSession(userId) {
    const sessionId = crypto.randomBytes(32).toString('hex');
    sessions.set(sessionId, { userId, createdAt: Date.now() });
    return sessionId;
}

function getSession(sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return null;
    if (Date.now() - session.createdAt > SESSION_TIMEOUT) {
        sessions.delete(sessionId);
        return null;
    }
    return session;
}

function destroySession(sessionId) {
    sessions.delete(sessionId);
}

function authenticate(username, password) {
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    
    // Dummy hash for timing attack prevention
    const dummySalt = '0000000000000000';
    const dummyHash = crypto.scryptSync('dummy_password', dummySalt, 64).toString('hex');

    if (user) {
        if (verifyPassword(password, user.password_hash, user.salt)) {
            return user;
        }
    } else {
        crypto.timingSafeEqual(Buffer.from(dummyHash, 'hex'), Buffer.from(dummyHash, 'hex'));
    }

    return null;
}

module.exports = {
    hashPassword,
    verifyPassword,
    createSession,
    getSession,
    destroySession,
    authenticate
};
