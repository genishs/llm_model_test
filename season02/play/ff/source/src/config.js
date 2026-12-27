'use strict';
const path = require('node:path');

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_PATH = path.join(DATA_DIR, 'jjalmiworld.db');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const SESSION_COOKIE = 'jjalmi_sid';
const TIMEZONE = 'Asia/Seoul';

module.exports = { PORT, DATA_DIR, DB_PATH, UPLOADS_DIR, SESSION_COOKIE, TIMEZONE };
