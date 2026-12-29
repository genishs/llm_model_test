const http = require('node:http');
const { db } = require('./db');
const { getSession } = require('./auth');
const { renderMain } = require('./routes/index');
const { handleSignup, handleLogin, handleLogout, renderSignup, sendError } = require('./routes/auth');
const { handleHompy } = require('./routes/hompy');
const { handleWrite: handleGuestbookWrite, handleDelete: handleGuestbookDelete } = require('./routes/guestbook');
const { handleWrite: handleDiaryWrite, handleDelete: handleDiaryDelete } = require('./routes/diary');
const { handleWrite: handleBoardWrite, handleDelete: handleBoardDelete } = require('./routes/board');
const { handleUpload, handleDelete: handlePhotoDelete, handleCommentWrite, handleCommentDelete } = require('./routes/photos');
const { renderIlchonPage, handleIlchonRequest, handleIlchonAccept, handleIlchonReject } = require('./routes/ilchon');

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  const start = Date.now();
  const { method, url } = req;
  const ip = req.socket.remoteAddress;

  // IP Rate Limiting (20 requests per minute)
  const now = Date.now();
  const rateLimit = db.prepare('SELECT count, window_start FROM rate_limits WHERE ip = ?').get(ip);
  if (rateLimit) {
    const windowStart = new Date(rateLimit.window_start).getTime();
    if (now - windowStart < 60000) {
      if (rateLimit.count >= 20) {
        res.writeHead(429, { 'Content-Type': 'text/plain' });
        return res.end('Too many requests. Please try again in a minute.');
      }
      db.prepare('UPDATE rate_limits SET count = count + 1 WHERE ip = ?').run(ip);
    } else {
      db.prepare('UPDATE rate_limits SET count = 1, window_start = ? WHERE ip = ?').run(new Date().toISOString(), ip);
    }
  } else {
    db.prepare('INSERT INTO rate_limits (ip, count, window_start) VALUES (?, 1, ?)').run(ip, new Date().toISOString());
  }

  // Logging
  const onEnd = () => {
    const duration = Date.now() - start;
    // We don't have res.statusCode here easily in some Node versions, 
    // but we can capture it by overriding res.writeHead
  };

  // Override writeHead to log status code
  const originalWriteHead = res.writeHead;
  res.writeHead = function(statusCode, headers) {
    res.statusCode = statusCode;
    originalWriteHead.call(this, statusCode, headers);
  };

  // Routing
  const parsedUrl = new URL(url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === '/healthz') {
      db.prepare('SELECT 1').get();
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('OK');
    }

    if (pathname === '/') {
      const cookies = req.headers.cookie || '';
      const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
      const session = getSession(sessionId);
      
      if (session) {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.userId);
        const requestCount = db.prepare('SELECT count(*) as count FROM ilchon_requests WHERE to_user_id = ? AND status = \'pending\'').get(session.userId).count;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(renderMain(user.id, user.nickname, requestCount));
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(renderMain(null, null));
      }
    }

    if (pathname === '/signup') {
      if (method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(renderSignup());
      } else if (method === 'POST') {
        return handleSignup(req, res);
      }
    }

    if (pathname === '/login') {
      if (method === 'POST') {
        return handleLogin(req, res);
      }
    }

    if (pathname === '/logout') {
      return handleLogout(req, res);
    }

    if (pathname === '/profile/update' && method === 'POST') {
      const { handleUpdate } = require('./routes/profile');
      return handleUpdate(req, res);
    }

    if (pathname === '/ilchon') {
      const cookies = req.headers.cookie || '';
      const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
      const session = getSession(sessionId);
      if (!session) {
        res.writeHead(302, { 'Location': '/' });
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderIlchonPage(session.userId));
    }

    if (pathname === '/ilchon/request' && method === 'POST') {
      const cookies = req.headers.cookie || '';
      const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
      const session = getSession(sessionId);
      if (!session) {
        res.writeHead(302, { 'Location': '/' });
        return res.end();
      }
      return handleIlchonRequest(req, res, session);
    }

    if (pathname === '/ilchon/accept' && method === 'POST') {
      const cookies = req.headers.cookie || '';
      const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
      const session = getSession(sessionId);
      if (!session) {
        res.writeHead(302, { 'Location': '/' });
        return res.end();
      }
      return handleIlchonAccept(req, res, session);
    }

    if (pathname === '/ilchon/reject' && method === 'POST') {
      const cookies = req.headers.cookie || '';
      const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
      const session = getSession(sessionId);
      if (!session) {
        res.writeHead(302, { 'Location': '/' });
        return res.end();
      }
      return handleIlchonReject(req, res, session);
    }

    if (pathname.startsWith('/hompy/')) {
      const cookies = req.headers.cookie || '';
      const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
      const session = getSession(sessionId);
      
      if (!session) {
        res.writeHead(302, { 'Location': '/' });
        return res.end();
      }

      if (pathname.endsWith('/random')) {
        const { handleRandomSurfing } = require('./routes/hompy');
        return handleRandomSurfing(req, res, session);
      }

      return handleHompy(req, res, session);
    }

    if (pathname === '/guestbook/write' && method === 'POST') {
      return handleGuestbookWrite(req, res);
    }
    if (pathname === '/guestbook/delete' && method === 'GET') {
      return handleGuestbookDelete(req, res);
    }
    if (pathname === '/diary/write' && method === 'POST') {
      return handleDiaryWrite(req, res);
    }
    if (pathname === '/diary/delete' && method === 'GET') {
      return handleDiaryDelete(req, res);
    }
    if (pathname === '/board/write' && method === 'POST') {
      return handleBoardWrite(req, res);
    }
    if (pathname === '/board/delete' && method === 'GET') {
      return handleBoardDelete(req, res);
    }
    if (pathname === '/photos/upload' && method === 'POST') {
      return handleUpload(req, res);
    }
    if (pathname === '/photos/delete' && method === 'GET') {
      return handlePhotoDelete(req, res);
    }
    if (pathname === '/photos/comment/write' && method === 'POST') {
      return handleCommentWrite(req, res);
    }
    if (pathname === '/photos/comment/delete' && method === 'GET') {
      return handleCommentDelete(req, res);
    }


    if (pathname.startsWith('/public/photos/')) {
      const fs = require('node:fs');
      const path = require('node:path');
      const DATA_DIR = process.env.DATA_DIR || './data';
      const fileName = pathname.split('/public/photos/')[1];
      const filePath = path.join(DATA_DIR, 'photos', fileName);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath);
        const ext = path.extname(filePath);
        const mimeTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'image/jpeg' });
        return res.end(content);
      }
    }

    if (pathname.startsWith('/public/')) {
      const fs = require('node:fs');
      const path = require('node:path');
      const filePath = path.join(__dirname, pathname);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath);
        const ext = path.extname(filePath);
        const mimeTypes = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'text/plain' });
        return res.end(content);
      }
    }

    res.writeHead(404);
    res.end('Not Found');

  } catch (e) {
    console.error(e);
    sendError(res, '서버 내부 오류가 발생했습니다.', 500);
  } finally {
    const duration = Date.now() - start;
    console.log(`${new Date().toISOString()} ${method} ${pathname} ${res.statusCode || 404} ${duration}ms`);
  }
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
