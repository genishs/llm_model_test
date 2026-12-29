'use strict';
const path = require('node:path');
const portRaw = Number.parseInt(process.env.PORT || '3000', 10);
module.exports = {
  PORT: Number.isFinite(portRaw) && portRaw > 0 && portRaw < 65536 ? portRaw : 3000,
  DATA_DIR: process.env.DATA_DIR || './data',
  DB_PATH: path.join(process.env.DATA_DIR || './data', 'app.db'),
  SESSION_MAX_AGE: 7 * 24 * 60 * 60,
};
