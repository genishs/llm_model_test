import http from 'node:http';
import { loadConfig } from './src/config.js';
import { openDatabase } from './src/database.js';
import { createRequestHandler } from './src/app.js';

const config = loadConfig();
const db = openDatabase(config);
const handler = createRequestHandler({ db, config });

const server = http.createServer((req, res) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    let pathname = '/';
    try {
      pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {}
    const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`${new Date().toISOString()} ${req.method} ${pathname} ${res.statusCode} ${elapsed.toFixed(1)}ms`);
  });
  handler(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('서버 오류가 발생했습니다.');
    } else {
      res.end();
    }
  });
});

server.listen(config.port, '0.0.0.0', () => {
  console.log(`짭이월드 서버가 ${server.address().port} 포트에서 시작되었습니다.`);
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
