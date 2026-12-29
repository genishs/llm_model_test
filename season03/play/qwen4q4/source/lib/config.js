'use strict';

const path = require('node:path');

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT 환경 변수가 올바르지 않습니다');
}

module.exports = { PORT, DATA_DIR };