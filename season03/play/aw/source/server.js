const http = require('http');
const url = require('url');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || './data';

const { initDb, hashPassword, generateSalt } = require('./db');
const { comparePasswords, createSession, validateSession, destroySession, getKoreaDate, getKoreaDateTime } = require('./auth');
const { escapeHtml, getLoginHtml, getSignupHtml, getDashboardHtml, getHompyHtml, getPhotoDetailContent, getDiaryDetailContent, getBoardDetailContent } = require('./views');
const fs = require('fs');
const path = require('path');

const db = initDb(DATA_DIR);

function logRequest(method, path, status, durationMs) {
  const now = getKoreaDateTime();
  console.log(`${now} ${method} ${path} ${status} ${durationMs}ms`);
}

function sendResponse(res, statusCode, body, contentType = 'text/html; charset=utf-8') {
  res.writeHead(statusCode, { 'Content-Type': contentType, 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function getSession(req) {
  const cookieHeader = req.headers.cookie || '';
  const cookies = cookieHeader.split(';').reduce((acc, cookie) => {
    const [key, ...valueParts] = cookie.trim().split('=');
    if (key && valueParts.length > 0) {
      acc[key] = decodeURIComponent(valueParts.join('='));
    }
    return acc;
  }, {});
  return cookies.session_token || null;
}

function getLoggedInUser(req) {
  const token = getSession(req);
  if (!token) return null;
  return validateSession(db, token);
}

function isIlchon(hompyId, userId) {
  if (hompyId === userId) return true;
  const row = db.prepare(`
    SELECT 1 FROM ilchons
    WHERE ((applicant_id = ? AND recipient_id = ?) OR (applicant_id = ? AND recipient_id = ?))
    AND status = 'accepted'
  `).get(userId, hompyId, hompyId, userId);
  return !!row;
}

function getIlchonsForUser(userId) {
  return db.prepare(`
    SELECT i.recipient_id as friend_id, u.nickname, i.recipient_friend_name as friend_name
    FROM ilchons i
    JOIN users u ON i.recipient_id = u.id
    WHERE i.applicant_id = ? AND i.status = 'accepted'
    UNION
    SELECT i.applicant_id as friend_id, u.nickname, i.applicant_friend_name as friend_name
    FROM ilchons i
    JOIN users u ON i.applicant_id = u.id
    WHERE i.recipient_id = ? AND i.status = 'accepted'
  `).all(userId, userId);
}

function getPendingApplications(userId) {
  return db.prepare(`
    SELECT i.id, i.applicant_id, u.nickname as applicant_nickname, i.applicant_friend_name, i.recipient_friend_name, i.message, i.created_at
    FROM ilchons i
    JOIN users u ON i.applicant_id = u.id
    WHERE i.recipient_id = ? AND i.status = 'pending'
  `).all(userId);
}

function handleHealthz(req, res) {
  try {
    db.prepare('SELECT 1').get();
    sendResponse(res, 200, 'OK');
  } catch (e) {
    sendResponse(res, 500, 'ERROR');
  }
}

function handleLoginGet(req, res) {
  sendResponse(res, 200, getLoginHtml());
}

function handleLoginPost(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const inputId = params.get('id') || '';
    const inputPassword = params.get('password') || '';

    const user = db.prepare('SELECT id, password_hash, salt, nickname FROM users WHERE id = ?').get(inputId);
    
    let storedHash, salt;
    if (user) {
      storedHash = user.password_hash;
      salt = user.salt;
    } else {
      storedHash = crypto.pbkdf2Sync('dummy', 'dummy_salt', 100000, 32, 'sha256').toString('hex');
      salt = 'dummy_salt';
    }
    
    const inputHash = crypto.pbkdf2Sync(inputPassword, salt, 100000, 32, 'sha256').toString('hex');
    const isMatch = crypto.timingSafeEqual(Buffer.from(inputHash, 'hex'), Buffer.from(storedHash, 'hex'));
    
    if (user && isMatch) {
      destroySession(db, getSession(req));
      const token = createSession(db, user.id);
      res.setHeader('Set-Cookie', `session_token=${token}; HttpOnly; SameSite=Lax; Path=/`);
      sendResponse(res, 302, '', 'text/html');
      res.end();
    } else {
      sendResponse(res, 200, getLoginHtml('아이디 또는 비밀번호가 올바르지 않습니다'));
    }
  });
}

function handleSignupGet(req, res) {
  sendResponse(res, 200, getSignupHtml());
}

function handleSignupPost(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const inputId = params.get('id') || '';
    const inputPassword = params.get('password') || '';
    const inputPasswordConfirm = params.get('password_confirm') || '';
    const inputNickname = params.get('nickname') || '';

    let errorMsg = '';
    if (!/^[a-z0-9_]{4,16}$/.test(inputId)) {
      errorMsg = '아이디는 소문자·숫자·밑줄 4~16자입니다';
    } else if (db.prepare('SELECT 1 FROM users WHERE id = ?').get(inputId)) {
      errorMsg = '이미 사용 중인 아이디입니다';
    } else if (inputPassword.length < 8 || !/[a-zA-Z]/.test(inputPassword) || !/[0-9]/.test(inputPassword)) {
      errorMsg = '비밀번호는 8자 이상, 영문과 숫자 각각 1자 이상이어야 합니다';
    } else if (inputPassword !== inputPasswordConfirm) {
      errorMsg = '비밀번호가 일치하지 않습니다';
    } else if (inputNickname.length < 2 || inputNickname.length > 10) {
      errorMsg = '닉네임은 2~10자입니다';
    }

    if (errorMsg) {
      sendResponse(res, 200, getSignupHtml(errorMsg));
      return;
    }

    const salt = generateSalt();
    const hash = hashPassword(inputPassword, salt);
    const now = new Date();
    const seoulOffset = 9 * 60;
    const koreaTime = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + seoulOffset * 60000);
    const y = koreaTime.getFullYear();
    const m = String(koreaTime.getMonth() + 1).padStart(2, '0');
    const d = String(koreaTime.getDate()).padStart(2, '0');
    const joinDate = `${y}.${m}.${d}`;

    const title = `${inputNickname}님의 미니홈피`;
    const mood = '평온';
    const moodText = '';
    const profileText = '안녕하세요!';

    db.prepare(`INSERT INTO users (id, password_hash, salt, nickname, title, mood, mood_text, profile_text, join_date, today_visits, total_visits)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`).run(inputId, hash, salt, inputNickname, title, mood, moodText, profileText, joinDate);

    const token = createSession(db, inputId);
    res.setHeader('Set-Cookie', `session_token=${token}; HttpOnly; SameSite=Lax; Path=/`);
    sendResponse(res, 302, '', 'text/html');
    res.end();
  });
}

function handleLogoutPost(req, res) {
  const token = getSession(req);
  if (token) {
    destroySession(db, token);
  }
  res.setHeader('Set-Cookie', 'session_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  sendResponse(res, 302, '', 'text/html');
  res.end();
}

function handleHompyGet(req, res, parsedUrl) {
  const pathMatch = parsedUrl.pathname.match(/^\/hompy\/([^\/?]+)$/);
  if (!pathMatch) {
    sendResponse(res, 404, 'Not Found');
    return;
  }
  const ownerId = pathMatch[1];
  const tab = parsedUrl.query.tab || 'home';
  const page = parsedUrl.query.page ? parseInt(parsedUrl.query.page, 10) : 1;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  if (!user) {
    sendResponse(res, 404, 'Not Found');
    return;
  }

  let loggedInUserId = getLoggedInUser(req);

  if (!loggedInUserId) {
    res.setHeader('Location', '/');
    sendResponse(res, 302, '', 'text/html');
    res.end();
    return;
  }

  if (loggedInUserId !== ownerId) {
    const visitDate = getKoreaDate();
    const visitCheck = db.prepare('SELECT 1 FROM visits WHERE hompy_id = ? AND visitor_id = ? AND visit_date = ?').get(ownerId, loggedInUserId, visitDate);
    if (!visitCheck) {
      db.prepare('INSERT INTO visits (hompy_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(ownerId, loggedInUserId, visitDate);
      db.prepare('UPDATE users SET today_visits = today_visits + 1, total_visits = total_visits + 1 WHERE id = ?').run(ownerId);
    }
  }

  const userData = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  const todayVisits = userData.today_visits || 0;
  const totalVisits = userData.total_visits || 0;

  let guestbooks = null;
  let guestbookPage = page;
  let totalGuestbookPages = 0;
  let totalGuestbookCount = 0;

  if (tab === 'guestbook') {
    totalGuestbookCount = db.prepare('SELECT count(*) as c FROM guestbooks WHERE hompy_id = ?').get(ownerId).c;
    totalGuestbookPages = Math.ceil(totalGuestbookCount / 10) || 1;
    const safePage = Math.max(1, Math.min(page, totalGuestbookPages));
    guestbookPage = safePage;
    const offset = (safePage - 1) * 10;
    guestbooks = db.prepare(`
      SELECT gb.id, gb.writer_id, u.nickname as writer_nickname, gb.content, gb.created_at
      FROM guestbooks gb
      LEFT JOIN users u ON gb.writer_id = u.id
      WHERE gb.hompy_id = ?
      ORDER BY gb.id DESC
      LIMIT 10 OFFSET ?
    `).all(ownerId, offset);
  }

  let recentDiaries = [];
  let recentPhotos = [];
  let recentBoards = [];
  let ilchons = [];
  let applications = [];

  if (tab === 'home' || tab === '') {
    recentDiaries = db.prepare(`
      SELECT id, diary_date, title FROM diaries WHERE hompy_id = ? ORDER BY diary_date DESC, created_at DESC LIMIT 3
    `).all(ownerId);
    recentPhotos = db.prepare(`
      SELECT id, title, filename, created_at FROM photos WHERE hompy_id = ? ORDER BY id DESC LIMIT 3
    `).all(ownerId);
    recentBoards = db.prepare(`
      SELECT id, title, created_at FROM boards WHERE hompy_id = ? ORDER BY id DESC LIMIT 3
    `).all(ownerId);
  }

  if (tab === 'ilchon' || tab === 'home' || tab === '') {
    ilchons = getIlchonsForUser(ownerId);
  }

  if (tab === 'ilchon' && loggedInUserId === ownerId) {
    applications = getPendingApplications(ownerId);
  }

  const html = getHompyHtml(
    ownerId, user.nickname, user.title, user.mood, user.mood_text, user.profile_text, user.join_date,
    todayVisits, totalVisits, tab, loggedInUserId, guestbooks, guestbookPage, totalGuestbookPages, totalGuestbookCount, recentDiaries, recentPhotos, recentBoards, null, null, null, ilchons, applications
  );
  sendResponse(res, 200, html);
}

function handleGuestbookDeletePost(req, res) {
  const gbIdMatch = req.url.match(/^\/guestbook\/([0-9]+)\/delete$/);
  if (gbIdMatch) {
    const gbId = parseInt(gbIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;
    
    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }
    
    const gb = db.prepare('SELECT * FROM guestbooks WHERE id = ?').get(gbId);
    if (gb) {
      const isOwner = gb.hompy_id === loggedInUserId;
      const isWriter = gb.writer_id === loggedInUserId;
      
      if (isOwner || isWriter) {
        db.prepare('DELETE FROM guestbooks WHERE id = ?').run(gbId);
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 403, { error: '권한이 없습니다' });
      }
    } else {
      sendJson(res, 404, { error: '게시물을 찾을 수 없습니다' });
    }
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handleGuestbookPost(req, res, hompyId) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const content = params.get('content') || '';
    
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;
    
    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }
    
    if (!content || content.trim() === '' || content.length > 500) {
      sendJson(res, 400, { error: '방명록은 1자 이상 500자 이하로 작성해주세요' });
      return;
    }
    
    const koreaDateTimeStr = getKoreaDateTime();
    db.prepare('INSERT INTO guestbooks (hompy_id, writer_id, content, created_at) VALUES (?, ?, ?, ?)').run(hompyId, loggedInUserId, content, koreaDateTimeStr);
    
    res.setHeader('Location', `/hompy/${hompyId}?tab=guestbook`);
    sendResponse(res, 302, '', 'text/html');
    res.end();
  });
}

function handleDiaryListGet(req, res, ownerId, tab) {
  const loggedInUserId = getLoggedInUser(req);
  if (!loggedInUserId) {
    res.setHeader('Location', '/');
    sendResponse(res, 302, '', 'text/html');
    res.end();
    return;
  }

  let diaries = [];
  if (loggedInUserId === ownerId) {
    diaries = db.prepare(`
      SELECT id, diary_date, title, created_at, visibility
      FROM diaries
      WHERE hompy_id = ?
      ORDER BY diary_date DESC, created_at DESC
      LIMIT 20
    `).all(ownerId);
  } else {
    const isFriend = isIlchon(ownerId, loggedInUserId);
    diaries = db.prepare(`
      SELECT id, diary_date, title, created_at, visibility
      FROM diaries
      WHERE hompy_id = ? AND (visibility = '전체' OR (visibility = '일촌' AND ? = 1))
      ORDER BY diary_date DESC, created_at DESC
      LIMIT 20
    `).all(ownerId, isFriend ? 1 : 0);
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  const todayVisits = user ? (user.today_visits || 0) : 0;
  const totalVisits = user ? (user.total_visits || 0) : 0;

  sendResponse(res, 200, getHompyHtml(ownerId, user ? user.nickname : '', user ? user.title : '', user ? user.mood : '', user ? user.mood_text : '', user ? user.profile_text : '', user ? user.join_date : '', todayVisits, totalVisits, tab || 'diary', loggedInUserId, null, 0, 0, 0, [], [], [], diaries, [], []));
}

function handleDiaryWritePost(req, res, ownerId) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const diaryDate = params.get('diary_date') || getKoreaDate().replace(/-/g, '.');
    const title = params.get('title') || '';
    const content = params.get('content') || '';
    const visibility = params.get('visibility') || '전체';

    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId || loggedInUserId !== ownerId) {
      sendJson(res, 403, { error: '권한이 없습니다' });
      return;
    }

    if (!title || title.trim() === '' || title.length > 50) {
      sendJson(res, 400, { error: '제목은 1~50자이어야 합니다' });
      return;
    }
    if (!content || content.trim() === '' || content.length > 5000) {
      sendJson(res, 400, { error: '본문은 1~5000자이어야 합니다' });
      return;
    }
    if (!['전체', '일촌', '비공개'].includes(visibility)) {
      sendJson(res, 400, { error: '잘못된 공개 범위입니다' });
      return;
    }

    const koreaDateTimeStr = getKoreaDateTime();
    const diaryId = db.prepare('INSERT INTO diaries (hompy_id, diary_date, title, content, created_at, visibility) VALUES (?, ?, ?, ?, ?, ?)').run(ownerId, diaryDate, title, content, koreaDateTimeStr, visibility).lastInsertRowid;

    res.setHeader('Location', `/hompy/${ownerId}?tab=diary`);
    sendResponse(res, 302, '', 'text/html');
    res.end();
  });
}

function handleDiaryDeletePost(req, res) {
  const diaryIdMatch = req.url.match(/^\/diary\/([0-9]+)\/delete$/);
  if (diaryIdMatch) {
    const diaryId = parseInt(diaryIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    const diary = db.prepare('SELECT * FROM diaries WHERE id = ?').get(diaryId);
    if (diary) {
      const isOwner = diary.hompy_id === loggedInUserId;
      if (isOwner) {
        db.prepare('DELETE FROM diaries WHERE id = ?').run(diaryId);
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 403, { error: '권한이 없습니다' });
      }
    } else {
      sendJson(res, 404, { error: '게시물을 찾을 수 없습니다' });
    }
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handleDiaryDetailGet(req, res, ownerId, diaryId, tab) {
  const diary = db.prepare('SELECT * FROM diaries WHERE id = ? AND hompy_id = ?').get(diaryId, ownerId);
  if (!diary) {
    sendResponse(res, 404, 'Not Found');
    return;
  }

  const token = getSession(req);
  const loggedInUserId = token ? validateSession(db, token) : null;
  if (!loggedInUserId) {
    res.setHeader('Location', '/');
    sendResponse(res, 302, '', 'text/html');
    res.end();
    return;
  }

  const isOwner = loggedInUserId === ownerId;
  const isFriend = isIlchon(ownerId, loggedInUserId);

  if (!isOwner && diary.visibility === '비공개') {
    sendResponse(res, 404, 'Not Found');
    return;
  }
  if (!isOwner && !isFriend && diary.visibility === '일촌') {
    sendResponse(res, 403, 'Forbidden');
    return;
  }

  const detailHtml = getDiaryDetailContent(diary, ownerId, '', loggedInUserId, isOwner, diary.visibility);

  sendResponse(res, 200, `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>다이어리 상세</title>
<style>
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Dotum', sans-serif; background: #cce6ff; margin: 0; padding: 20px; display: flex; justify-content: center; }
  .hompy-window { width: 900px; height: 600px; background: #fff; border: 1px solid #99ccff; border-radius: 12px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
  .top-bar { height: 44px; background: #e6f2ff; border-bottom: 1px solid #99ccff; display: flex; align-items: center; padding: 0 16px; font-size: 12px; }
  .top-bar-left { font-weight: bold; color: #0066cc; }
  .top-bar-center { flex: 1; text-align: center; font-weight: bold; color: #333; font-size: 13px; }
  .main-area { display: flex; flex: 1; overflow: hidden; }
  .left-panel { width: 190px; background: #f9fcff; border-right: 1px dotted #cce6ff; padding: 16px; box-sizing: border-box; overflow-y: auto; }
  .profile-img { width: 160px; height: 160px; border: 2px solid #ffcc99; border-radius: 8px; background: #fff; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; }
  .profile-img svg { width: 120px; height: 120px; }
  .today-mood { font-size: 12px; color: #666; margin-bottom: 8px; }
  .today-mood-label { font-weight: bold; color: #ff6600; }
  .profile-text { font-size: 12px; color: #333; line-height: 1.5; max-height: 48px; overflow: hidden; }
  .nickname { font-size: 14px; font-weight: bold; color: #333; margin-top: 8px; }
  .right-tabs { width: 70px; background: #f0f8ff; border-left: 1px solid #cce6ff; display: flex; flex-direction: column; }
  .tab-btn { padding: 10px 8px; font-size: 12px; text-align: center; cursor: pointer; border: none; background: transparent; color: #666; border-bottom: 1px solid #e6f2ff; }
  .tab-btn.active { background: #fff; color: #ff6600; font-weight: bold; border-right: 2px solid #fff; margin-right: -2px; position: relative; z-index: 1; }
  .tab-btn:hover { background: #e6f2ff; }
  .content-area { flex: 1; background: #fff; padding: 16px; overflow-y: auto; border-left: 1px solid #e6f2ff; }
</style>
</head>
<body>
<div class="hompy-window">
  <div class="top-bar">
    <div class="top-bar-left">TODAY 0 | TOTAL 0</div>
    <div class="top-bar-center">다이어리 상세</div>
  </div>
  <div class="main-area">
    <div class="left-panel">
      <div class="profile-img"><svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="50" fill="#e6f2ff" stroke="#99ccff" stroke-width="2"/><circle cx="60" cy="45" r="18" fill="#ffcc99"/><path d="M 30 85 Q 60 105 90 85" fill="#ffcc99"/></svg></div>
      <div class="nickname">다이어리</div>
    </div>
    <div class="right-tabs">
      <button class="tab-btn ${tab === 'home' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=home'">홈</button>
      <button class="tab-btn ${tab === 'profile' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=profile'">프로필</button>
      <button class="tab-btn ${tab === 'diary' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=diary'">다이어리</button>
      <button class="tab-btn ${tab === 'photo' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=photo'">사진첩</button>
      <button class="tab-btn ${tab === 'guestbook' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=guestbook'">방명록</button>
      <button class="tab-btn ${tab === 'board' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=board'">게시판</button>
    </div>
    <div class="content-area">
      ${detailHtml}
    </div>
  </div>
</div>
<script>
  function deleteDiary(id) {
    if (!confirm('삭제할까요?')) return;
    fetch('/diary/' + id + '/delete', { method: 'POST' });
    location.href='/hompy/${escapeHtml(ownerId)}?tab=diary';
  }
</script>
</body>
</html>`);
}

function handlePhotoListGet(req, res, ownerId, tab) {
  const photos = db.prepare(`
    SELECT p.id, p.title, p.filename, p.created_at,
           (SELECT count(*) FROM photo_comments WHERE photo_id = p.id) as comment_count
    FROM photos p
    WHERE p.hompy_id = ?
    ORDER BY p.id DESC
    LIMIT 30
  `).all(ownerId);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  const todayVisits = user ? (user.today_visits || 0) : 0;
  const totalVisits = user ? (user.total_visits || 0) : 0;

  sendResponse(res, 200, getHompyHtml(ownerId, user ? user.nickname : '', user ? user.title : '', user ? user.mood : '', user ? user.mood_text : '', user ? user.profile_text : '', user ? user.join_date : '', todayVisits, totalVisits, tab || 'photo', null, null, 0, 0, 0, [], [], [], [], photos, []));
}

function handlePhotoUploadPost(req, res, ownerId) {
  let bodyParts = [];
  let boundary = null;
  
  const contentType = req.headers['content-type'] || '';
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (match) {
    boundary = match[1] || match[2];
  }

  req.on('data', chunk => { bodyParts.push(chunk); });
  req.on('end', () => {
    const bodyBuffer = Buffer.concat(bodyParts);
    const body = bodyBuffer.toString('utf8');
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId || loggedInUserId !== ownerId) {
      sendJson(res, 403, { error: '권한이 없습니다' });
      return;
    }

    // Parse multipart form data
    const boundaryStr = '--' + boundary;
    const parts = body.split(boundaryStr);
    
    let title = '';
    let fileName = '';
    let fileData = null;
    let mimeType = '';

    for (let i = 1; i < parts.length - 1; i++) {
      const part = parts[i];
      const headerEnd = part.indexOf('\r\n\r\n');
      if (headerEnd === -1) continue;
      
      const headers = part.substring(0, headerEnd);
      const content = part.substring(headerEnd + 4);
      
      const nameMatch = headers.match(/name="([^"]+)"/);
      if (nameMatch) {
        const fieldName = nameMatch[1];
        if (fieldName === 'title') {
          title = content.replace(/\r\n$/, '').replace(/^\r\n/, '');
        } else if (fieldName === 'photo_file') {
          const filenameMatch = headers.match(/filename="([^"]+)"/i);
          if (filenameMatch) {
            fileName = filenameMatch[1];
          }
          // Find the file data in the original bodyBuffer
          // The content string corresponds to a slice of bodyBuffer
          // We need to find the position of this part in bodyBuffer
          const partStartMarker = headers + '\r\n\r\n';
          const partStartIndex = bodyBuffer.indexOf(Buffer.from(partStartMarker));
          if (partStartIndex !== -1) {
            const contentStartIndex = partStartIndex + partStartMarker.length;
            // File data ends with \r\n before the next boundary or end of part
            // Find the next boundary or end of buffer
            const nextBoundaryIndex = bodyBuffer.indexOf(Buffer.from('\r\n--' + boundary), contentStartIndex);
            let fileEndIndex;
            if (nextBoundaryIndex !== -1) {
              fileEndIndex = nextBoundaryIndex;
            } else {
              // Check for the final boundary --boundary--
              const finalBoundaryIndex = bodyBuffer.indexOf(Buffer.from('--' + boundary + '--'), contentStartIndex);
              if (finalBoundaryIndex !== -1) {
                fileEndIndex = finalBoundaryIndex;
              } else {
                fileEndIndex = bodyBuffer.length;
              }
            }
            fileData = bodyBuffer.slice(contentStartIndex, fileEndIndex);
            // Remove trailing \r\n if present
            if (fileData.length >= 2 && fileData[fileData.length - 2] === 0x0D && fileData[fileData.length - 1] === 0x0A) {
              fileData = fileData.slice(0, -2);
            }
          }
          
          // Detect MIME type from file data
          if (fileData && fileData.length >= 8 && fileData[0] === 0x89 && fileData[1] === 0x50 && fileData[2] === 0x4E && fileData[3] === 0x47 && fileData[4] === 0x0D && fileData[5] === 0x0A && fileData[6] === 0x1A && fileData[7] === 0x0A) {
            mimeType = 'image/png';
          } else if (fileData && fileData.length >= 3 && fileData[0] === 0xFF && fileData[1] === 0xD8 && fileData[2] === 0xFF) {
            mimeType = 'image/jpeg';
          } else {
            sendJson(res, 400, { error: 'PNG 또는 JPEG 파일만 업로드 가능합니다' });
            return;
          }
          
          if (fileData.length > 204800) {
            sendJson(res, 400, { error: '파일 크기는 200KB 이하이어야 합니다' });
            return;
          }
        }
      }
    }

    if (!title || title.trim() === '' || title.length > 30) {
      sendJson(res, 400, { error: '제목은 1~30자이어야 합니다' });
      return;
    }

    if (!fileData || !mimeType) {
      sendJson(res, 400, { error: '유효한 파일이 아닙니다' });
      return;
    }

    const koreaDateTimeStr = getKoreaDateTime();
    const photoId = Date.now();
    const safeFilename = `photo_${photoId}.${mimeType === 'image/png' ? 'png' : 'jpg'}`;
    const photosDir = path.join(DATA_DIR, 'photos');
    if (!fs.existsSync(photosDir)) {
      fs.mkdirSync(photosDir, { recursive: true });
    }
    const filepath = path.join(photosDir, safeFilename);
    
    // Prevent path traversal
    if (safeFilename.includes('..') || path.normalize(safeFilename) !== safeFilename) {
      sendJson(res, 400, { error: '유효한 파일이 아닙니다' });
      return;
    }
    
    fs.writeFileSync(filepath, fileData);
    
    db.prepare('INSERT INTO photos (hompy_id, title, filename, created_at) VALUES (?, ?, ?, ?)').run(ownerId, title, safeFilename, koreaDateTimeStr);

    res.setHeader('Location', `/hompy/${ownerId}?tab=photo`);
    sendResponse(res, 302, '', 'text/html');
    res.end();
  });
}

function handlePhotoImageGet(req, res, photoId) {
  const photo = db.prepare('SELECT filename FROM photos WHERE id = ?').get(photoId);
  if (!photo) {
    sendResponse(res, 404, 'Not Found');
    return;
  }
  
  const photosDir = path.join(DATA_DIR, 'photos');
  const filepath = path.join(photosDir, photo.filename);
  
  if (!fs.existsSync(filepath)) {
    sendResponse(res, 404, 'Not Found');
    return;
  }
  
  const ext = path.extname(photo.filename).toLowerCase();
  const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
  
  const fileData = fs.readFileSync(filepath);
  res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': fileData.length });
  res.end(fileData);
}

function handlePhotoDeletePost(req, res) {
  const photoIdMatch = req.url.match(/^\/photo\/([0-9]+)\/delete$/);
  if (photoIdMatch) {
    const photoId = parseInt(photoIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
    if (photo) {
      const isOwner = photo.hompy_id === loggedInUserId;
      if (isOwner) {
        // Delete photo comments first
        db.prepare('DELETE FROM photo_comments WHERE photo_id = ?').run(photoId);
        // Delete photo file
        const photosDir = path.join(DATA_DIR, 'photos');
        const filepath = path.join(photosDir, photo.filename);
        if (fs.existsSync(filepath)) {
          fs.unlinkSync(filepath);
        }
        // Delete photo record
        db.prepare('DELETE FROM photos WHERE id = ?').run(photoId);
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 403, { error: '권한이 없습니다' });
      }
    } else {
      sendJson(res, 404, { error: '게시물을 찾을 수 없습니다' });
    }
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handlePhotoDetailGet(req, res, ownerId, photoId, tab) {
  const photo = db.prepare('SELECT * FROM photos WHERE id = ? AND hompy_id = ?').get(photoId, ownerId);
  if (!photo) {
    sendResponse(res, 404, 'Not Found');
    return;
  }

  const token = getSession(req);
  const loggedInUserId = token ? validateSession(db, token) : null;
  const isOwner = loggedInUserId === ownerId;

  const comments = db.prepare(`
    SELECT pc.id, pc.writer_id, u.nickname as writer_nickname, pc.content, pc.created_at
    FROM photo_comments pc
    LEFT JOIN users u ON pc.writer_id = u.id
    WHERE pc.photo_id = ?
    ORDER BY pc.id ASC
  `).all(photoId);

  const photoCommentsCount = db.prepare('SELECT count(*) as c FROM photo_comments WHERE photo_id = ?').get(photoId).c;

  const detailHtml = getPhotoDetailContent(photo, ownerId, '', loggedInUserId, isOwner, comments, photoCommentsCount);

  sendResponse(res, 200, `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>사진 상세</title>
<style>
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Dotum', sans-serif; background: #cce6ff; margin: 0; padding: 20px; display: flex; justify-content: center; }
  .hompy-window { width: 900px; height: 600px; background: #fff; border: 1px solid #99ccff; border-radius: 12px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
  .top-bar { height: 44px; background: #e6f2ff; border-bottom: 1px solid #99ccff; display: flex; align-items: center; padding: 0 16px; font-size: 12px; }
  .top-bar-left { font-weight: bold; color: #0066cc; }
  .top-bar-center { flex: 1; text-align: center; font-weight: bold; color: #333; font-size: 13px; }
  .main-area { display: flex; flex: 1; overflow: hidden; }
  .left-panel { width: 190px; background: #f9fcff; border-right: 1px dotted #cce6ff; padding: 16px; box-sizing: border-box; overflow-y: auto; }
  .profile-img { width: 160px; height: 160px; border: 2px solid #ffcc99; border-radius: 8px; background: #fff; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; }
  .profile-img svg { width: 120px; height: 120px; }
  .today-mood { font-size: 12px; color: #666; margin-bottom: 8px; }
  .today-mood-label { font-weight: bold; color: #ff6600; }
  .profile-text { font-size: 12px; color: #333; line-height: 1.5; max-height: 48px; overflow: hidden; }
  .nickname { font-size: 14px; font-weight: bold; color: #333; margin-top: 8px; }
  .right-tabs { width: 70px; background: #f0f8ff; border-left: 1px solid #cce6ff; display: flex; flex-direction: column; }
  .tab-btn { padding: 10px 8px; font-size: 12px; text-align: center; cursor: pointer; border: none; background: transparent; color: #666; border-bottom: 1px solid #e6f2ff; }
  .tab-btn.active { background: #fff; color: #ff6600; font-weight: bold; border-right: 2px solid #fff; margin-right: -2px; position: relative; z-index: 1; }
  .tab-btn:hover { background: #e6f2ff; }
  .content-area { flex: 1; background: #fff; padding: 16px; overflow-y: auto; border-left: 1px solid #e6f2ff; }
  .guestbook-form { margin-bottom: 16px; padding: 12px; background: #f9fcff; border: 1px solid #cce6ff; border-radius: 6px; }
  .guestbook-form textarea { width: 100%; height: 40px; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-family: inherit; font-size: 12px; resize: none; }
  .guestbook-form .char-count { font-size: 11px; color: #666; text-align: right; margin-top: 4px; }
  .guestbook-form button { margin-top: 8px; padding: 6px 16px; background: #ff6600; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
  .guestbook-entry { padding: 12px; border-bottom: 1px dotted #cce6ff; font-size: 12px; }
  .guestbook-entry-header { display: flex; justify-content: space-between; margin-bottom: 8px; color: #666; }
  .guestbook-entry-author { font-weight: bold; color: #0066cc; }
  .guestbook-entry-content { white-space: pre-wrap; word-break: break-word; color: #333; }
  .guestbook-entry-delete { color: #cc0000; cursor: pointer; text-decoration: underline; }
  .home-cell-empty { color: #999; font-size: 12px; text-align: center; padding: 20px 0; }
</style>
</head>
<body>
<div class="hompy-window">
  <div class="top-bar">
    <div class="top-bar-left">TODAY 0 | TOTAL 0</div>
    <div class="top-bar-center">사진 상세</div>
  </div>
  <div class="main-area">
    <div class="left-panel">
      <div class="profile-img"><svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="50" fill="#e6f2ff" stroke="#99ccff" stroke-width="2"/><circle cx="60" cy="45" r="18" fill="#ffcc99"/><path d="M 30 85 Q 60 105 90 85" fill="#ffcc99"/></svg></div>
      <div class="nickname">사진첩</div>
    </div>
    <div class="right-tabs">
      <button class="tab-btn ${tab === 'home' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=home'">홈</button>
      <button class="tab-btn ${tab === 'profile' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=profile'">프로필</button>
      <button class="tab-btn ${tab === 'diary' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=diary'">다이어리</button>
      <button class="tab-btn ${tab === 'photo' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=photo'">사진첩</button>
      <button class="tab-btn ${tab === 'guestbook' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=guestbook'">방명록</button>
      <button class="tab-btn ${tab === 'board' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=board'">게시판</button>
    </div>
    <div class="content-area">
      ${detailHtml}
    </div>
  </div>
</div>
<script>
  function deletePhoto(id) {
    if (!confirm('삭제할까요?')) return;
    fetch('/photo/' + id + '/delete', { method: 'POST' });
    location.href='/hompy/${escapeHtml(ownerId)}?tab=photo';
  }
  function deletePhotoComment(id) {
    if (!confirm('삭제할까요?')) return;
    fetch('/photo-comment/' + id + '/delete', { method: 'POST' });
    location.reload();
  }
</script>
</body>
</html>`);
}

function handlePhotoCommentWritePost(req, res, photoId) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const content = params.get('content') || '';

    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    if (!content || content.trim() === '' || content.length > 100) {
      sendJson(res, 400, { error: '댓글은 1~100자이어야 합니다' });
      return;
    }

    const koreaDateTimeStr = getKoreaDateTime();
    db.prepare('INSERT INTO photo_comments (photo_id, writer_id, content, created_at) VALUES (?, ?, ?, ?)').run(photoId, loggedInUserId, content, koreaDateTimeStr);

    // Get photo owner for redirect
    const photoRow = db.prepare('SELECT hompy_id FROM photos WHERE id = ?').get(photoId);
    const owner = photoRow ? photoRow.hompy_id : 'unknown';

    res.setHeader('Location', `/hompy/${owner}?tab=photo&id=${photoId}`);
    sendResponse(res, 302, '', 'text/html');
    res.end();
  });
}

function handlePhotoCommentDeletePost(req, res) {
  const commentIdMatch = req.url.match(/^\/photo-comment\/([0-9]+)\/delete$/);
  if (commentIdMatch) {
    const commentId = parseInt(commentIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    const comment = db.prepare('SELECT * FROM photo_comments WHERE id = ?').get(commentId);
    if (comment) {
      const photo = db.prepare('SELECT hompy_id FROM photos WHERE id = ?').get(comment.photo_id);
      const isOwner = photo && photo.hompy_id === loggedInUserId;
      const isWriter = comment.writer_id === loggedInUserId;

      if (isOwner || isWriter) {
        db.prepare('DELETE FROM photo_comments WHERE id = ?').run(commentId);
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 403, { error: '권한이 없습니다' });
      }
    } else {
      sendJson(res, 404, { error: '게시물을 찾을 수 없습니다' });
    }
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handleBoardListGet(req, res, ownerId, tab) {
  const boards = db.prepare(`
    SELECT id, title, created_at
    FROM boards
    WHERE hompy_id = ?
    ORDER BY id DESC
    LIMIT 20
  `).all(ownerId);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ownerId);
  const todayVisits = user ? (user.today_visits || 0) : 0;
  const totalVisits = user ? (user.total_visits || 0) : 0;

  sendResponse(res, 200, getHompyHtml(ownerId, user ? user.nickname : '', user ? user.title : '', user ? user.mood : '', user ? user.mood_text : '', user ? user.profile_text : '', user ? user.join_date : '', todayVisits, totalVisits, tab || 'board', null, null, 0, 0, 0, [], [], [], [], [], boards));
}

function handleBoardWritePost(req, res, ownerId) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const title = params.get('title') || '';
    const content = params.get('content') || '';

    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId || loggedInUserId !== ownerId) {
      sendJson(res, 403, { error: '권한이 없습니다' });
      return;
    }

    if (!title || title.trim() === '' || title.length > 50) {
      sendJson(res, 400, { error: '제목은 1~50자이어야 합니다' });
      return;
    }
    if (!content || content.trim() === '' || content.length > 3000) {
      sendJson(res, 400, { error: '본문은 1~3000자이어야 합니다' });
      return;
    }

    const koreaDateTimeStr = getKoreaDateTime();
    db.prepare('INSERT INTO boards (hompy_id, title, content, created_at) VALUES (?, ?, ?, ?)').run(ownerId, title, content, koreaDateTimeStr);

    res.setHeader('Location', `/hompy/${ownerId}?tab=board`);
    sendResponse(res, 302, '', 'text/html');
    res.end();
  });
}

function handleBoardDeletePost(req, res) {
  const boardIdMatch = req.url.match(/^\/board\/([0-9]+)\/delete$/);
  if (boardIdMatch) {
    const boardId = parseInt(boardIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    const board = db.prepare('SELECT * FROM boards WHERE id = ?').get(boardId);
    if (board) {
      const isOwner = board.hompy_id === loggedInUserId;
      if (isOwner) {
        db.prepare('DELETE FROM boards WHERE id = ?').run(boardId);
        sendJson(res, 200, { success: true });
      } else {
        sendJson(res, 403, { error: '권한이 없습니다' });
      }
    } else {
      sendJson(res, 404, { error: '게시물을 찾을 수 없습니다' });
    }
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handleBoardDetailGet(req, res, ownerId, boardId, tab) {
  const board = db.prepare('SELECT * FROM boards WHERE id = ? AND hompy_id = ?').get(boardId, ownerId);
  if (!board) {
    sendResponse(res, 404, 'Not Found');
    return;
  }

  const token = getSession(req);
  const loggedInUserId = token ? validateSession(db, token) : null;
  const isOwner = loggedInUserId === ownerId;

  const detailHtml = getBoardDetailContent(board, ownerId, '', loggedInUserId, isOwner);

  sendResponse(res, 200, `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>게시판 상세</title>
<style>
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Dotum', sans-serif; background: #cce6ff; margin: 0; padding: 20px; display: flex; justify-content: center; }
  .hompy-window { width: 900px; height: 600px; background: #fff; border: 1px solid #99ccff; border-radius: 12px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
  .top-bar { height: 44px; background: #e6f2ff; border-bottom: 1px solid #99ccff; display: flex; align-items: center; padding: 0 16px; font-size: 12px; }
  .top-bar-left { font-weight: bold; color: #0066cc; }
  .top-bar-center { flex: 1; text-align: center; font-weight: bold; color: #333; font-size: 13px; }
  .main-area { display: flex; flex: 1; overflow: hidden; }
  .left-panel { width: 190px; background: #f9fcff; border-right: 1px dotted #cce6ff; padding: 16px; box-sizing: border-box; overflow-y: auto; }
  .profile-img { width: 160px; height: 160px; border: 2px solid #ffcc99; border-radius: 8px; background: #fff; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; }
  .profile-img svg { width: 120px; height: 120px; }
  .today-mood { font-size: 12px; color: #666; margin-bottom: 8px; }
  .today-mood-label { font-weight: bold; color: #ff6600; }
  .profile-text { font-size: 12px; color: #333; line-height: 1.5; max-height: 48px; overflow: hidden; }
  .nickname { font-size: 14px; font-weight: bold; color: #333; margin-top: 8px; }
  .right-tabs { width: 70px; background: #f0f8ff; border-left: 1px solid #cce6ff; display: flex; flex-direction: column; }
  .tab-btn { padding: 10px 8px; font-size: 12px; text-align: center; cursor: pointer; border: none; background: transparent; color: #666; border-bottom: 1px solid #e6f2ff; }
  .tab-btn.active { background: #fff; color: #ff6600; font-weight: bold; border-right: 2px solid #fff; margin-right: -2px; position: relative; z-index: 1; }
  .tab-btn:hover { background: #e6f2ff; }
  .content-area { flex: 1; background: #fff; padding: 16px; overflow-y: auto; border-left: 1px solid #e6f2ff; }
</style>
</head>
<body>
<div class="hompy-window">
  <div class="top-bar">
    <div class="top-bar-left">TODAY 0 | TOTAL 0</div>
    <div class="top-bar-center">게시판 상세</div>
  </div>
  <div class="main-area">
    <div class="left-panel">
      <div class="profile-img"><svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="50" fill="#e6f2ff" stroke="#99ccff" stroke-width="2"/><circle cx="60" cy="45" r="18" fill="#ffcc99"/><path d="M 30 85 Q 60 105 90 85" fill="#ffcc99"/></svg></div>
      <div class="nickname">게시판</div>
    </div>
    <div class="right-tabs">
      <button class="tab-btn ${tab === 'home' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=home'">홈</button>
      <button class="tab-btn ${tab === 'profile' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=profile'">프로필</button>
      <button class="tab-btn ${tab === 'diary' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=diary'">다이어리</button>
      <button class="tab-btn ${tab === 'photo' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=photo'">사진첩</button>
      <button class="tab-btn ${tab === 'guestbook' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=guestbook'">방명록</button>
      <button class="tab-btn ${tab === 'board' ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=board'">게시판</button>
    </div>
    <div class="content-area">
      ${detailHtml}
    </div>
  </div>
</div>
<script>
  function deleteBoard(id) {
    if (!confirm('삭제할까요?')) return;
    fetch('/board/' + id + '/delete', { method: 'POST' });
    location.href='/hompy/${escapeHtml(ownerId)}?tab=board';
  }
</script>
</body>
</html>`);
}

function handleIlchonApplyPost(req, res, targetOwnerId) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const message = params.get('message') || '';
    const applicantFriendName = params.get('applicant_friend_name') || '';
    const recipientFriendName = params.get('recipient_friend_name') || '';

    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    if (loggedInUserId === targetOwnerId) {
      sendJson(res, 400, { error: '자기 자신에게는 일촌 신청할 수 없습니다' });
      return;
    }

    if (applicantFriendName.length < 1 || applicantFriendName.length > 10) {
      sendJson(res, 400, { error: '내가 상대를 부를 이름은 1~10자입니다' });
      return;
    }
    if (recipientFriendName.length < 1 || recipientFriendName.length > 10) {
      sendJson(res, 400, { error: '상대가 나를 부를 이름은 1~10자입니다' });
      return;
    }
    if (message.length > 100) {
      sendJson(res, 400, { error: '메시지는 100자 이하입니다' });
      return;
    }

    const existing = db.prepare('SELECT 1 FROM ilchons WHERE (applicant_id = ? AND recipient_id = ?) OR (applicant_id = ? AND recipient_id = ?) AND status IN (\'pending\', \'accepted\')').get(loggedInUserId, targetOwnerId, targetOwnerId, loggedInUserId);
    if (existing) {
      sendJson(res, 400, { error: '이미 신청했거나 일촌 관계입니다' });
      return;
    }

    const isFriend = isIlchon(targetOwnerId, loggedInUserId);
    if (isFriend) {
      sendJson(res, 400, { error: '이미 일촌 관계입니다' });
      return;
    }

    const koreaDateTimeStr = getKoreaDateTime();
    try {
      db.prepare('INSERT INTO ilchons (applicant_id, recipient_id, applicant_friend_name, recipient_friend_name, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(loggedInUserId, targetOwnerId, applicantFriendName, recipientFriendName, message, 'pending', koreaDateTimeStr);
      sendJson(res, 200, { success: true });
    } catch (e) {
      sendJson(res, 400, { error: '이미 신청했거나 일촌 관계입니다' });
    }
  });
}

function handleIlchonListGet(req, res, ownerId) {
  const token = getSession(req);
  const loggedInUserId = token ? validateSession(db, token) : null;

  if (!loggedInUserId || loggedInUserId !== ownerId) {
    sendJson(res, 403, { error: '권한이 없습니다' });
    return;
  }

  const ilchons = getIlchonsForUser(ownerId);
  const applications = getPendingApplications(ownerId);

  sendJson(res, 200, { ilchons, applications });
}

function handleIlchonAcceptPost(req, res) {
  const ilchonIdMatch = req.url.match(/^\/ilchon\/([0-9]+)\/accept$/);
  if (ilchonIdMatch) {
    const ilchonId = parseInt(ilchonIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    const ilchon = db.prepare('SELECT * FROM ilchons WHERE id = ?').get(ilchonId);
    if (!ilchon || ilchon.recipient_id !== loggedInUserId || ilchon.status !== 'pending') {
      sendJson(res, 403, { error: '권한이 없습니다' });
      return;
    }

    try {
      db.prepare('UPDATE ilchons SET status = \'accepted\' WHERE id = ?').run(ilchonId);
      sendJson(res, 200, { success: true });
    } catch (e) {
      sendJson(res, 403, { error: '권한이 없습니다' });
    }
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handleIlchonRejectPost(req, res) {
  const ilchonIdMatch = req.url.match(/^\/ilchon\/([0-9]+)\/reject$/);
  if (ilchonIdMatch) {
    const ilchonId = parseInt(ilchonIdMatch[1], 10);
    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId) {
      sendJson(res, 401, { error: '로그인이 필요합니다' });
      return;
    }

    const ilchon = db.prepare('SELECT * FROM ilchons WHERE id = ?').get(ilchonId);
    if (!ilchon || ilchon.recipient_id !== loggedInUserId || ilchon.status !== 'pending') {
      sendJson(res, 403, { error: '권한이 없습니다' });
      return;
    }

    db.prepare('DELETE FROM ilchons WHERE id = ?').run(ilchonId);
    sendJson(res, 200, { success: true });
  } else {
    sendJson(res, 404, { error: 'Not Found' });
  }
}

function handleProfileEditPost(req, res, ownerId) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    const params = new URLSearchParams(body);
    const title = params.get('title') || '';
    const mood = params.get('mood') || '';
    const profileText = params.get('profile_text') || '';

    const token = getSession(req);
    const loggedInUserId = token ? validateSession(db, token) : null;

    if (!loggedInUserId || loggedInUserId !== ownerId) {
      sendJson(res, 403, { error: '권한이 없습니다' });
      return;
    }

    if (title.trim() === '' || title.length < 1 || title.length > 20) {
      sendJson(res, 400, { error: '홈피 제목은 1~20자입니다' });
      return;
    }

    const validMoods = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
    if (!validMoods.includes(mood)) {
      sendJson(res, 400, { error: '잘못된 기분입니다' });
      return;
    }

    if (profileText.length > 200) {
      sendJson(res, 400, { error: '프로필 글은 200자 이하입니다' });
      return;
    }

    db.prepare('UPDATE users SET title = ?, mood = ?, mood_text = ?, profile_text = ? WHERE id = ?').run(title, mood, profileText.split('\n')[0] || '', profileText, ownerId);
    sendJson(res, 200, { success: true });
  });
}

function handleWaveRideRandomGet(req, res, ownerId) {
  const token = getSession(req);
  const loggedInUserId = token ? validateSession(db, token) : null;

  if (!loggedInUserId) {
    sendJson(res, 401, { error: '로그인이 필요합니다' });
    return;
  }

  if (loggedInUserId !== ownerId) {
    sendJson(res, 403, { error: '권한이 없습니다' });
    return;
  }

  const ilchons = getIlchonsForUser(ownerId);
  const friends = ilchons.filter(f => f.friend_id !== ownerId);

  if (friends.length === 0) {
    sendJson(res, 200, { error: '갈 곳이 없어요' });
    return;
  }

  const randomFriend = friends[Math.floor(Math.random() * friends.length)];
  sendJson(res, 200, { friend_id: randomFriend.friend_id, friend_name: randomFriend.friend_name });
}

const server = http.createServer((req, res) => {
  const startTime = Date.now();
  const parsedUrl = url.parse(req.url, true);
  const method = req.method;
  const path = parsedUrl.pathname;

  let handled = false;

  if (path === '/healthz' && method === 'GET') {
    handleHealthz(req, res);
    handled = true;
  } else if (path === '/' && method === 'GET') {
    const loggedInUserId = getLoggedInUser(req);
    if (loggedInUserId) {
      const user = db.prepare('SELECT nickname FROM users WHERE id = ?').get(loggedInUserId);
      sendResponse(res, 200, getDashboardHtml(user ? user.nickname : '사용자'));
    } else {
      sendResponse(res, 200, getLoginHtml());
    }
    handled = true;
  } else if (path === '/signup' && method === 'GET') {
    handleSignupGet(req, res);
    handled = true;
  } else if (path === '/signup' && method === 'POST') {
    handleSignupPost(req, res);
    handled = true;
  } else if (path === '/login' && method === 'GET') {
    handleLoginGet(req, res);
    handled = true;
  } else if (path === '/login' && method === 'POST') {
    handleLoginPost(req, res);
    handled = true;
  } else if (path === '/logout' && method === 'POST') {
    handleLogoutPost(req, res);
    handled = true;
  } else if (path.match(/^\/guestbook\/[0-9]+\/delete$/) && method === 'POST') {
    handleGuestbookDeletePost(req, res);
    handled = true;
  } else if (path.match(/^\/guestbook\/[^\/]+$/) && method === 'POST') {
    const gbHompyIdMatch = path.match(/^\/guestbook\/([^\/]+)$/);
    if (gbHompyIdMatch) {
      handleGuestbookPost(req, res, gbHompyIdMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/hompy\/[^\/]+\/?$/) && method === 'GET') {
    // Handle diary/photo/board detail via query params
    const hompyMatch = path.match(/^\/hompy\/([^\/?]+)(?:\?.*)?$/);
    if (hompyMatch) {
      const ownerId = hompyMatch[1];
      const tab = parsedUrl.query.tab || 'home';
      const detailId = parsedUrl.query.id;
      
      if (tab === 'diary' && detailId) {
        handleDiaryDetailGet(req, res, ownerId, parseInt(detailId, 10), tab);
        handled = true;
      } else if (tab === 'photo' && detailId) {
        handlePhotoDetailGet(req, res, ownerId, parseInt(detailId, 10), tab);
        handled = true;
      } else if (tab === 'board' && detailId) {
        handleBoardDetailGet(req, res, ownerId, parseInt(detailId, 10), tab);
        handled = true;
      } else if (tab === 'diary') {
        handleDiaryListGet(req, res, ownerId, tab);
        handled = true;
      } else if (tab === 'photo') {
        handlePhotoListGet(req, res, ownerId, tab);
        handled = true;
      } else if (tab === 'board') {
        handleBoardListGet(req, res, ownerId, tab);
        handled = true;
      } else {
        handleHompyGet(req, res, parsedUrl);
        handled = true;
      }
    }
  } else if (path.match(/^\/diary\/write\/[^\/]+$/) && method === 'POST') {
    const diaryWriteMatch = path.match(/^\/diary\/write\/([^\/]+)$/);
    if (diaryWriteMatch) {
      handleDiaryWritePost(req, res, diaryWriteMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/diary\/[0-9]+\/delete$/) && method === 'POST') {
    handleDiaryDeletePost(req, res);
    handled = true;
  } else if (path.match(/^\/photo\/upload\/[^\/]+$/) && method === 'POST') {
    const photoUploadMatch = path.match(/^\/photo\/upload\/([^\/]+)$/);
    if (photoUploadMatch) {
      handlePhotoUploadPost(req, res, photoUploadMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/photo\/[0-9]+\/image$/) && method === 'GET') {
    const photoImageMatch = path.match(/^\/photo\/([0-9]+)\/image$/);
    if (photoImageMatch) {
      handlePhotoImageGet(req, res, parseInt(photoImageMatch[1], 10));
      handled = true;
    }
  } else if (path.match(/^\/photo\/[0-9]+\/delete$/) && method === 'POST') {
    handlePhotoDeletePost(req, res);
    handled = true;
  } else if (path.match(/^\/photo-comment\/write\/[0-9]+$/) && method === 'POST') {
    const pcWriteMatch = path.match(/^\/photo-comment\/write\/([0-9]+)$/);
    if (pcWriteMatch) {
      handlePhotoCommentWritePost(req, res, parseInt(pcWriteMatch[1], 10));
      handled = true;
    }
  } else if (path.match(/^\/photo-comment\/[0-9]+\/delete$/) && method === 'POST') {
    handlePhotoCommentDeletePost(req, res);
    handled = true;
  } else if (path.match(/^\/board\/write\/[^\/]+$/) && method === 'POST') {
    const boardWriteMatch = path.match(/^\/board\/write\/([^\/]+)$/);
    if (boardWriteMatch) {
      handleBoardWritePost(req, res, boardWriteMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/board\/[0-9]+\/delete$/) && method === 'POST') {
    handleBoardDeletePost(req, res);
    handled = true;
  } else if (path.match(/^\/ilchon\/apply\/[^\/]+$/) && method === 'POST') {
    const ilchonApplyMatch = path.match(/^\/ilchon\/apply\/([^\/]+)$/);
    if (ilchonApplyMatch) {
      handleIlchonApplyPost(req, res, ilchonApplyMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/ilchon\/list\/[^\/]+$/) && method === 'GET') {
    const ilchonListMatch = path.match(/^\/ilchon\/list\/([^\/]+)$/);
    if (ilchonListMatch) {
      handleIlchonListGet(req, res, ilchonListMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/ilchon\/[0-9]+\/accept$/) && method === 'POST') {
    handleIlchonAcceptPost(req, res);
    handled = true;
  } else if (path.match(/^\/ilchon\/[0-9]+\/reject$/) && method === 'POST') {
    handleIlchonRejectPost(req, res);
    handled = true;
  } else if (path.match(/^\/profile\/edit\/[^\/]+$/) && method === 'POST') {
    const profileEditMatch = path.match(/^\/profile\/edit\/([^\/]+)$/);
    if (profileEditMatch) {
      handleProfileEditPost(req, res, profileEditMatch[1]);
      handled = true;
    }
  } else if (path.match(/^\/wave\/random\/[^\/]+$/) && method === 'GET') {
    const waveRandomMatch = path.match(/^\/wave\/random\/([^\/]+)$/);
    if (waveRandomMatch) {
      handleWaveRideRandomGet(req, res, waveRandomMatch[1]);
      handled = true;
    }
  }

  if (!handled) {
    sendResponse(res, 404, 'Not Found');
  }

  const durationMs = Date.now() - startTime;
  logRequest(method, path, res.statusCode || 200, durationMs);
});

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
