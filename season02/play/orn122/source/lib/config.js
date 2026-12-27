'use strict';
const path = require('node:path');

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = process.env.DATA_DIR || './data';

module.exports = {
  PORT: Number.isFinite(PORT) && PORT > 0 ? PORT : 3000,
  DATA_DIR,
  DB_PATH: path.join(path.isAbsolute(DATA_DIR) ? DATA_DIR : path.join(process.cwd(), DATA_DIR), 'zzali.db'),
};
