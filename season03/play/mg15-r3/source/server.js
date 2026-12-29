'use strict';
const http = require('node:http');
const { PORT } = require('./lib/config');
const { initDb } = require('./lib/db');
const { route } = require('./lib/handlers');

const db = initDb();
const server = http.createServer((req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    let pathname = req.url || '';
    try { pathname = new URL(req.url, 'http://localhost').pathname; } catch {}
    console.log(`${new Date().toISOString()} ${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
  });
  route(db, req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('서버 오류가 발생했습니다');
    } else if (!res.writableEnded) res.end();
  });
});
server.listen(PORT, () => console.log(`짭이월드 listening on ${PORT}`));
