const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const db = require('./db');
const auth = require('./auth');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || './data';

// Rate limiting and login lockout
const loginAttempts = new Map(); // userId -> { count, firstAttempt }
const ipAttempts = new Map(); // ip -> { count, firstAttempt }
const LOGIN_LOCKOUT_THRESHOLD = 5;
const LOGIN_LOCKOUT_DURATION = 5 * 60 * 1000; // 5 minutes
const IP_RATE_LIMIT_THRESHOLD = 20;
const IP_RATE_LIMIT_DURATION = 60 * 1000; // 1 minute

function checkLoginLockout(userId) {
  const attempt = loginAttempts.get(userId);
  if (attempt) {
    const now = Date.now();
    if (now - attempt.firstAttempt < LOGIN_LOCKOUT_DURATION) {
      if (attempt.count >= LOGIN_LOCKOUT_THRESHOLD) {
        return { locked: true, remaining: LOGIN_LOCKOUT_DURATION - (now - attempt.firstAttempt) };
      }
    } else {
      loginAttempts.delete(userId);
    }
  }
  return { locked: false };
}

function recordLoginAttempt(userId, ip) {
  const now = Date.now();
  
  // Record IP attempt
  let ipAttempt = ipAttempts.get(ip);
  if (!ipAttempt || (now - ipAttempt.firstAttempt > IP_RATE_LIMIT_DURATION)) {
    ipAttempt = { count: 1, firstAttempt: now };
    ipAttempts.set(ip, ipAttempt);
  } else {
    ipAttempt.count++;
    if (now - ipAttempt.firstAttempt > IP_RATE_LIMIT_DURATION) {
      ipAttempt.count = 1;
      ipAttempt.firstAttempt = now;
    }
    if (ipAttempt.count > IP_RATE_LIMIT_THRESHOLD) {
      return { ipLocked: true };
    }
  }
  
  // Record user attempt
  let attempt = loginAttempts.get(userId);
  if (!attempt || (now - attempt.firstAttempt > LOGIN_LOCKOUT_DURATION)) {
    attempt = { count: 1, firstAttempt: now };
    loginAttempts.set(userId, attempt);
  } else {
    attempt.count++;
    if (now - attempt.firstAttempt > LOGIN_LOCKOUT_DURATION) {
      attempt.count = 1;
      attempt.firstAttempt = now;
    }
  }
  
  return { locked: false };
}

function clearLoginAttempts(userId) {
  loginAttempts.delete(userId);
}

// Ensure db is initialized
db.initDb();

function logRequest(method, url, statusCode, durationMs) {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kst = new Date(now.getTime() + kstOffset - (now.getTime() % (24 * 60 * 60 * 1000)));
  // Simpler KST format
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const kstTime = new Date(utc + (3600000 * 9));
  const timeStr = kstTime.toISOString().replace('T', ' ').slice(0, 19);
  console.log(`[${timeStr}] ${method} ${url} ${statusCode} ${durationMs}ms`);
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function checkCsrf(req, res, method) {
  const dangerousMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (dangerousMethods.includes(method)) {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin) {
      const originUrl = new URL(origin);
      const hostUrl = new URL(`http://${host}`);
      if (originUrl.hostname !== hostUrl.hostname || originUrl.port !== hostUrl.port) {
        sendJson(res, 403, { error: '잘못된 접근입니다' });
        return false;
      }
    }
  }
  return true;
}

function getHtmlFile(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (e) {
    return null;
  }
}

function getCssFile(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (e) {
    return null;
  }
}

function handleMainPage(req, res, userId) {
  let html = getHtmlFile(path.join(__dirname, 'views', 'main.html'));
  if (!html) {
    html = getHtmlFile(path.join(__dirname, 'public', 'main.html'));
  }
  
  if (html) {
    // Replace user info if logged in
    let displayName = '방문자';
    if (userId) {
      const user = db.getUserById(userId);
      if (user) {
        displayName = user.nickname;
      }
    }
    
    html = html.replace(/{{display_name}}/g, displayName);
    html = html.replace(/{{login_status}}/g, userId ? 'logged_in' : 'logged_out');
    
    sendHtml(res, 200, html);
  } else {
    sendHtml(res, 500, '<html><body>서버 오류</body></html>');
  }
}

function handleSignupPage(req, res) {
  const html = getHtmlFile(path.join(__dirname, 'views', 'signup.html'));
  if (html) {
    sendHtml(res, 200, html);
  } else {
    sendHtml(res, 500, '<html><body>서버 오류</body></html>');
  }
}

function handleHompyPage(req, res, hompyId, tab) {
  if (!tab || !['home', 'profile', 'diary', 'photo', 'guestbook', 'board'].includes(tab)) {
    tab = 'home';
  }
  
  const user = db.getUserById(hompyId);
  if (!user) {
    redirect(res, '/');
    return;
  }
  
  // Check if visitor is logged in
  const visitorId = auth.getUserId(req);
  
  // Update visits if visitor is logged in and not the owner
  if (visitorId && visitorId !== hompyId) {
    db.updateVisits(hompyId, visitorId);
  }
  
  const visitCounts = db.getVisitCounts(hompyId);
  
  let html = getHtmlFile(path.join(__dirname, 'views', 'hompy.html'));
  if (!html) {
    html = getHtmlFile(path.join(__dirname, 'public', 'hompy.html'));
  }
  
  if (html) {
    const visitorUser = visitorId ? db.getUserById(visitorId) : null;
    const visitorNickname = visitorUser ? visitorUser.nickname : '';
    
    html = html.replace(/{{hompy_id}}/g, hompyId);
    html = html.replace(/{{hompy_nickname}}/g, db.escapeHtml(user.nickname));
    html = html.replace(/{{hompy_title}}/g, db.escapeHtml(user.title));
    html = html.replace(/{{hompy_mood}}/g, db.escapeHtml(user.mood));
    html = html.replace(/{{hompy_mood_text}}/g, db.escapeHtml(user.mood_text));
    html = html.replace(/{{hompy_profile_text}}/g, db.escapeHtml(user.profile_text));
    html = html.replace(/{{hompy_today}}/g, visitCounts.today.toString());
    html = html.replace(/{{hompy_total}}/g, visitCounts.total.toLocaleString());
    html = html.replace(/{{current_tab}}/g, tab);
    html = html.replace(/{{visitor_id}}/g, visitorId || '');
    html = html.replace(/{{visitor_nickname}}/g, db.escapeHtml(visitorNickname));
    html = html.replace(/{{is_owner}}/g, (visitorId === hompyId).toString());
    
    sendHtml(res, 200, html);
  } else {
    sendHtml(res, 500, '<html><body>서버 오류</body></html>');
  }
}

function handleGuestbookApi(req, res, hompyId, method) {
  const visitorId = auth.getUserId(req);
  if (!visitorId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }
  
  if (method === 'GET') {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const { entries, total, page: currentPage, limit } = db.getGuestbookEntries(hompyId, page);
    
    const formattedEntries = entries.map(e => ({
      id: e.id,
      author_nickname: db.escapeHtml(e.author_nickname),
      content: db.escapeHtml(e.content),
      created_at: db.formatKstDateTime(e.created_at),
      is_author: e.author_id === visitorId,
      is_owner: hompyId === visitorId
    }));
    
    const totalPages = Math.ceil(total / limit);
    
    sendJson(res, 200, {
      entries: formattedEntries,
      total,
      page: currentPage,
      totalPages
    });
  } else if (method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const content = (data.content || '').trim();
        
        if (!content || content.length === 0) {
          sendJson(res, 400, { error: '방명록 내용을 입력하세요' });
          return;
        }
        if (content.length > 500) {
          sendJson(res, 400, { error: '방명록은 500자를 넘을 수 없습니다' });
          return;
        }
        
        db.addGuestbookEntry(hompyId, visitorId, content);
        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '잘못된 요청입니다' });
      }
    });
  } else if (method === 'DELETE') {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const entryId = data.entry_id;
        
        if (!entryId) {
          sendJson(res, 400, { error: '잘못된 요청입니다' });
          return;
        }
        
        db.deleteGuestbookEntry(entryId, hompyId, visitorId);
        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '삭제 중 오류가 발생했습니다' });
      }
    });
  }
}

function handleLoginApi(req, res) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  
  // Check IP rate limit
  const ipAttempt = ipAttempts.get(ip);
  if (ipAttempt && (Date.now() - ipAttempt.firstAttempt < IP_RATE_LIMIT_DURATION) && ipAttempt.count >= IP_RATE_LIMIT_THRESHOLD) {
    sendJson(res, 429, { error: '로그인 시도 횟수가 초과되었습니다. 1분 후 다시 시도하세요' });
    return;
  }
  
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      const data = JSON.parse(body);
      const { id, password } = data || {};
      
      if (!id || !password) {
        sendJson(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
        return;
      }
      
      // Check login lockout
      const lockoutCheck = checkLoginLockout(id);
      if (lockoutCheck.locked) {
        sendJson(res, 429, { error: '로그인 시도 횟수가 초과되었습니다. 5분 후 다시 시도하세요' });
        return;
      }
      
      // Always do timing-safe comparison to prevent timing attacks
      const user = db.getUserById(id);
      if (!user) {
        // Do dummy hash to prevent timing attack
        const dummySalt = auth.generateSalt();
        auth.hashPassword('dummy_password', dummySalt);
        
        recordLoginAttempt(id, ip);
        sendJson(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
        return;
      }
      
      const isValid = auth.verifyPassword(password, user.password_salt, user.password_hash);
      if (isValid) {
        clearLoginAttempts(id);
        // Clear old session and create new one
        auth.clearSession(res);
        auth.createSession(id, res);
        sendJson(res, 200, { success: true });
      } else {
        recordLoginAttempt(id, ip);
        sendJson(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
      }
    } catch (e) {
      sendJson(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다' });
    }
  });
}

function handleSignupApi(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      const data = JSON.parse(body);
      const { id, password, confirm_password, nickname } = data || {};
      
      if (!id || !password || !confirm_password || !nickname) {
        sendJson(res, 400, { error: '모든 항목을 입력하세요' });
        return;
      }
      
      if (!/^[a-z0-9_]{4,16}$/.test(id)) {
        sendJson(res, 400, { error: '아이디는 소문자, 숫자, 밑줄 4~16자입니다' });
        return;
      }
      
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
        sendJson(res, 400, { error: '비밀번호는 8자 이상, 영문과 숫자를 각각 1자 이상 포함해야 합니다' });
        return;
      }
      
      if (password !== confirm_password) {
        sendJson(res, 400, { error: '비밀번호가 일치하지 않습니다' });
        return;
      }
      
      if (nickname.length < 2 || nickname.length > 10) {
        sendJson(res, 400, { error: '닉네임은 2~10자입니다' });
        return;
      }
      
      const existingUser = db.getUserById(id);
      if (existingUser) {
        sendJson(res, 400, { error: '이미 사용 중인 아이디입니다' });
        return;
      }
      
      const salt = auth.generateSalt();
      const hash = auth.hashPassword(password, salt);
      const title = `${db.escapeHtml(nickname)}님의 미니홈피`;
      db.createUser(id, nickname, hash, salt, title, '평온', '', '안녕하세요!');
      
      auth.clearSession(res);
      auth.createSession(id, res);
      sendJson(res, 200, { success: true });
    } catch (e) {
      sendJson(res, 400, { error: '잘못된 요청입니다' });
    }
  });
}

function handleLogoutApi(req, res) {
  auth.clearSession(res);
  sendJson(res, 200, { success: true });
}

function handleDiaryApi(req, res, hompyId, method) {
  const visitorId = auth.getUserId(req);
  if (!visitorId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }

  const isOwner = hompyId === visitorId;
  const user = db.getUserById(visitorId);
  const isFriend = user && db.isIlchon(visitorId, hompyId);

  if (method === 'GET') {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    
    let entries, total;
    if (isOwner) {
      const result = db.getDiaries(hompyId, page);
      entries = result.entries;
      total = result.total;
    } else {
      const result = db.getDiariesWithScope(hompyId, page, 10, visitorId, isOwner, isFriend);
      entries = result.entries;
      total = result.total;
    }

    const formattedEntries = entries.map(e => ({
      id: e.id,
      title: db.escapeHtml(e.title),
      scope: e.scope || 'all',
      created_at: db.formatKstDateTime(e.created_at),
      is_author: e.author_id === visitorId,
      is_owner: hompyId === visitorId
    }));

    const totalPages = Math.ceil(total / 10);

    sendJson(res, 200, {
      entries: formattedEntries,
      total,
      page: parseInt(url.searchParams.get('page') || '1', 10),
      totalPages
    });
  } else if (method === 'POST') {
    if (!checkCsrf(req, res, method)) return;
    
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const title = (data.title || '').trim();
        const content = (data.content || '').trim();
        const scope = data.scope === 'friend' ? 'friend' : (data.scope === 'private' ? 'private' : 'all');

        if (!title || title.length === 0) {
          sendJson(res, 400, { error: '제목을 입력하세요' });
          return;
        }
        if (title.length > 50) {
          sendJson(res, 400, { error: '제목은 50자를 넘을 수 없습니다' });
          return;
        }
        if (!content || content.length === 0) {
          sendJson(res, 400, { error: '내용을 입력하세요' });
          return;
        }
        if (content.length > 5000) {
          sendJson(res, 400, { error: '내용은 5000자를 넘을 수 없습니다' });
          return;
        }

        db.addDiary(hompyId, visitorId, title, content, scope);
        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '잘못된 요청입니다' });
      }
    });
  } else if (method === 'DELETE') {
    if (!checkCsrf(req, res, method)) return;
    
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const diaryId = data.diary_id;

        if (!diaryId) {
          sendJson(res, 400, { error: '잘못된 요청입니다' });
          return;
        }

        db.deleteDiary(diaryId, hompyId, visitorId);
        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '삭제 중 오류가 발생했습니다' });
      }
    });
  }
}

function handlePhotoUploadApi(req, res, hompyId) {
  const visitorId = auth.getUserId(req);
  if (!visitorId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }

  let body = Buffer.alloc(0);
  req.on('data', chunk => {
    body = Buffer.concat([body, chunk]);
    if (body.length > 204800) {
      req.destroy();
      sendJson(res, 400, { error: '파일 크기는 200KB를 넘을 수 없습니다' });
    }
  });
  req.on('end', () => {
    if (body.length > 204800) {
      sendJson(res, 400, { error: '파일 크기는 200KB를 넘을 수 없습니다' });
      return;
    }

    // Verify file header
    let isValidFormat = false;
    let isPng = false;
    let isJpeg = false;

    if (body.length >= 8) {
      const pngHeader = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
      const jpegHeader = Buffer.from([0xFF, 0xD8, 0xFF]);

      let isPngMatch = true;
      for (let i = 0; i < 8; i++) {
        if (body[i] !== pngHeader[i]) {
          isPngMatch = false;
          break;
        }
      }
      if (isPngMatch) isPng = true;

      let isJpegMatch = true;
      for (let i = 0; i < 3; i++) {
        if (body[i] !== jpegHeader[i]) {
          isJpegMatch = false;
          break;
        }
      }
      if (isJpegMatch) isJpeg = true;
    }

    if (!isPng && !isJpeg) {
      sendJson(res, 400, { error: 'PNG 또는 JPEG 파일만 업로드할 수 있습니다' });
      return;
    }

    // Generate filename
    const ext = isPng ? 'png' : 'jpg';
    const filename = `photo_${Date.now()}_${Math.random().toString(36).substring(2, 10)}.${ext}`;
    const photoPath = path.join(DATA_DIR, 'photos', filename);

    // Ensure photos dir exists
    const photosDir = path.join(DATA_DIR, 'photos');
    if (!fs.existsSync(photosDir)) {
      fs.mkdirSync(photosDir, { recursive: true });
    }

    fs.writeFileSync(photoPath, body);

    const originalName = 'uploaded_image';
    db.addPhoto(hompyId, visitorId, filename, originalName);
    sendJson(res, 200, { success: true, filename });
  });
}

function handlePhotosApi(req, res, hompyId, method, photoId) {
  const visitorId = auth.getUserId(req);
  if (!visitorId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }

  if (method === 'GET' && !photoId) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const { entries, total, page: currentPage, limit } = db.getPhotos(hompyId, page);

    const formattedEntries = entries.map(e => ({
      id: e.id,
      filename: e.filename,
      original_name: db.escapeHtml(e.original_name),
      created_at: db.formatKstDateTime(e.created_at),
      is_author: e.author_id === visitorId,
      is_owner: hompyId === visitorId
    }));

    const totalPages = Math.ceil(total / limit);

    sendJson(res, 200, {
      entries: formattedEntries,
      total,
      page: currentPage,
      totalPages
    });
  } else if (method === 'GET' && photoId) {
    const photo = db.getPhotoById(photoId, hompyId, visitorId);
    if (!photo) {
      sendJson(res, 404, { error: '사진을 찾을 수 없습니다' });
      return;
    }
    sendJson(res, 200, {
      id: photo.id,
      filename: photo.filename,
      original_name: db.escapeHtml(photo.original_name),
      created_at: db.formatKstDateTime(photo.created_at)
    });
  } else if (method === 'DELETE') {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const photoIdToDelete = data.photo_id;

        if (!photoIdToDelete) {
          sendJson(res, 400, { error: '잘못된 요청입니다' });
          return;
        }

        const photo = db.getPhotoById(photoIdToDelete, hompyId, visitorId);
        if (!photo) {
          sendJson(res, 404, { error: '사진을 찾을 수 없습니다' });
          return;
        }

        db.deletePhoto(photoIdToDelete, hompyId, visitorId);

        const photoPath = path.join(DATA_DIR, 'photos', photo.filename);
        if (fs.existsSync(photoPath)) {
          fs.unlinkSync(photoPath);
        }

        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '삭제 중 오류가 발생했습니다' });
      }
    });
  }
}

function handleBoardApi(req, res, hompyId, method, boardId) {
  const visitorId = auth.getUserId(req);
  if (!visitorId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }

  if (method === 'GET' && !boardId) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const { entries, total, page: currentPage, limit } = db.getBoardPosts(hompyId, page);

    const formattedEntries = entries.map(e => ({
      id: e.id,
      title: db.escapeHtml(e.title),
      created_at: db.formatKstDateTime(e.created_at),
      is_author: e.author_id === visitorId,
      is_owner: hompyId === visitorId
    }));

    const totalPages = Math.ceil(total / limit);

    sendJson(res, 200, {
      entries: formattedEntries,
      total,
      page: currentPage,
      totalPages
    });
  } else if (method === 'GET' && boardId) {
    const post = db.getBoardPostById(boardId, hompyId, visitorId);
    if (!post) {
      sendJson(res, 404, { error: '게시물을 찾을 수 없습니다' });
      return;
    }
    sendJson(res, 200, {
      id: post.id,
      title: db.escapeHtml(post.title),
      content: db.escapeHtml(post.content),
      author_nickname: db.escapeHtml(post.author_nickname),
      created_at: db.formatKstDateTime(post.created_at),
      is_author: post.author_id === visitorId,
      is_owner: hompyId === visitorId
    });
  } else if (method === 'POST') {
    if (!checkCsrf(req, res, method)) return;
    
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const title = (data.title || '').trim();
        const content = (data.content || '').trim();

        if (!title || title.length === 0) {
          sendJson(res, 400, { error: '제목을 입력하세요' });
          return;
        }
        if (title.length > 50) {
          sendJson(res, 400, { error: '제목은 50자를 넘을 수 없습니다' });
          return;
        }
        if (!content || content.length === 0) {
          sendJson(res, 400, { error: '내용을 입력하세요' });
          return;
        }
        if (content.length > 3000) {
          sendJson(res, 400, { error: '내용은 3000자를 넘을 수 없습니다' });
          return;
        }

        db.addBoardPost(hompyId, visitorId, title, content);
        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '잘못된 요청입니다' });
      }
    });
  } else if (method === 'DELETE') {
    if (!checkCsrf(req, res, method)) return;
    
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const boardIdToDelete = data.board_id || boardId;

        if (!boardIdToDelete) {
          sendJson(res, 400, { error: '잘못된 요청입니다' });
          return;
        }

        db.deleteBoardPost(boardIdToDelete, hompyId, visitorId);
        sendJson(res, 200, { success: true });
      } catch (e) {
        sendJson(res, 400, { error: '삭제 중 오류가 발생했습니다' });
      }
    });
  }
}

function handleIlchonApplyApi(req, res, receiverId) {
  const senderId = auth.getUserId(req);
  if (!senderId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }
  
  if (senderId === receiverId) {
    sendJson(res, 400, { error: '자기 자신에게는 일촌 신청을 할 수 없습니다' });
    return;
  }
  
  if (db.isIlchon(senderId, receiverId)) {
    sendJson(res, 400, { error: '이미 일촌 관계입니다' });
    return;
  }
  
  // Check if there's already a pending request
  const existingRequest = db.getIlchonRequestsBySender(senderId).find(r => r.receiver_id === receiverId);
  if (existingRequest) {
    sendJson(res, 400, { error: '이미 신청한 상대입니다' });
    return;
  }
  
  const existingReceiverRequest = db.getIlchonRequestsByReceiver(senderId).find(r => r.sender_id === receiverId);
  if (existingReceiverRequest) {
    sendJson(res, 400, { error: '이미 신청받은 상대입니다' });
    return;
  }
  
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      const data = JSON.parse(body);
      const message = (data.message || '').trim();
      const senderFriendName = (data.sender_friend_name || '').trim();
      const receiverFriendName = (data.receiver_friend_name || '').trim();
      
      if (message.length > 100) {
        sendJson(res, 400, { error: '메시지는 100자를 넘을 수 없습니다' });
        return;
      }
      if (senderFriendName.length < 1 || senderFriendName.length > 10) {
        sendJson(res, 400, { error: '내가 상대를 부를 이름은 1~10자입니다' });
        return;
      }
      if (receiverFriendName.length < 1 || receiverFriendName.length > 10) {
        sendJson(res, 400, { error: '상대가 나를 부를 이름은 1~10자입니다' });
        return;
      }
      
      const success = db.createIlchonRequest(senderId, receiverId, message, senderFriendName, receiverFriendName);
      if (success) {
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 400, { error: '신청 중 오류가 발생했습니다' });
      }
    } catch (e) {
      sendJson(res, 400, { error: '잘못된 요청입니다' });
    }
  });
}

function handleIlchonReceivedApi(req, res, userId) {
  const visitorId = auth.getUserId(req);
  if (!visitorId || visitorId !== userId) {
    sendJson(res, 403, { error: '권한이 없습니다' });
    return;
  }
  
  const requests = db.getIlchonRequestsByReceiver(userId);
  const formattedRequests = requests.map(r => ({
    id: r.id,
    sender_id: r.sender_id,
    sender_nickname: db.escapeHtml(r.sender_nickname),
    message: db.escapeHtml(r.message),
    sender_friend_name: db.escapeHtml(r.sender_friend_name),
    receiver_friend_name: db.escapeHtml(r.receiver_friend_name),
    created_at: db.formatKstDateTime(r.created_at)
  }));
  
  sendJson(res, 200, { requests: formattedRequests });
}

function handleIlchonSentApi(req, res, userId) {
  const visitorId = auth.getUserId(req);
  if (!visitorId || visitorId !== userId) {
    sendJson(res, 403, { error: '권한이 없습니다' });
    return;
  }
  
  const requests = db.getIlchonRequestsBySender(userId);
  const formattedRequests = requests.map(r => ({
    id: r.id,
    receiver_id: r.receiver_id,
    receiver_nickname: db.escapeHtml(r.receiver_nickname),
    message: db.escapeHtml(r.message),
    sender_friend_name: db.escapeHtml(r.sender_friend_name),
    receiver_friend_name: db.escapeHtml(r.receiver_friend_name),
    created_at: db.formatKstDateTime(r.created_at)
  }));
  
  sendJson(res, 200, { requests: formattedRequests });
}

function handleIlchonAcceptApi(req, res, requestId) {
  const userId = auth.getUserId(req);
  if (!userId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }
  
  if (!checkCsrf(req, res, 'POST')) return;
  
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      const success = db.acceptIlchonRequest(requestId, userId);
      if (success) {
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 400, { error: '수락 중 오류가 발생했거나 권한이 없습니다' });
      }
    } catch (e) {
      sendJson(res, 400, { error: '수락 중 오류가 발생했습니다' });
    }
  });
}

function handleIlchonRejectApi(req, res, requestId) {
  const userId = auth.getUserId(req);
  if (!userId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }
  
  if (!checkCsrf(req, res, 'POST')) return;
  
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      const success = db.rejectIlchonRequest(requestId, userId);
      if (success) {
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 400, { error: '거절 중 오류가 발생했거나 권한이 없습니다' });
      }
    } catch (e) {
      sendJson(res, 400, { error: '거절 중 오류가 발생했습니다' });
    }
  });
}

function handleIlchonListApi(req, res, userId) {
  const visitorId = auth.getUserId(req);
  if (!visitorId || visitorId !== userId) {
    sendJson(res, 403, { error: '권한이 없습니다' });
    return;
  }
  
  const ilchons = db.getIlchonsByUserId(userId);
  const formattedIlchons = ilchons.map(i => {
    const isUser1 = i.user1_id === userId;
    const friendId = isUser1 ? i.user2_id : i.user1_id;
    const friendName = isUser1 ? i.user2_friend_name : i.user1_friend_name;
    const friendNickname = isUser1 ? i.user2_nickname : i.user1_nickname;
    
    return {
      user_id: friendId,
      nickname: db.escapeHtml(friendNickname),
      friend_name: db.escapeHtml(friendName),
      created_at: db.formatKstDateTime(i.created_at)
    };
  });
  
  sendJson(res, 200, { ilchons: formattedIlchons });
}

function handleRecentPostsApi(req, res, hompyId) {
  const visitorId = auth.getUserId(req);
  const isOwner = visitorId === hompyId;
  let isFriend = false;
  if (visitorId && !isOwner) {
    const user = db.getUserById(visitorId);
    if (user) {
      isFriend = db.isIlchon(visitorId, hompyId);
    }
  }
  
  const recentDiaries = db.getRecentDiariesWithScope(hompyId, 3, visitorId, isOwner, isFriend);
  const recentPhotos = db.getRecentPhotos(hompyId, 3);
  const recentBoard = db.getRecentBoardPosts(hompyId, 3);

  sendJson(res, 200, {
    diaries: recentDiaries.map(d => ({ title: db.escapeHtml(d.title), created_at: db.formatKstDate(d.created_at), scope: d.scope })),
    photos: recentPhotos.map(p => ({ title: db.escapeHtml(p.title), created_at: db.formatKstDate(p.created_at) })),
    board: recentBoard.map(b => ({ title: db.escapeHtml(b.title), created_at: db.formatKstDate(b.created_at) }))
  });
}

function handleStaticFile(req, res, filePath) {
  const ext = path.extname(filePath);
  let contentType = 'text/plain';
  if (ext === '.css') contentType = 'text/css; charset=utf-8';
  else if (ext === '.js') contentType = 'application/javascript; charset=utf-8';
  else if (ext === '.html') contentType = 'text/html; charset=utf-8';
  
  const content = fs.readFileSync(path.join(__dirname, filePath), 'utf-8');
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(content);
}

function routeRequest(req, res) {
  const start = Date.now();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const method = req.method;
  
  let handled = false;
  
  if (pathname === '/healthz') {
    try {
      db.getDb().prepare('SELECT 1').get();
      sendHtml(res, 200, 'OK');
      handled = true;
    } catch (e) {
      sendHtml(res, 500, 'ERROR');
      handled = true;
    }
  } else if (pathname === '/' && method === 'GET') {
    const userId = auth.getUserId(req);
    handleMainPage(req, res, userId);
    handled = true;
  } else if (pathname === '/signup' && method === 'GET') {
    handleSignupPage(req, res);
    handled = true;
  } else if (pathname.startsWith('/hompy/')) {
    const match = pathname.match(/^\/hompy\/([^/?]+)(?:\?tab=([^&]+))?/);
    if (match) {
      const hompyId = match[1];
      const tab = match[2] || 'home';
      const userId = auth.getUserId(req);
      handleHompyPage(req, res, hompyId, tab);
      handled = true;
    }
  } else if (pathname === '/api/login' && method === 'POST') {
    handleLoginApi(req, res);
    handled = true;
  } else if (pathname === '/api/signup' && method === 'POST') {
    handleSignupApi(req, res);
    handled = true;
  } else if (pathname === '/api/logout' && method === 'POST') {
    handleLogoutApi(req, res);
    handled = true;
  } else if (pathname.startsWith('/api/guestbook/')) {
    const match = pathname.match(/^\/api\/guestbook\/([^/?]+)$/);
    if (match) {
      const hompyId = match[1];
      handleGuestbookApi(req, res, hompyId, method);
      handled = true;
    }
  } else if (pathname.startsWith('/api/diary/')) {
    const match = pathname.match(/^\/api\/diary\/([^/?]+)(?:\/(\d+))?$/);
    if (match) {
      const hompyId = match[1];
      const diaryId = match[2];
      if (diaryId) {
        // DELETE /api/diary/:hompyId/:diaryId
        handleDiaryApi(req, res, hompyId, 'DELETE');
      } else {
        handleDiaryApi(req, res, hompyId, method);
      }
      handled = true;
    }
  } else if (pathname.startsWith('/api/photos/')) {
    const match = pathname.match(/^\/api\/photos\/([^/?]+)(?:\/(\d+))?$/);
    if (match) {
      const hompyId = match[1];
      const photoId = match[2];
      if (method === 'POST') {
        handlePhotoUploadApi(req, res, hompyId);
      } else if (photoId) {
        if (method === 'GET') {
          handlePhotosApi(req, res, hompyId, 'GET', photoId);
        } else if (method === 'DELETE') {
          handlePhotosApi(req, res, hompyId, 'DELETE', photoId);
        }
      } else {
        handlePhotosApi(req, res, hompyId, method);
      }
      handled = true;
    }
  } else if (pathname.startsWith('/api/board/')) {
    const match = pathname.match(/^\/api\/board\/([^/?]+)(?:\/(\d+))?$/);
    if (match) {
      const hompyId = match[1];
      const boardId = match[2];
      if (boardId) {
        if (method === 'GET') {
          handleBoardApi(req, res, hompyId, 'GET', boardId);
        } else if (method === 'DELETE') {
          handleBoardApi(req, res, hompyId, 'DELETE', boardId);
        }
      } else {
        handleBoardApi(req, res, hompyId, method);
      }
      handled = true;
    }
  } else if (pathname.startsWith('/api/recent-posts/')) {
    const match = pathname.match(/^\/api\/recent-posts\/([^/?]+)$/);
    if (match) {
      handleRecentPostsApi(req, res, match[1]);
      handled = true;
    }
  } else if (pathname.startsWith('/api/ilchon/apply/')) {
    const match = pathname.match(/^\/api\/ilchon\/apply\/([^/?]+)$/);
    if (match) {
      const receiverId = match[1];
      if (method === 'POST') {
        handleIlchonApplyApi(req, res, receiverId);
        handled = true;
      }
    }
  } else if (pathname.startsWith('/api/ilchon/received/')) {
    const match = pathname.match(/^\/api\/ilchon\/received\/([^/?]+)$/);
    if (match) {
      const userId = match[1];
      if (method === 'GET') {
        handleIlchonReceivedApi(req, res, userId);
        handled = true;
      }
    }
  } else if (pathname.startsWith('/api/ilchon/sent/')) {
    const match = pathname.match(/^\/api\/ilchon\/sent\/([^/?]+)$/);
    if (match) {
      const userId = match[1];
      if (method === 'GET') {
        handleIlchonSentApi(req, res, userId);
        handled = true;
      }
    }
  } else if (pathname.startsWith('/api/ilchon/list/')) {
    const match = pathname.match(/^\/api\/ilchon\/list\/([^/?]+)$/);
    if (match) {
      const userId = match[1];
      if (method === 'GET') {
        handleIlchonListApi(req, res, userId);
        handled = true;
      }
    }
  } else if (pathname.startsWith('/api/ilchon/accept/')) {
    const match = pathname.match(/^\/api\/ilchon\/accept\/(\d+)$/);
    if (match) {
      const requestId = parseInt(match[1], 10);
      if (method === 'POST') {
        handleIlchonAcceptApi(req, res, requestId);
        handled = true;
      }
    }
  } else if (pathname.startsWith('/api/ilchon/reject/')) {
    const match = pathname.match(/^\/api\/ilchon\/reject\/(\d+)$/);
    if (match) {
      const requestId = parseInt(match[1], 10);
      if (method === 'POST') {
        handleIlchonRejectApi(req, res, requestId);
        handled = true;
      }
    }
  } else if (pathname.startsWith('/photos/')) {
    const match = pathname.match(/^\/photos\/(.+)$/);
    if (match) {
      const filename = match[1];
      const photoPath = path.join(DATA_DIR, 'photos', filename);
      if (fs.existsSync(photoPath)) {
        const ext = path.extname(filename);
        const contentType = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'application/octet-stream';
        const content = fs.readFileSync(photoPath);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
        handled = true;
      } else {
        res.writeHead(404);
        res.end('Not Found');
        handled = true;
      }
    }
  } else if (pathname.startsWith('/public/') || pathname.startsWith('/views/')) {
    // Static files
    const filePath = pathname.startsWith('/public/') ? pathname : pathname.replace('/views/', '/public/');
    handleStaticFile(req, res, filePath.slice(1));
    handled = true;
  }
  
  if (!handled) {
    // Try to serve static files from public dir
    if (pathname === '/css/style.css') {
      handleStaticFile(req, res, 'public/css/style.css');
      handled = true;
    } else if (pathname === '/js/hompy.js') {
      handleStaticFile(req, res, 'public/js/hompy.js');
      handled = true;
    } else if (pathname === '/main.html') {
      handleStaticFile(req, res, 'views/main.html');
      handled = true;
    } else if (pathname === '/hompy.html') {
      handleStaticFile(req, res, 'views/hompy.html');
      handled = true;
    }
  }
  
  if (!handled) {
    res.writeHead(404);
    res.end('Not Found');
  }
  
  const duration = Date.now() - start;
  logRequest(method, pathname, res.statusCode || 200, duration);
}

const server = http.createServer((req, res) => {
  routeRequest(req, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
