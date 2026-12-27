'use strict';

const http = require('node:http');
const config = require('./src/config');
const db = require('./src/db');
const log = require('./src/log');
const { route } = require('./src/routes');
const util = require('./src/util');

db.init();

const server = http.createServer((req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    let path = '/';
    try {
      path = new URL(req.url, 'http://localhost').pathname;
    } catch { /* ignore */ }
    log.write(`${new Date().toISOString()} ${req.method} ${path} ${res.statusCode} ${Date.now() - started}ms`);
  });

  try {
    const url = new URL(req.url, 'http://localhost');
    route(req, res, url);
  } catch (err) {
    const status = err && err.statusCode ? err.statusCode : 500;
    if (status >= 500) {
      // 서버 오류 상세는 클라이언트에 노출하지 않는다
      process.stderr.write(`${new Date().toISOString()} ERROR ${err && err.stack ? err.stack : String(err)}\n`);
    }
    if (!res.headersSent) {
      util.sendHtml(res, status, '<!doctype html><meta charset="utf-8"><p class="msg error">요청을 처리하지 못했습니다</p>');
    } else {
      res.end();
    }
  }
});

server.listen(config.port, () => {
  log.write(`[${new Date().toISOString()}] 짭이월드 서버 시작: http://localhost:${config.port} (DATA_DIR=${config.dataDir})`);
});

process.on('SIGINT', () => {
  log.write(`[${new Date().toISOString()}] 서버 종료`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000);
});