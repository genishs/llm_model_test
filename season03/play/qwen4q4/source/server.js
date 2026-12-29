'use strict';

const http = require('node:http');
const path = require('node:path');
const config = require('./lib/config');
const { openDatabase } = require('./lib/db');
const createApp = require('./lib/app');

const db = openDatabase(config.DATA_DIR);
const app = createApp(db, path.join(__dirname, 'public'), config.DATA_DIR);

const server = http.createServer((req, res) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    // 요청 한 줄 로그: 시각·메서드·경로·상태 코드·소요 ms (본문·쿠키는 남기지 않음)
    console.log(`${new Date().toISOString()} ${req.method} ${req.url} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  Promise.resolve(app(req, res)).catch(() => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (!res.writableEnded) res.end('서버 오류가 발생했습니다');
  });
});

server.on('error', (err) => {
  console.error(`서버 시작 실패: ${err.code || err.message}`);
  process.exit(1);
});

server.listen(config.PORT, () => {
  console.log(`짭이월드 서버 실행 중 — http://localhost:${config.PORT} (DATA_DIR=${config.DATA_DIR})`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);