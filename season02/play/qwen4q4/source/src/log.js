'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

let fileStream = null;

function openLogFile() {
  if (fileStream) return;
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fileStream = fs.createWriteStream(path.join(config.dataDir, 'requests.log'), { flags: 'a' });
  } catch {
    fileStream = null;
  }
}

// 한 줄 로그: 시각 메서드 경로 상태코드 소요ms (요청 본문·비밀번호·쿠키는 남기지 않음)
function write(line) {
  const text = `${line}\n`;
  process.stdout.write(text);
  openLogFile();
  if (fileStream) fileStream.write(text);
}

module.exports = { write };