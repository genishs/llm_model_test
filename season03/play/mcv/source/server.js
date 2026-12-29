const http = require('http');
const url = require('url');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const { initDB } = require('./db');
const auth = require('./auth');
const routes = require('./routes');
const { escapeHtml } = require('./utils');

const PORT = parseInt(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || './data';

const db = initDB(DATA_DIR);

// 세션 저장용 테이블 생성 (미완성なら create)
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    session_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expired_at TEXT NOT NULL
  )
`);

function logRequest(method, pathname, status, duration) {
  const now = new Date().toISOString();
  console.log(`${now} ${method} ${pathname} ${status} ${duration}ms`);
}

function handleRequest(req, res) {
  const startTime = Date.now();
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query;

  const cookieHeader = req.headers.cookie || '';
  const cookies = routes.parseCookies(cookieHeader);
  const visitorId = routes.getSessionUserId(cookies, db);

  res.setHeader('Content-Type', 'text/html; charset=UTF-8');

  // /healthz
  if (pathname === '/healthz' && req.method === 'GET') {
    try {
      db.prepare('SELECT 1').get();
      res.statusCode = 200;
      res.end('OK');
      logRequest(req.method, pathname, 200, Date.now() - startTime);
      return;
    } catch (e) {
      res.statusCode = 500;
      res.end('DB Error');
      logRequest(req.method, pathname, 500, Date.now() - startTime);
      return;
    }
  }

  // /signup GET
  if (pathname === '/signup' && req.method === 'GET') {
    res.end(routes.renderSignupPage());
    logRequest(req.method, pathname, 200, Date.now() - startTime);
    return;
  }

  // /signup POST
  if (pathname === '/signup' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const id = params.get('id')?.trim();
      const password = params.get('password');
      const passwordConfirm = params.get('password_confirm');
      const nickname = params.get('nickname')?.trim();

      // Validation
      if (!id || !/^[a-z0-9_]{4,16}$/.test(id)) {
        res.statusCode = 400;
        res.end('아이디는 소문자·숫자·밑줄 4~16자로 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!password || password.length < 8) {
        res.statusCode = 400;
        res.end('비밀번호는 8자 이상 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
        res.statusCode = 400;
        res.end('비밀번호에 영문과 숫자를 각각 포함해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (password !== passwordConfirm) {
        res.statusCode = 400;
        res.end('비밀번호가 일치하지 않습니다');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!nickname || nickname.length < 2 || nickname.length > 10) {
        res.statusCode = 400;
        res.end('닉네임은 2~10자로 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      // Check duplicate id
      const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
      if (existing) {
        res.statusCode = 400;
        res.end('이미 사용 중인 아이디입니다');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      // Create user
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = auth.hashPassword(password, salt);
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO users (id, password_hash, salt, nickname, title, mood, mood_text, profile_text, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, passwordHash, salt, nickname, `${nickname}님의 미니홈피`, '평온', '', '안녕하세요!', now);

      // Auto login
      const sessionId = auth.generateSessionId();
      const expiredAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare('INSERT INTO sessions (session_id, user_id, created_at, expired_at) VALUES (?, ?, ?, ?)').run(sessionId, id, now, expiredAt);

      res.setHeader('Set-Cookie', auth.createSessionCookie(sessionId));
      res.statusCode = 302;
      res.setHeader('Location', '/');
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /login GET
  if (pathname === '/login' && req.method === 'GET') {
    res.end(routes.renderMainPage(visitorId, db, cookies));
    logRequest(req.method, pathname, 200, Date.now() - startTime);
    return;
  }

  // /login POST
  if (pathname === '/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const id = params.get('id')?.trim();
      const password = params.get('password');

      // Always hash and compare to prevent timing attack
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      let valid = false;
      if (user) {
        valid = auth.verifyPassword(password, user.password_hash, user.salt);
      } else {
        // Fake hash to prevent timing attack
        const fakeSalt = crypto.randomBytes(16).toString('hex');
        auth.verifyPassword(password, crypto.scryptSync(password, fakeSalt, 64).toString('hex'), fakeSalt);
      }

      if (!valid) {
        res.statusCode = 401;
        res.end('아이디 또는 비밀번호가 올바르지 않습니다');
        logRequest(req.method, pathname, 401, Date.now() - startTime);
        return;
      }

      // New session on success
      const sessionId = auth.generateSessionId();
      const now = new Date().toISOString();
      const expiredAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare('INSERT INTO sessions (session_id, user_id, created_at, expired_at) VALUES (?, ?, ?, ?)').run(sessionId, user.id, now, expiredAt);

      res.setHeader('Set-Cookie', auth.createSessionCookie(sessionId));
      res.statusCode = 302;
      res.setHeader('Location', '/');
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /logout
  if (pathname === '/logout' && req.method === 'GET') {
    const sessionId = cookies.session;
    routes.invalidateSession(db, sessionId);
    res.setHeader('Set-Cookie', auth.logoutCookie());
    res.statusCode = 302;
    res.setHeader('Location', '/');
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }
  // /hompy/<id>/random GET - 파도타기 (must come before /hompy/<id>)
  if (pathname.startsWith('/hompy/') && pathname.endsWith('/random') && req.method === 'GET') {
    const parts = pathname.split('/');
    const hostId = parts[2];
    if (!hostId) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    // Get ilchon relations of the host
    const ilchons = db.prepare(`
      SELECT i.friend_id, i.my_name
      FROM ilchon i
      WHERE i.user_id = ? AND i.status = 'confirmed'
    `).all(hostId);

    // Filter out self
    const validIlchons = ilchons.filter(i => i.friend_id !== visitorId);

    if (validIlchons.length === 0) {
      res.end('<div style="text-align:center;padding:40px;">갈 곳이 없어요</div>');
      logRequest(req.method, pathname, 200, Date.now() - startTime);
      return;
    }

    // Random selection
    const randomIndex = Math.floor(Math.random() * validIlchons.length);
    const target = validIlchons[randomIndex];

    res.statusCode = 302;
    res.setHeader('Location', `/hompy/${target.friend_id}`);
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }

  // /hompy/<id>

  if (pathname.startsWith('/hompy/')) {
    const parts = pathname.split('/');
    const userId = parts[2];
    if (!userId) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    const tab = query.tab || 'home';
    const hompyHtml = routes.renderMiniHompyWindow(userId, tab, visitorId, db, cookies, query);

    if (!hompyHtml) {
      res.statusCode = 404;
      res.end('Not Found');
    } else {
      res.end(hompyHtml);
    }
    logRequest(req.method, pathname, 200, Date.now() - startTime);
    return;
  }

  // /guestbook POST (write)
  if (pathname === '/guestbook' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const userId = params.get('user_id');
      const content = params.get('content')?.trim();

      if (!content || content.length === 0) {
        res.statusCode = 400;
        res.end('방명록 내용을 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (content.length > 500) {
        res.statusCode = 400;
        res.end('방명록은 500자 이내로 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      db.prepare('INSERT INTO guestbooks (user_id, visitor_id, content, created_at) VALUES (?, ?, ?, ?)').run(
        userId, visitorId, content, new Date().toISOString()
      );

      res.statusCode = 302;
      res.setHeader('Location', `/hompy/${userId}?tab=guestbook`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /diary POST (-write)
  if (pathname === '/diary' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const diaryDate = params.get('date')?.trim() || new Date().toISOString().split('T')[0];
      const title = params.get('title')?.trim();
      const content = params.get('content')?.trim();

      if (!title || title.length < 1 || title.length > 50) {
        res.statusCode = 400;
        res.end('제목은 1~50자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!content || content.length < 1 || content.length > 5000) {
        res.statusCode = 400;
        res.end('본문은 1~5,000자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      db.prepare('INSERT INTO diary (user_id, diary_date, title, content, created_at) VALUES (?, ?, ?, ?, ?)').run(
        visitorId, diaryDate, title, content, new Date().toISOString()
      );

      res.statusCode = 302;
      res.setHeader('Location', `/hompy/${visitorId}?tab=diary`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /diary/<id> DELETE
  if (pathname.startsWith('/diary/') && pathname.endsWith('/delete') && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    const parts = pathname.split('/');
    const diaryId = parseInt(parts[2]);

    const diary = db.prepare('SELECT * FROM diary WHERE id = ?').get(diaryId);
    if (!diary) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    if (diary.user_id !== visitorId) {
      res.statusCode = 403;
      res.end('삭제 권한이 없습니다');
      logRequest(req.method, pathname, 403, Date.now() - startTime);
      return;
    }

    db.prepare('DELETE FROM diary WHERE id = ?').run(diaryId);

    res.statusCode = 302;
    res.setHeader('Location', `/hompy/${diary.user_id}?tab=diary`);
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }

  // /photo POST (upload)
  if (pathname === '/photo' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      // Expect multipart/form-data or JSON with base64
      const contentType = req.headers['content-type'] || '';
      
      if (contentType.includes('multipart/form-data')) {
        // Parse multipart manually
        const boundary = contentType.split('boundary=')[1];
        if (!boundary) {
          res.statusCode = 400;
          res.end('Invalid multipart');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        const parts = body.split(`--${boundary}`);
        let title = '';
        let fileData = null;

        for (const part of parts) {
          if (part.includes('filename="')) {
            // File part
            const filenameMatch = part.match(/filename="([^"]+)"/);
            if (filenameMatch) {
              const lines = part.split('\r\n');
              let foundStart = false;
              for (const line of lines) {
                if (foundStart) {
                  fileData = Buffer.from(line, 'base64');
                  break;
                }
                if (line === '') {
                  foundStart = true;
                }
              }
            }
          } else if (part.includes('name="title"')) {
            // Title part
            const lines = part.split('\r\n');
            for (const line of lines) {
              if (line.trim() !== '' && !line.includes('name="')) {
                title = line.trim();
                break;
              }
            }
          }
        }

        if (!title || title.length < 1 || title.length > 30) {
          res.statusCode = 400;
          res.end('제목은 1~30자 입력해주세요');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }
        if (!fileData || fileData.length === 0) {
          res.statusCode = 400;
          res.end('파일을 선택해주세요');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        // Validate file size (200KB max)
        if (fileData.length > 204800) {
          res.statusCode = 400;
          res.end('파일 크기는 200KB 이하입니다');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        // Validate file type by magic bytes
        const isPng = fileData[0] === 0x89 && fileData[1] === 0x50 && fileData[2] === 0x4E && fileData[3] === 0x47;
        const isJpeg = fileData[0] === 0xFF && fileData[1] === 0xD8 && fileData[2] === 0xFF;
        
        if (!isPng && !isJpeg) {
          res.statusCode = 400;
          res.end('PNG 또는 JPEG 파일만 업로드할 수 있습니다');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        // Generate new filename
        const ext = isPng ? '.png' : '.jpeg';
        const filename = crypto.randomBytes(16).toString('hex') + ext;
        const filePath = path.join(DATA_DIR, 'photos', filename);

        // Ensure photos directory exists
        const photosDir = path.join(DATA_DIR, 'photos');
        if (!fs.existsSync(photosDir)) {
          fs.mkdirSync(photosDir, { recursive: true });
        }

        fs.writeFileSync(filePath, fileData);

        db.prepare('INSERT INTO photos (user_id, filename, title, created_at) VALUES (?, ?, ?, ?)').run(
          visitorId, filename, title, new Date().toISOString()
        );

        res.statusCode = 302;
        res.setHeader('Location', `/hompy/${visitorId}?tab=photo`);
        res.end();
        logRequest(req.method, pathname, 302, Date.now() - startTime);
      } else if (contentType.includes('application/json')) {
        // JSON with base64
        const data = JSON.parse(body);
        const title = data.title?.trim();
        const base64 = data.image;

        if (!title || title.length < 1 || title.length > 30) {
          res.statusCode = 400;
          res.end('제목은 1~30자 입력해주세요');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }
        if (!base64) {
          res.statusCode = 400;
          res.end('이미지를 선택해주세요');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        const fileData = Buffer.from(base64, 'base64');
        
        if (fileData.length > 204800) {
          res.statusCode = 400;
          res.end('파일 크기는 200KB 이하입니다');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        const isPng = fileData[0] === 0x89 && fileData[1] === 0x50 && fileData[2] === 0x4E && fileData[3] === 0x47;
        const isJpeg = fileData[0] === 0xFF && fileData[1] === 0xD8 && fileData[2] === 0xFF;
        
        if (!isPng && !isJpeg) {
          res.statusCode = 400;
          res.end('PNG 또는 JPEG 파일만 업로드할 수 있습니다');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }

        const ext = isPng ? '.png' : '.jpeg';
        const filename = crypto.randomBytes(16).toString('hex') + ext;
        const filePath = path.join(DATA_DIR, 'photos', filename);

        const photosDir = path.join(DATA_DIR, 'photos');
        if (!fs.existsSync(photosDir)) {
          fs.mkdirSync(photosDir, { recursive: true });
        }

        fs.writeFileSync(filePath, fileData);

        db.prepare('INSERT INTO photos (user_id, filename, title, created_at) VALUES (?, ?, ?, ?)').run(
          visitorId, filename, title, new Date().toISOString()
        );

        res.statusCode = 302;
        res.setHeader('Location', `/hompy/${visitorId}?tab=photo`);
        res.end();
        logRequest(req.method, pathname, 302, Date.now() - startTime);
      } else {
        res.statusCode = 400;
        res.end('Unsupported content type');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
      }
    });
    return;
  }

  // /photo/<id> DELETE
  if (pathname.startsWith('/photo/') && pathname.endsWith('/delete') && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    const parts = pathname.split('/');
    const photoId = parseInt(parts[2]);

    const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
    if (!photo) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    if (photo.user_id !== visitorId) {
      res.statusCode = 403;
      res.end('삭제 권한이 없습니다');
      logRequest(req.method, pathname, 403, Date.now() - startTime);
      return;
    }

    // Delete file
    const filePath = path.join(DATA_DIR, 'photos', photo.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Delete comments (cascade in DB, but also ensure file is deleted)
    db.prepare('DELETE FROM photo_comments WHERE photo_id = ?').run(photoId);
    db.prepare('DELETE FROM photos WHERE id = ?').run(photoId);

    res.statusCode = 302;
    res.setHeader('Location', `/hompy/${photo.user_id}?tab=photo`);
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }

  // /photo/<id> GET (serve photo)
  if (pathname.startsWith('/photo/') && req.method === 'GET') {
    const parts = pathname.split('/');
    const photoId = parseInt(parts[2]);

    const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
    if (!photo) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    const filePath = path.join(DATA_DIR, 'photos', photo.filename);
    if (!fs.existsSync(filePath)) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    const ext = path.extname(photo.filename);
    const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.end(fs.readFileSync(filePath));
    logRequest(req.method, pathname, 200, Date.now() - startTime);
    return;
  }

  // /photo-comment POST (create comment)
  if (pathname === '/photo-comment' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const photoId = parseInt(params.get('photo_id'));
      const content = params.get('content')?.trim();

      if (!content || content.length < 1 || content.length > 100) {
        res.statusCode = 400;
        res.end('댓글은 1~100자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
      if (!photo) {
        res.statusCode = 404;
        res.end('사진을 찾을 수 없습니다');
        logRequest(req.method, pathname, 404, Date.now() - startTime);
        return;
      }

      db.prepare('INSERT INTO photo_comments (photo_id, user_id, content, created_at) VALUES (?, ?, ?, ?)').run(
        photoId, visitorId, content, new Date().toISOString()
      );

      res.statusCode = 302;
      res.setHeader('Location', `/hompy/${photo.user_id}?tab=photo&view=${photoId}`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /photo-comment/<id> DELETE
  if (pathname.startsWith('/photo-comment/') && pathname.endsWith('/delete') && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    const parts = pathname.split('/');
    const commentId = parseInt(parts[2]);

    const comment = db.prepare('SELECT * FROM photo_comments WHERE id = ?').get(commentId);
    if (!comment) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    const photo = db.prepare('SELECT user_id FROM photos WHERE id = ?').get(comment.photo_id);
    if (!photo) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    // Can delete if comment author or photo owner
    if (comment.user_id !== visitorId && photo.user_id !== visitorId) {
      res.statusCode = 403;
      res.end('삭제 권한이 없습니다');
      logRequest(req.method, pathname, 403, Date.now() - startTime);
      return;
    }

    db.prepare('DELETE FROM photo_comments WHERE id = ?').run(commentId);

    res.statusCode = 302;
    res.setHeader('Location', `/hompy/${photo.user_id}?tab=photo&view=${comment.photo_id}`);
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }

  // /board POST (write)
  if (pathname === '/board' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const title = params.get('title')?.trim();
      const content = params.get('content')?.trim();

      if (!title || title.length < 1 || title.length > 50) {
        res.statusCode = 400;
        res.end('제목은 1~50자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!content || content.length < 1 || content.length > 3000) {
        res.statusCode = 400;
        res.end('본문은 1~3,000자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      db.prepare('INSERT INTO board (user_id, title, content, created_at) VALUES (?, ?, ?, ?)').run(
        visitorId, title, content, new Date().toISOString()
      );

      res.statusCode = 302;
      res.setHeader('Location', `/hompy/${visitorId}?tab=board`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /board/<id> DELETE
  if (pathname.startsWith('/board/') && pathname.endsWith('/delete') && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    const parts = pathname.split('/');
    const boardId = parseInt(parts[2]);

    const post = db.prepare('SELECT * FROM board WHERE id = ?').get(boardId);
    if (!post) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    if (post.user_id !== visitorId) {
      res.statusCode = 403;
      res.end('삭제 권한이 없습니다');
      logRequest(req.method, pathname, 403, Date.now() - startTime);
      return;
    }

    db.prepare('DELETE FROM board WHERE id = ?').run(boardId);

    res.statusCode = 302;
    res.setHeader('Location', `/hompy/${post.user_id}?tab=board`);
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }

  // /guestbook/<id> DELETE
  if (pathname.startsWith('/guestbook/') && pathname.endsWith('/delete') && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    const parts = pathname.split('/');
    const guestbookId = parseInt(parts[2]);

    const gb = db.prepare('SELECT * FROM guestbooks WHERE id = ?').get(guestbookId);
    if (!gb) {
      res.statusCode = 404;
      res.end('Not Found');
      logRequest(req.method, pathname, 404, Date.now() - startTime);
      return;
    }

    // Check permission
    if (gb.visitor_id !== visitorId && gb.user_id !== visitorId) {
      res.statusCode = 403;
      res.end('삭제 권한이 없습니다');
      logRequest(req.method, pathname, 403, Date.now() - startTime);
      return;
    }

    db.prepare('DELETE FROM guestbooks WHERE id = ?').run(guestbookId);

    res.statusCode = 302;
    res.setHeader('Location', `/hompy/${gb.user_id}?tab=guestbook`);
    res.end();
    logRequest(req.method, pathname, 302, Date.now() - startTime);
    return;
  }

  // === v3 Features ===

  // /ilchon GET - 일촌 관리 페이지
  if (pathname === '/ilchon' && req.method === 'GET') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }
    res.end(routes.renderIlchonPage(visitorId, db, cookies));
    logRequest(req.method, pathname, 200, Date.now() - startTime);
    return;
  }

  // /ilchon/apply POST - 일촌 신청
  if (pathname === '/ilchon/apply' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const friendId = params.get('friend_id')?.trim();
      const myName = params.get('my_name')?.trim();
      const friendName = params.get('friend_name')?.trim();
      const message = params.get('message')?.trim() || '';

      // Validation
      if (!friendId || friendId === visitorId) {
        res.statusCode = 400;
        res.end('자기 자신에게는 신청할 수 없습니다');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!myName || myName.length < 1 || myName.length > 10) {
        res.statusCode = 400;
        res.end('내 일촌명은 1~10자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (!friendName || friendName.length < 1 || friendName.length > 10) {
        res.statusCode = 400;
        res.end('상대 일촌명은 1~10자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }
      if (message.length > 100) {
        res.statusCode = 400;
        res.end('메시지는 100자 이내로 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      // Check if already ilchon or pending
      const existing = db.prepare(`
        SELECT * FROM ilchon
        WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)
      `).get(visitorId, friendId, friendId, visitorId);

      if (existing) {
        if (existing.status === 'confirmed') {
          res.statusCode = 400;
          res.end('이미 일촌 관계입니다');
          logRequest(req.method, pathname, 400, Date.now() - startTime);
          return;
        }
        res.statusCode = 400;
        res.end('이미 신청이 오간 상태입니다');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      // Check if friend exists
      const friend = db.prepare('SELECT id FROM users WHERE id = ?').get(friendId);
      if (!friend) {
        res.statusCode = 404;
        res.end('사용자를 찾을 수 없습니다');
        logRequest(req.method, pathname, 404, Date.now() - startTime);
        return;
      }

      // Create pending application
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO ilchon (user_id, friend_id, my_name, friend_name, status, created_at)
        VALUES (?, ?, ?, ?, 'pending', ?)
      `).run(visitorId, friendId, myName, friendName, now);

      res.statusCode = 302;
      res.setHeader('Location', `/ilchon`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /ilchon/accept POST - 일촌 수락
  if (pathname === '/ilchon/accept' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const ilchonId = parseInt(params.get('ilchon_id'));

      const ilchon = db.prepare(`
        SELECT * FROM ilchon WHERE id = ?
      `).get(ilchonId);

      if (!ilchon || ilchon.friend_id !== visitorId || ilchon.status !== 'pending') {
        res.statusCode = 403;
        res.end('권한이 없습니다');
        logRequest(req.method, pathname, 403, Date.now() - startTime);
        return;
      }

      // Confirm both sides
      db.prepare(`UPDATE ilchon SET status = 'confirmed' WHERE id = ?`).run(ilchonId);
      const otherSide = db.prepare(`
        SELECT * FROM ilchon WHERE user_id = ? AND friend_id = ?
      `).get(ilchon.friend_id, ilchon.user_id);
      if (otherSide) {
        db.prepare(`UPDATE ilchon SET status = 'confirmed' WHERE id = ?`).run(otherSide.id);
      }

      res.statusCode = 302;
      res.setHeader('Location', `/ilchon`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /ilchon/reject POST - 일촌 거절
  if (pathname === '/ilchon/reject' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const ilchonId = parseInt(params.get('ilchon_id'));

      const ilchon = db.prepare(`
        SELECT * FROM ilchon WHERE id = ?
      `).get(ilchonId);

      if (!ilchon || ilchon.friend_id !== visitorId || ilchon.status !== 'pending') {
        res.statusCode = 403;
        res.end('권한이 없습니다');
        logRequest(req.method, pathname, 403, Date.now() - startTime);
        return;
      }

      db.prepare(`DELETE FROM ilchon WHERE id = ?`).run(ilchonId);

      res.statusCode = 302;
      res.setHeader('Location', `/ilchon`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /profile/edit POST - 프로필 수정
  if (pathname === '/profile/edit' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const title = params.get('title')?.trim();
      const mood = params.get('mood');
      const profileText = params.get('profile_text')?.trim() || '';

      // Validation
      if (!title || title.length < 1 || title.length > 20) {
        res.statusCode = 400;
        res.end('홈피 제목은 1~20자 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      const validMoods = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
      if (!validMoods.includes(mood)) {
        res.statusCode = 400;
        res.end('기분을 선택해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      if (profileText.length > 200) {
        res.statusCode = 400;
        res.end('프로필 글은 200자 이내로 입력해주세요');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      // Update user
      db.prepare(`
        UPDATE users SET title = ?, mood = ?, mood_text = ?, profile_text = ?
        WHERE id = ?
      `).run(title, mood, '', profileText, visitorId);

      res.statusCode = 302;
      res.setHeader('Location', `/hompy/${visitorId}?tab=profile`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // /diary/privacy POST - 다이어리 공개 범위 설정
  if (pathname === '/diary/privacy' && req.method === 'POST') {
    if (!visitorId) {
      res.statusCode = 401;
      res.end('로그인이 필요합니다');
      logRequest(req.method, pathname, 401, Date.now() - startTime);
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const diaryId = parseInt(params.get('diary_id'));
      const privacy = params.get('privacy');

      const diary = db.prepare('SELECT * FROM diary WHERE id = ? AND user_id = ?').get(diaryId, visitorId);
      if (!diary) {
        res.statusCode = 404;
        res.end('글을 찾을 수 없습니다');
        logRequest(req.method, pathname, 404, Date.now() - startTime);
        return;
      }

      if (!['public', 'ilchon', 'private'].includes(privacy)) {
        res.statusCode = 400;
        res.end('잘못된 공개 범위입니다');
        logRequest(req.method, pathname, 400, Date.now() - startTime);
        return;
      }

      // Upsert privacy level
      const existing = db.prepare('SELECT * FROM diary_privacy WHERE diary_id = ?').get(diaryId);
      if (existing) {
        db.prepare('UPDATE diary_privacy SET privacy_level = ? WHERE diary_id = ?').run(privacy, diaryId);
      } else {
        db.prepare('INSERT INTO diary_privacy (diary_id, privacy_level) VALUES (?, ?)').run(diaryId, privacy);
      }

      res.statusCode = 302;
      res.setHeader('Location', `/hompy/${visitorId}?tab=diary`);
      res.end();
      logRequest(req.method, pathname, 302, Date.now() - startTime);
    });
    return;
  }

  // Root path
  if (pathname === '/' && req.method === 'GET') {
    res.end(routes.renderMainPage(visitorId, db, cookies));
    logRequest(req.method, pathname, 200, Date.now() - startTime);
    return;
  }

  res.statusCode = 404;
  res.end('Not Found');
  logRequest(req.method, pathname, 404, Date.now() - startTime);
}

const server = http.createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
