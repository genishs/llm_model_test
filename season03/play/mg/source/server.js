import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const PORT = parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = process.env.DATA_DIR || './data';
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
const PHOTO_DIR = join(DATA_DIR, 'photos');
if (!existsSync(PHOTO_DIR)) mkdirSync(PHOTO_DIR, { recursive: true });
const DB_PATH = join(DATA_DIR, 'db.sqlite');

const db = new DatabaseSync(DB_PATH);
initDB();

function initDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      password_hash BLOB NOT NULL,
      salt BLOB NOT NULL,
      nickname TEXT NOT NULL,
      mood TEXT NOT NULL,
      mood_text TEXT NOT NULL,
      profile_text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS visits (
      home_user_id TEXT NOT NULL,
      visitor_id TEXT,
      visit_date TEXT NOT NULL,
      PRIMARY KEY(home_user_id, visitor_id, visit_date)
    );
    CREATE TABLE IF NOT EXISTS guestbook (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      home_user_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      home_user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      home_user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      filename TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS board (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      home_user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS photo_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL,
      author_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(photo_id) REFERENCES photos(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS friendships (
      user_id TEXT NOT NULL,
      friend_id TEXT NOT NULL,
      nickname TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, friend_id)
    );
    CREATE TABLE IF NOT EXISTS ilchon_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id TEXT NOT NULL,
      to_user_id TEXT NOT NULL,
      message TEXT NOT NULL,
      from_name TEXT NOT NULL,
      to_name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(from_user_id, to_user_id)
    );
  `);
  // migrations
  try { db.exec(`ALTER TABLE users ADD COLUMN home_title TEXT`); } catch {}
  try { db.exec(`ALTER TABLE diary ADD COLUMN visibility TEXT`); } catch {}
  // set defaults
  db.exec(`UPDATE users SET home_title = nickname || '님의 미니홈피' WHERE home_title IS NULL OR home_title = ''`);
  db.exec(`UPDATE diary SET visibility = '전체' WHERE visibility IS NULL OR visibility = ''`);

  const count = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (count === 0) {
    const now = Date.now();
    const seed = [
      { id: 'minjun', nickname: '민준', mood: '행복', mood_text: '오늘도 좋은 하루' },
      { id: 'soyeon', nickname: '소연', mood: '설렘', mood_text: '주말이 기다려져' },
      { id: 'jiho', nickname: '지호', mood: '졸림', mood_text: '커피 한 잔 더' },
    ];
    const ins = db.prepare('INSERT INTO users(id,password_hash,salt,nickname,mood,mood_text,profile_text,created_at) VALUES(?,?,?,?,?,?,?,?)');
    for (const u of seed) {
      const salt = crypto.randomBytes(16);
      const hash = crypto.scryptSync('pass1234!', salt, 64);
      ins.run(u.id, hash, salt, u.nickname, u.mood, u.mood_text, '안녕하세요!', now);
    }
    // set home titles
    db.prepare('UPDATE users SET home_title = nickname || \'님의 미니홈피\' WHERE home_title IS NULL').run();
    const gb = db.prepare('INSERT INTO guestbook(home_user_id,author_id,content,created_at) VALUES(?,?,?,?)');
    const now2 = Date.now();
    gb.run('minjun','soyeon','민준아 생일 축하해!', now2-86400000*2);
    gb.run('minjun','soyeon','오늘 같이 점심 먹자', now2-86400000);
    // seed friendships
    const fr = db.prepare('INSERT OR IGNORE INTO friendships(user_id,friend_id,nickname,created_at) VALUES(?,?,?,?)');
    fr.run('minjun','soyeon','단짝', now);
    fr.run('soyeon','minjun','듬직이', now);
    // seed pending request
    const req = db.prepare('INSERT INTO ilchon_requests(from_user_id,to_user_id,message,from_name,to_name,created_at) VALUES(?,?,?,?,?,?)');
    req.run('jiho','minjun','일촌 해요!','형님','막내', now);
  }
}

function hashPassword(pw, salt) {
  return crypto.scryptSync(pw, salt, 64);
}

function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

function getSession(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)sid=([^;]+)/);
  if (!m) return null;
  const token = m[1];
  const row = db.prepare('SELECT user_id FROM sessions WHERE token = ?').get(token);
  return row ? row.user_id : null;
}

function setCookie(res, name, value, opts = {}) {
  const parts = [`${name}=${value}`];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.sameSite) parts.push(`SameSite=${opts.sameSite}`);
  if (opts.maxAge) parts.push(`Max-Age=${opts.maxAge}`);
  const existing = res.getHeader('Set-Cookie');
  if (existing) {
    if (Array.isArray(existing)) res.setHeader('Set-Cookie', [...existing, parts.join('; ')]);
    else res.setHeader('Set-Cookie', [existing, parts.join('; ')]);
  } else {
    res.setHeader('Set-Cookie', parts.join('; '));
  }
}

function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => data += chunk);
    req.on('end', () => {
      const ct = req.headers['content-type'] || '';
      if (ct.includes('application/json')) {
        try { resolve(JSON.parse(data)); } catch { resolve({}); }
      } else {
        const params = new URLSearchParams(data);
        const obj = {};
        for (const [k,v] of params) obj[k]=v;
        resolve(obj);
      }
    });
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function kstDate() {
  const now = new Date();
  const kst = new Date(now.toLocaleString('en-US',{timeZone:'Asia/Seoul'}));
  const y = kst.getFullYear();
  const m = String(kst.getMonth()+1).padStart(2,'0');
  const d = String(kst.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
function kstFormat(ts) {
  const d = new Date(ts);
  const kst = new Date(d.toLocaleString('en-US',{timeZone:'Asia/Seoul'}));
  return `${kst.getFullYear()}.${String(kst.getMonth()+1).padStart(2,'0')}.${String(kst.getDate()).padStart(2,'0')} ${String(kst.getHours()).padStart(2,'0')}:${String(kst.getMinutes()).padStart(2,'0')}`;
}

function logReq(req, status, ms) {
  const now = new Date().toISOString();
  console.log(`${now} ${req.method} ${req.url} ${status} ${ms}ms`);
}

const server = http.createServer(async (req, res) => {
  const start = Date.now();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  const method = req.method;

  // healthz
  if (path === '/healthz' && method === 'GET') {
    db.prepare('SELECT 1').get();
    res.writeHead(200, {'Content-Type':'text/plain'});
    res.end('ok');
    logReq(req,200,Date.now()-start);
    return;
  }

  const userId = getSession(req);

  // main page
  if (path === '/' && method === 'GET') {
    const html = await renderMain(userId);
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
    res.end(html);
    logReq(req,200,Date.now()-start);
    return;
  }

  // signup
  if (path === '/signup' && method === 'GET') {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
    res.end(signupPage());
    logReq(req,200,Date.now()-start);
    return;
  }
  if (path === '/signup' && method === 'POST') {
    const body = await parseBody(req);
    const {id, password, password2, nickname} = body;
    const err = validateSignup(id,password,password2,nickname);
    if (err) {
      res.writeHead(400, {'Content-Type':'application/json'});
      res.end(JSON.stringify({error: err}));
      logReq(req,400,Date.now()-start);
      return;
    }
    const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(id);
    if (exists) {
      res.writeHead(400, {'Content-Type':'application/json'});
      res.end(JSON.stringify({error:'이미 사용 중인 아이디입니다'}));
      logReq(req,400,Date.now()-start);
      return;
    }
    const salt = crypto.randomBytes(16);
    const hash = hashPassword(password, salt);
    const now = Date.now();
    db.prepare('INSERT INTO users(id,password_hash,salt,nickname,mood,mood_text,profile_text,created_at) VALUES(?,?,?,?,?,?,?,?)')
      .run(id, hash, salt, nickname, '평온', '', '안녕하세요!', now);
    // login
    const token = generateToken();
    db.prepare('INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)').run(token, id, now);
    setCookie(res,'sid',token,{httpOnly:true,sameSite:'Lax'});
    res.writeHead(302, {'Location':'/'});
    res.end();
    logReq(req,302,Date.now()-start);
    return;
  }

  // login
  if (path === '/login' && method === 'POST') {
    const body = await parseBody(req);
    const {id, password} = body;
    // constant time
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    const dummySalt = crypto.randomBytes(16);
    const dummyHash = crypto.scryptSync('x', dummySalt, 64);
    let ok = false;
    if (user) {
      const hash = hashPassword(password, user.salt);
      ok = crypto.timingSafeEqual(hash, user.password_hash);
    }
    if (!ok) {
      res.writeHead(401, {'Content-Type':'application/json'});
      res.end(JSON.stringify({error:'아이디 또는 비밀번호가 올바르지 않습니다'}));
      logReq(req,401,Date.now()-start);
      return;
    }
    const token = generateToken();
    const now = Date.now();
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    db.prepare('INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)').run(token, user.id, now);
    setCookie(res,'sid',token,{httpOnly:true,sameSite:'Lax'});
    res.writeHead(302, {'Location':'/'});
    res.end();
    logReq(req,302,Date.now()-start);
    return;
  }

  // logout
  if (path === '/logout' && method === 'POST') {
    const cookie = req.headers.cookie || '';
    const m = cookie.match(/(?:^|;\s*)sid=([^;]+)/);
    if (m) db.prepare('DELETE FROM sessions WHERE token = ?').run(m[1]);
    setCookie(res,'sid','',{httpOnly:true,sameSite:'Lax',maxAge:0});
    res.writeHead(302, {'Location':'/'});
    res.end();
    logReq(req,302,Date.now()-start);
    return;
  }

  // ilchon management
  if (path === '/ilchon' && method === 'GET') {
    if (!userId) { res.writeHead(302,{'Location':'/'}).end(); logReq(req,302,Date.now()-start); return; }
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const requests = db.prepare('SELECT r.id, r.message, r.from_name, r.to_name, u.nickname as from_nick, u.id as from_id FROM ilchon_requests r JOIN users u ON u.id = r.from_user_id WHERE r.to_user_id = ? ORDER BY r.created_at DESC').all(userId);
    const friends = db.prepare('SELECT f.friend_id, f.nickname, u.nickname as friend_nick FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?').all(userId);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>일촌 관리</title></head><body><h1>일촌 관리</h1><h2>받은 신청 (${requests.length})</h2>${requests.map(r=>`<div><b>${escapeHtml(r.from_nick)}</b> (${escapeHtml(r.from_id)}) 메시지: ${escapeHtml(r.message)} 일촌명: ${escapeHtml(r.from_name)}/${escapeHtml(r.to_name)} <button data-id="${r.id}" class="accept">수락</button><button data-id="${r.id}" class="reject">거절</button></div>`).join('')}<h2>일촌 목록</h2>${friends.map(f=>`<div>${escapeHtml(f.friend_nick)} (${escapeHtml(f.nickname)})</div>`).join('')}<script>
    document.querySelectorAll('.accept').forEach(b=>b.onclick=async()=>{await fetch('/ilchon/accept?id='+b.dataset.id,{method:'POST'});location.reload();});
    document.querySelectorAll('.reject').forEach(b=>b.onclick=async()=>{await fetch('/ilchon/reject?id='+b.dataset.id,{method:'POST'});location.reload();});
    </script></body></html>`;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
    logReq(req,200,Date.now()-start);
    return;
  }
  if (path === '/ilchon/accept' && method === 'POST') {
    if (!userId) { res.writeHead(401).end(); logReq(req,401,Date.now()-start); return; }
    const id = url.searchParams.get('id');
    const reqRow = db.prepare('SELECT * FROM ilchon_requests WHERE id = ? AND to_user_id = ?').get(id, userId);
    if (!reqRow) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
    const now = Date.now();
    db.prepare('INSERT OR IGNORE INTO friendships(user_id,friend_id,nickname,created_at) VALUES(?,?,?,?)').run(reqRow.to_user_id, reqRow.from_user_id, reqRow.to_name, now);
    db.prepare('INSERT OR IGNORE INTO friendships(user_id,friend_id,nickname,created_at) VALUES(?,?,?,?)').run(reqRow.from_user_id, reqRow.to_user_id, reqRow.from_name, now);
    db.prepare('DELETE FROM ilchon_requests WHERE id = ?').run(id);
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true}));
    logReq(req,200,Date.now()-start);
    return;
  }
  if (path === '/ilchon/reject' && method === 'POST') {
    if (!userId) { res.writeHead(401).end(); logReq(req,401,Date.now()-start); return; }
    const id = url.searchParams.get('id');
    const reqRow = db.prepare('SELECT * FROM ilchon_requests WHERE id = ? AND to_user_id = ?').get(id, userId);
    if (!reqRow) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
    db.prepare('DELETE FROM ilchon_requests WHERE id = ?').run(id);
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true}));
    logReq(req,200,Date.now()-start);
    return;
  }

  // random wave
  const randomMatch = path.match(/^\/hompy\/([^/]+)\/random$/);
  if (randomMatch && method === 'GET') {
    if (!userId) { res.writeHead(302,{'Location':'/'}).end(); logReq(req,302,Date.now()-start); return; }
    const targetId = randomMatch[1];
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!userRow) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
    const friends = db.prepare('SELECT friend_id FROM friendships WHERE user_id = ?').all(targetId);
    const friendIds = friends.map(f=>f.friend_id).filter(id=>id!==userId);
    if (friendIds.length===0) {
      res.writeHead(200,{'Content-Type':'text/plain'}).end('갈 곳이 없어요');
      logReq(req,200,Date.now()-start);
      return;
    }
    const pick = friendIds[Math.floor(Math.random()*friendIds.length)];
    res.writeHead(302,{'Location':`/hompy/${pick}?tab=home`});
    res.end();
    logReq(req,302,Date.now()-start);
    return;
  }

  // hompy
  if (path.startsWith('/hompy/')) {
    const parts = path.split('/').filter(Boolean);
    const targetId = parts[1];
    if (!targetId) { res.writeHead(404).end(); return; }
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!userRow) { res.writeHead(404).end('Not found'); logReq(req,404,Date.now()-start); return; }

    // visitor count
    if (userId !== targetId) {
      const today = kstDate();
      const exists = db.prepare('SELECT 1 FROM visits WHERE home_user_id=? AND visitor_id=? AND visit_date=?').get(targetId, userId, today);
      if (!exists) {
        db.prepare('INSERT INTO visits(home_user_id,visitor_id,visit_date) VALUES(?,?,?)').run(targetId, userId, today);
      }
    }

    const todayCount = db.prepare('SELECT COUNT(*) as c FROM visits WHERE home_user_id=? AND visit_date=?').get(targetId, kstDate()).c;
    const totalCount = db.prepare('SELECT COUNT(*) as c FROM visits WHERE home_user_id=?').get(targetId).c;

    const tab = url.searchParams.get('tab') || 'home';
    if (method === 'GET') {
      const html = await renderHompy(userRow, userId, tab, todayCount, totalCount, url);
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      res.end(html);
      logReq(req,200,Date.now()-start);
      return;
    }
    // POST handlers
    if (method === 'POST') {
      // guestbook
      if (path === `/hompy/${targetId}/guestbook`) {
        const body = await parseBody(req);
        const content = (body.content || '').trim();
        if (!content || content.length > 500) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'내용을 확인하세요'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        db.prepare('INSERT INTO guestbook(home_user_id,author_id,content,created_at) VALUES(?,?,?,?)')
          .run(targetId, userId, content, Date.now());
        res.writeHead(302, {'Location':`/hompy/${targetId}?tab=guestbook`});
        res.end();
        logReq(req,302,Date.now()-start);
        return;
      }
      // diary
      if (path === `/hompy/${targetId}/diary`) {
        if (userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const body = await parseBody(req);
        const title = (body.title || '').trim();
        const content = (body.content || '').trim();
        const date = (body.date || '').trim() || kstDate().replace(/-/g,'.');
        const visibility = (body.visibility || '전체').trim();
        if (!['전체','일촌','비공개'].includes(visibility)) visibility = '전체';
        if (!title || title.length<1 || title.length>50 || !content || content.length<1 || content.length>5000) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'다이어리 입력 오류'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        db.prepare('INSERT INTO diary(home_user_id,date,title,content,visibility,created_at) VALUES(?,?,?,?,?,?)')
          .run(targetId, date, title, content, visibility, Date.now());
        res.writeHead(302, {'Location':`/hompy/${targetId}?tab=diary`});
        res.end();
        logReq(req,302,Date.now()-start);
        return;
      }
      // board
      if (path === `/hompy/${targetId}/board`) {
        if (userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const body = await parseBody(req);
        const title = (body.title || '').trim();
        const content = (body.content || '').trim();
        if (!title || title.length<1 || title.length>50 || !content || content.length<1 || content.length>3000) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'게시판 입력 오류'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        db.prepare('INSERT INTO board(home_user_id,title,content,created_at) VALUES(?,?,?,?)')
          .run(targetId, title, content, Date.now());
        res.writeHead(302, {'Location':`/hompy/${targetId}?tab=board`});
        res.end();
        logReq(req,302,Date.now()-start);
        return;
      }
      // photo upload
      if (path === `/hompy/${targetId}/photo`) {
        if (userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const body = await parseBody(req);
        const title = (body.title || '').trim();
        const data = body.data || body.image;
        if (!title || title.length<1 || title.length>30 || !data) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'사진 입력 오류'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        let buffer;
        try {
          buffer = Buffer.from(data, 'base64');
        } catch {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'데이터 오류'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        if (buffer.length > 204800) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'파일 크기 초과'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        const sig = buffer.slice(0,8);
        const isPng = sig[0]===0x89 && sig[1]===0x50 && sig[2]===0x4E && sig[3]===0x47;
        const isJpeg = sig[0]===0xFF && sig[1]===0xD8 && sig[2]===0xFF;
        if (!isPng && !isJpeg) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'PNG/JPEG만 가능'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        const ext = isPng ? 'png' : 'jpg';
        const filename = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const filePath = join(PHOTO_DIR, filename);
        await writeFile(filePath, buffer);
        db.prepare('INSERT INTO photos(home_user_id,title,filename,created_at) VALUES(?,?,?,?)')
          .run(targetId, title, filename, Date.now());
        res.writeHead(302, {'Location':`/hompy/${targetId}?tab=photo`});
        res.end();
        logReq(req,302,Date.now()-start);
        return;
      }
      // photo comment
      const photoCommentMatch = path.match(new RegExp(`^/hompy/${targetId}/photo/(\\d+)/comment$`));
      if (photoCommentMatch) {
        if (!userId) { res.writeHead(401).end(); logReq(req,401,Date.now()-start); return; }
        const photoId = photoCommentMatch[1];
        const photo = db.prepare('SELECT * FROM photos WHERE id=? AND home_user_id=?').get(photoId, targetId);
        if (!photo) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
        const body = await parseBody(req);
        const content = (body.content || '').trim();
        if (!content || content.length<1 || content.length>100) {
          res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'댓글 입력 오류'}));
          logReq(req,400,Date.now()-start);
          return;
        }
        db.prepare('INSERT INTO photo_comments(photo_id,author_id,content,created_at) VALUES(?,?,?,?)')
          .run(photoId, userId, content, Date.now());
        res.writeHead(302, {'Location':`/hompy/${targetId}?tab=photo&photoId=${photoId}`});
        res.end();
        logReq(req,302,Date.now()-start);
        return;
      }
      // ilchon request
      if (path === `/hompy/${targetId}/ilchon/request`) {
        if (!userId || userId === targetId) { res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'신청 불가'})); logReq(req,400,Date.now()-start); return; }
        const body = await parseBody(req);
        const message = (body.message || '').trim();
        const fromName = (body.fromName || '').trim();
        const toName = (body.toName || '').trim();
        if (!fromName || fromName.length<1 || fromName.length>10 || !toName || toName.length<1 || toName.length>10 || message.length>100) {
          res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'입력 오류'})); logReq(req,400,Date.now()-start); return;
        }
        // check existing friendship
        const existingFriend = db.prepare('SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?').get(userId, targetId);
        if (existingFriend) { res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'이미 일촌'})); logReq(req,400,Date.now()-start); return; }
        const pending = db.prepare('SELECT 1 FROM ilchon_requests WHERE (from_user_id=? AND to_user_id=?) OR (from_user_id=? AND to_user_id=?)').get(userId,targetId,targetId,userId);
        if (pending) { res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'신청 중'})); logReq(req,400,Date.now()-start); return; }
        try {
          db.prepare('INSERT INTO ilchon_requests(from_user_id,to_user_id,message,from_name,to_name,created_at) VALUES(?,?,?,?,?,?)')
            .run(userId,targetId,message,fromName,toName,Date.now());
        } catch(e) {
          res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'신청 불가'})); logReq(req,400,Date.now()-start); return;
        }
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true}));
        logReq(req,200,Date.now()-start);
        return;
      }
      // profile edit
      if (path === `/hompy/${targetId}/profile`) {
        if (!userId || userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const body = await parseBody(req);
        const homeTitle = (body.homeTitle || '').trim();
        const mood = (body.mood || '').trim();
        const profileText = (body.profileText || '');
        if (!homeTitle || homeTitle.length<1 || homeTitle.length>20) { res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'제목 오류'})); logReq(req,400,Date.now()-start); return; }
        const moods = ['행복','즐거움','평온','설렘','졸림','우울','슬픔','화남'];
        if (!moods.includes(mood)) { res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'기분 오류'})); logReq(req,400,Date.now()-start); return; }
        if (profileText.length>200) { res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:'프로필 글 길이 초과'})); logReq(req,400,Date.now()-start); return; }
        db.prepare('UPDATE users SET home_title=?, mood=?, profile_text=? WHERE id=?').run(homeTitle, mood, profileText, targetId);
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true}));
        logReq(req,200,Date.now()-start);
        return;
      }
    }
    // DELETE handlers
    if (method === 'DELETE') {
      // diary
      const diaryMatch = path.match(new RegExp(`^/hompy/${targetId}/diary/(\\d+)$`));
      if (diaryMatch) {
        if (userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const did = diaryMatch[1];
        db.prepare('DELETE FROM diary WHERE id=? AND home_user_id=?').run(did, targetId);
        res.writeHead(204).end();
        logReq(req,204,Date.now()-start);
        return;
      }
      // board
      const boardMatch = path.match(new RegExp(`^/hompy/${targetId}/board/(\\d+)$`));
      if (boardMatch) {
        if (userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const bid = boardMatch[1];
        db.prepare('DELETE FROM board WHERE id=? AND home_user_id=?').run(bid, targetId);
        res.writeHead(204).end();
        logReq(req,204,Date.now()-start);
        return;
      }
      // photo
      const photoMatch = path.match(new RegExp(`^/hompy/${targetId}/photo/(\\d+)$`));
      if (photoMatch) {
        if (userId !== targetId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        const pid = photoMatch[1];
        const photo = db.prepare('SELECT * FROM photos WHERE id=? AND home_user_id=?').get(pid, targetId);
        if (photo) {
          try { const fp = join(PHOTO_DIR, photo.filename); await import('node:fs/promises').then(m=>m.unlink(fp).catch(()=>{})); } catch {}
          db.prepare('DELETE FROM photos WHERE id=?').run(pid);
        }
        res.writeHead(204).end();
        logReq(req,204,Date.now()-start);
        return;
      }
      // photo comment
      const commentMatch = path.match(new RegExp(`^/hompy/${targetId}/photo/(\\d+)/comment/(\\d+)$`));
      if (commentMatch) {
        const pid = commentMatch[1];
        const cid = commentMatch[2];
        const photo = db.prepare('SELECT * FROM photos WHERE id=? AND home_user_id=?').get(pid, targetId);
        if (!photo) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
        const comment = db.prepare('SELECT * FROM photo_comments WHERE id=? AND photo_id=?').get(cid, pid);
        if (!comment) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
        if (comment.author_id !== userId && targetId !== userId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
        db.prepare('DELETE FROM photo_comments WHERE id=?').run(cid);
        res.writeHead(204).end();
        logReq(req,204,Date.now()-start);
        return;
      }
    }
  }

  // serve photo file
  if (method === 'GET' && path.startsWith('/photo/')) {
    const pid = path.split('/')[2];
    if (!pid) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
    const photo = db.prepare('SELECT * FROM photos WHERE id=?').get(pid);
    if (!photo) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
    const fp = join(PHOTO_DIR, photo.filename);
    try {
      const data = await readFile(fp);
      const ct = photo.filename.endsWith('.png') ? 'image/png' : 'image/jpeg';
      res.writeHead(200, {'Content-Type': ct});
      res.end(data);
      logReq(req,200,Date.now()-start);
    } catch {
      res.writeHead(404).end();
      logReq(req,404,Date.now()-start);
    }
    return;
  }

  // guestbook delete
  if (method === 'DELETE' && path.startsWith('/hompy/') && path.includes('/guestbook/')) {
    const parts = path.split('/');
    const targetId = parts[2];
    const gid = parts[4];
    const userId = getSession(req);
    if (!userId) { res.writeHead(401).end(); logReq(req,401,Date.now()-start); return; }
    const entry = db.prepare('SELECT * FROM guestbook WHERE id=? AND home_user_id=?').get(gid, targetId);
    if (!entry) { res.writeHead(404).end(); logReq(req,404,Date.now()-start); return; }
    if (entry.author_id !== userId && targetId !== userId) { res.writeHead(403).end(); logReq(req,403,Date.now()-start); return; }
    db.prepare('DELETE FROM guestbook WHERE id=?').run(gid);
    res.writeHead(204).end();
    logReq(req,204,Date.now()-start);
    return;
  }

  res.writeHead(404, {'Content-Type':'text/plain'}).end('Not found');
  logReq(req,404,Date.now()-start);
});

server.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);
});

function validateSignup(id,password,password2,nickname) {
  if (!/^[a-z0-9_]{4,16}$/.test(id)) return '아이디 형식이 올바르지 않습니다';
  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return '비밀번호 형식이 올바르지 않습니다';
  if (password !== password2) return '비밀번호가 일치하지 않습니다';
  if (nickname.length < 2 || nickname.length > 10) return '닉네임 형식이 올바르지 않습니다';
  return null;
}

async function renderMain(userId) {
  const user = userId ? db.prepare('SELECT nickname FROM users WHERE id=?').get(userId) : null;
  return `<!doctype html><html><head><meta charset="utf-8"><title>짭이월드</title><style>
body{font-family:'Malgun Gothic','Dotum',sans-serif;background:#e6f2ff;margin:0;padding:40px;text-align:center}
.box{background:#fff;border:1px solid #aaa;border-radius:8px;display:inline-block;padding:30px}
input{margin:5px}
a{color:#333}
</style></head><body><div class="box"><h1>짭이월드</h1>
${user?`<p>${escapeHtml(user.nickname)}님 안녕하세요</p><p><a href="/hompy/${userId}?tab=home" target="_blank">내 미니홈피 열기</a></p><form method="post" action="/logout"><button>로그아웃</button></form>`:
`<form method="post" action="/login"><p><input name="id" placeholder="아이디"><br><input name="password" type="password" placeholder="비밀번호"></p><button>로그인</button></form><p><a href="/signup">회원가입</a></p>`}
</div></body></html>`;
}

function signupPage() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>회원가입</title></head><body><h1>회원가입</h1><form method="post"><p>아이디<input name="id"></p><p>비밀번호<input name="password" type="password"></p><p>비밀번호 확인<input name="password2" type="password"></p><p>닉네임<input name="nickname"></p><button>가입</button></form></body></html>`;
}

async function renderHompy(userRow, viewerId, tab, todayCount, totalCount, urlObj) {
  const nickname = escapeHtml(userRow.nickname);
  const mood = escapeHtml(userRow.mood);
  const moodText = escapeHtml(userRow.mood_text);
  const profile = escapeHtml(userRow.profile_text).replace(/\n/g,'<br>');
  const homeTitle = escapeHtml(userRow.home_title || `${nickname}님의 미니홈피`);
  const title = homeTitle;
  const tabLinks = ['home','profile','diary','photo','guestbook','board'].map(t=>`<a href="?tab=${t}" class="${t===tab?'on':''}">${t==='home'?'홈':t==='profile'?'프로필':t==='diary'?'다이어리':t==='photo'?'사진첩':t==='guestbook'?'방명록':'게시판'}</a>`).join('');
  let mainContent='';
  const isOwner = viewerId===userRow.id;
  const isFriend = !isOwner && db.prepare('SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?').get(userRow.id, viewerId) ? true : false;
  if (tab==='home') {
    const diaryAll = db.prepare('SELECT id,title,created_at,visibility FROM diary WHERE home_user_id=? ORDER BY created_at DESC').all(userRow.id);
    const diaryRows = diaryAll.filter(r=> isOwner || r.visibility==='전체' || (isFriend && r.visibility==='일촌')).slice(0,3);
    const photoRows = db.prepare('SELECT id,title,created_at FROM photos WHERE home_user_id=? ORDER BY created_at DESC LIMIT 3').all(userRow.id);
    const boardRows = db.prepare('SELECT id,title,created_at FROM board WHERE home_user_id=? ORDER BY created_at DESC LIMIT 3').all(userRow.id);
    const guestRows = db.prepare('SELECT g.id,g.content,g.created_at,u.nickname as author FROM guestbook g JOIN users u ON g.author_id=u.id WHERE g.home_user_id=? ORDER BY g.created_at DESC LIMIT 3').all(userRow.id);
    const section = (name,rows,link)=>`<div class="box"><h4>${name}</h4>${rows.length?rows.map(r=>`<div><a href="/hompy/${userRow.id}?tab=${link}&${link}Id=${r.id}">${escapeHtml(r.title||r.content.slice(0,20))}</a><br><small>${kstFormat(r.created_at)}</small></div>`).join(''):'<div>새 글이 없습니다</div>'}</div>`;
    mainContent = `<div class="grid4">${section('다이어리',diaryRows,'diary')}${section('사진첩',photoRows.map(r=>({...r,title:r.title})),'photo')}${section('게시판',boardRows,'board')}${section('방명록',guestRows.map(r=>({...r,title:r.content.slice(0,20)})),'guestbook')}</div>`;
  } else if (tab==='profile') {
    const created = kstFormat(userRow.created_at).split(' ')[0];
    const editForm = isOwner ? `<form id="profileEdit"><p>홈피 제목<input name="homeTitle" maxlength="20" value="${escapeHtml(userRow.home_title||'')}" required></p><p>기분<select name="mood">${['행복','즐거움','평온','설렘','졸림','우울','슬픔','화남'].map(m=>`<option ${m===userRow.mood?'selected':''}>${m}</option>`).join('')}</select></p><p>프로필 글<br><textarea name="profileText" maxlength="200">${escapeHtml(userRow.profile_text||'')}</textarea></p><button type="submit">저장</button></form>` : '';
    mainContent = `<div class="profile"><h2>${nickname}</h2><p>ID: ${escapeHtml(userRow.id)}</p><p>가입일: ${created}</p><p>오늘의 기분: ${mood} ${moodText}</p><p>${profile}</p>${editForm}</div>`;
  } else if (tab==='guestbook') {
    const all = db.prepare('SELECT g.id,g.content,g.created_at,u.nickname as author,u.id as author_id FROM guestbook g JOIN users u ON g.author_id=u.id WHERE g.home_user_id=? ORDER BY g.created_at DESC').all(userRow.id);
    const canDelete = (authorId)=> authorId===viewerId || viewerId===userRow.id;
    const entriesHtml = all.map((r,i)=>`<div class="entry" data-id="${r.id}"><div class="meta">#${all.length-i} <a href="/hompy/${r.author_id}?tab=home" target="_blank">${escapeHtml(r.author)}</a> ${kstFormat(r.created_at)}</div><div class="content">${escapeHtml(r.content).replace(/\n/g,'<br>')}</div>${canDelete(r.author_id)?`<button class="del">삭제</button>`:''}</div>`).join('');
    mainContent = `<div class="gb-form"><textarea id="gbContent" maxlength="500"></textarea><div id="cnt">0/500</div><button id="gbSubmit">확인</button></div><div id="gbList">${entriesHtml}</div>`;
  } else if (tab==='diary') {
    const diaryId = urlObj?.searchParams.get('diaryId');
    if (diaryId) {
      const d = db.prepare('SELECT * FROM diary WHERE id=? AND home_user_id=?').get(diaryId, userRow.id);
      if (!d || (!isOwner && !(d.visibility==='전체' || (isFriend && d.visibility==='일촌')))) {
        res.writeHead(404, {'Content-Type':'text/plain'}).end('Not found');
        logReq(req,404,Date.now()-start);
        return;
      }
      mainContent = `<div><h3>${escapeHtml(d.title)}</h3><small>${d.date} ${kstFormat(d.created_at)} ${d.visibility!== '전체' ? '('+escapeHtml(d.visibility)+')' : ''}</small><div>${escapeHtml(d.content).replace(/\n/g,'<br>')}</div>${isOwner?`<button id="delDiary">삭제</button>`:''}</div>`;
    } else {
      const all = db.prepare('SELECT * FROM diary WHERE home_user_id=? ORDER BY created_at DESC').all(userRow.id);
      const rows = all.filter(r=> isOwner || r.visibility==='전체' || (isFriend && r.visibility==='일촌')).slice(0,20);
      const list = rows.map(r=>`<div class="entry"><a href="?tab=diary&diaryId=${r.id}">${escapeHtml(r.title)}</a> <small>${r.date}</small> <small>${escapeHtml(r.visibility)}</small> ${isOwner?`<button class="delDiary" data-id="${r.id}">삭제</button>`:''}</div>`).join('') || '<div>새 글이 없습니다</div>';
      const form = isOwner?`<form id="diaryForm"><p>날짜<input name="date" value="${kstDate().replace(/-/g,'.')}"></p><p>제목<input name="title" maxlength="50"></p><p><textarea name="content" maxlength="5000"></textarea></p><p>공개 범위<select name="visibility"><option>전체</option><option>일촌</option><option>비공개</option></select></p><button>작성</button></form>`:''; 
      mainContent = form+list;
    }
  } else if (tab==='board') {
    const boardId = urlObj?.searchParams.get('boardId');
    if (boardId) {
      const b = db.prepare('SELECT * FROM board WHERE id=? AND home_user_id=?').get(boardId, userRow.id);
      if (b) {
        mainContent = `<div><h3>${escapeHtml(b.title)}</h3><small>${kstFormat(b.created_at)}</small><div>${escapeHtml(b.content).replace(/\n/g,'<br>')}</div>${isOwner?`<button id="delBoard">삭제</button>`:''}</div>`;
      } else mainContent = `<div>없음</div>`;
    } else {
      const rows = db.prepare('SELECT * FROM board WHERE home_user_id=? ORDER BY created_at DESC LIMIT 20').all(userRow.id);
      const list = rows.map(r=>`<div class="entry"><a href="?tab=board&boardId=${r.id}">${escapeHtml(r.title)}</a> <small>${kstFormat(r.created_at)}</small> ${isOwner?`<button class="delBoard" data-id="${r.id}">삭제</button>`:''}</div>`).join('') || '<div>새 글이 없습니다</div>';
      const form = isOwner?`<form id="boardForm"><p>제목<input name="title" maxlength="50"></p><p><textarea name="content" maxlength="3000"></textarea></p><button>작성</button></form>`:''; 
      mainContent = form+list;
    }
  } else if (tab==='photo') {
    const photoId = urlObj?.searchParams.get('photoId');
    if (photoId) {
      const p = db.prepare('SELECT * FROM photos WHERE id=? AND home_user_id=?').get(photoId, userRow.id);
      if (!p) { mainContent = '<div>없음</div>'; }
      else {
        const comments = db.prepare('SELECT c.id,c.content,c.created_at,u.nickname as author,u.id as author_id FROM photo_comments c JOIN users u ON c.author_id=u.id WHERE c.photo_id=? ORDER BY c.created_at ASC').all(photoId);
        const canDelComment = (authorId)=> authorId===viewerId || viewerId===userRow.id;
        const commentHtml = comments.map(c=>`<div class="entry"><a href="/hompy/${c.author_id}?tab=home" target="_blank">${escapeHtml(c.author)}</a> ${kstFormat(c.created_at)}<br>${escapeHtml(c.content)}${canDelComment(c.author_id)?`<button class="delComment" data-id="${c.id}">삭제</button>`:''}</div>`).join('');
        const commentForm = `<form id="commentForm"><p><input name="content" maxlength="100" placeholder="댓글"></p><button>확인</button></form>`;
        mainContent = `<div><img src="/photo/${p.id}" style="max-width:100%"><h3>${escapeHtml(p.title)}</h3><small>${kstFormat(p.created_at)}</small>${isOwner?`<button id="delPhoto">삭제</button>`:''}<hr>${commentHtml}${commentForm}</div>`;
      }
    } else {
      const rows = db.prepare('SELECT p.*, COUNT(c.id) as cnt FROM photos p LEFT JOIN photo_comments c ON c.photo_id=p.id WHERE p.home_user_id=? GROUP BY p.id ORDER BY p.created_at DESC LIMIT 30').all(userRow.id);
      const grid = rows.map(r=>`<div class="photo"><a href="?tab=photo&photoId=${r.id}"><img src="/photo/${r.id}" style="width:100%;height:120px;object-fit:cover"><div>${escapeHtml(r.title)} [${r.cnt}]<br><small>${kstFormat(r.created_at)}</small></div></a></div>`).join('') || '<div>새 글이 없습니다</div>';
      const form = isOwner?`<div id="photoUpload"><p>제목<input id="photoTitle"></p><p><input type="file" id="photoFile" accept="image/png,image/jpeg"></p><button id="photoSubmit">업로드</button></div>`:''; 
      mainContent = form+`<div class="photoGrid">${grid}</div>`;
    }
  } else {
    mainContent = `<div>준비 중입니다</div>`;
  }
  const friendsList = db.prepare('SELECT f.friend_id, f.nickname, u.nickname as friend_nick FROM friendships f JOIN users u ON u.id=f.friend_id WHERE f.user_id=?').all(userRow.id);
  const waveOptions = '<option value="">일촌 파도타기</option>' + friendsList.map(f=>`<option value="/hompy/${f.friend_id}?tab=home">${escapeHtml(f.friend_nick)}(${escapeHtml(f.nickname)})</option>`).join('') + '<option value="/hompy/'+userRow.id+'/random">랜덤</option>';
  const ilchonBtn = (!isOwner && viewerId) ? `<button id="ilchonBtn">일촌</button>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>
body{margin:0;background:#cfe8ff;font-family:'Malgun Gothic','Dotum',sans-serif}
.wrap{width:900px;margin:40px auto;background:#fff;border:1px solid #999;border-radius:8px;overflow:hidden}
.top{height:44px;line-height:44px;padding:0 12px;background:#f0f0f0;border-bottom:1px solid #ccc;display:flex;justify-content:space-between}
.left{width:190px;float:left;padding:12px;border-right:1px dotted #ccc}
.center{width:600px;float:left;padding:12px;min-height:520px}
.right{width:70px;float:left;text-align:center}
.clear{clear:both}
a{color:#000;text-decoration:none}
a.on{font-weight:bold}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.grid4{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:10px}
.box{border:1px dotted #ccc;padding:6px}
.gb-form textarea{width:100%;height:80px}
.entry{border-top:1px dotted #ccc;padding:6px 0}
.photoGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
</style></head><body><div class="wrap"><div class="top"><div>TODAY ${todayCount.toLocaleString('ko-KR')} | TOTAL ${totalCount.toLocaleString('ko-KR')}</div><div>${title}</div></div><div class="left"><div style="width:160px;height:160px;border:1px solid #999;margin:auto;background:#eee"></div><p>TODAY IS ${mood} · ${moodText}</p><p>${profile}</p><p>${nickname}</p>${ilchonBtn}<select id="waveSelect">${waveOptions}</select></div><div class="center">${mainContent}</div><div class="right">${tabLinks}</div><div class="clear"></div></div><script>
${tab==='guestbook'?`
const ta=document.getElementById('gbContent');
const cnt=document.getElementById('cnt');
ta.addEventListener('input',()=>cnt.textContent=ta.value.length+'/500');
document.getElementById('gbSubmit').onclick=async()=>{
  const content=ta.value.trim();
  if(!content||content.length>500){alert('내용 확인');return;}
  await fetch('/hompy/${userRow.id}/guestbook',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'content='+encodeURIComponent(content)});
  location.reload();
};
document.querySelectorAll('.del').forEach(b=>b.onclick=async(e)=>{
  if(!confirm('삭제할까요?'))return;
  const id=e.target.closest('.entry').dataset.id;
  await fetch('/hompy/${userRow.id}/guestbook/'+id,{method:'DELETE'});
  location.reload();
});
`:''}
${tab==='diary' && !urlObj?.searchParams.get('diaryId')?`
document.getElementById('diaryForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const fd=new FormData(e.target);
  const params=new URLSearchParams(fd).toString();
  const res=await fetch('/hompy/${userRow.id}/diary',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params});
  if(res.ok) location.reload(); else alert('오류');
});
document.querySelectorAll('.delDiary').forEach(b=>b.onclick=async()=>{
  if(!confirm('삭제할까요?'))return;
  await fetch('/hompy/${userRow.id}/diary/'+b.dataset.id,{method:'DELETE'});
  location.reload();
});
`:''}
${tab==='diary' && urlObj?.searchParams.get('diaryId') && isOwner?`
document.getElementById('delDiary')?.addEventListener('click',async()=>{
  if(!confirm('삭제할까요?'))return;
  const url=new URL(location.href);
  const id=url.searchParams.get('diaryId');
  await fetch('/hompy/${userRow.id}/diary/'+id,{method:'DELETE'});
  location.href='/hompy/${userRow.id}?tab=diary';
});
`:''}
${tab==='board' && !urlObj?.searchParams.get('boardId')?`
document.getElementById('boardForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const fd=new FormData(e.target);
  const params=new URLSearchParams(fd).toString();
  const res=await fetch('/hompy/${userRow.id}/board',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params});
  if(res.ok) location.reload(); else alert('오류');
});
document.querySelectorAll('.delBoard').forEach(b=>b.onclick=async()=>{
  if(!confirm('삭제할까요?'))return;
  await fetch('/hompy/${userRow.id}/board/'+b.dataset.id,{method:'DELETE'});
  location.reload();
});
`:''}
${tab==='board' && urlObj?.searchParams.get('boardId') && isOwner?`
document.getElementById('delBoard')?.addEventListener('click',async()=>{
  if(!confirm('삭제할까요?'))return;
  const url=new URL(location.href);
  const id=url.searchParams.get('boardId');
  await fetch('/hompy/${userRow.id}/board/'+id,{method:'DELETE'});
  location.href='/hompy/${userRow.id}?tab=board';
});
`:''}
${tab==='photo' && !urlObj?.searchParams.get('photoId') && isOwner?`
document.getElementById('photoSubmit')?.addEventListener('click',async()=>{
  const title=document.getElementById('photoTitle').value.trim();
  const file=document.getElementById('photoFile').files[0];
  if(!title||!file){alert('입력 오류');return;}
  const data=await file.arrayBuffer().then(buf=>Buffer.from(buf).toString('base64'));
  const res=await fetch('/hompy/${userRow.id}/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,data})});
  if(res.ok) location.reload(); else alert('업로드 실패');
});
`:''}
${tab==='photo' && urlObj?.searchParams.get('photoId')?`
document.getElementById('delPhoto')?.addEventListener('click',async()=>{
  if(!confirm('삭제할까요?'))return;
  const url=new URL(location.href);
  const id=url.searchParams.get('photoId');
  await fetch('/hompy/${userRow.id}/photo/'+id,{method:'DELETE'});
  location.href='/hompy/${userRow.id}?tab=photo';
});
document.getElementById('commentForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const fd=new FormData(e.target);
  const content=fd.get('content').trim();
  if(!content||content.length>100){alert('댓글 오류');return;}
  const url=new URL(location.href);
  const pid=url.searchParams.get('photoId');
  await fetch('/hompy/${userRow.id}/photo/'+pid+'/comment',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'content='+encodeURIComponent(content)});
  location.reload();
});
document.querySelectorAll('.delComment').forEach(b=>b.onclick=async()=>{
  if(!confirm('삭제할까요?'))return;
  const url=new URL(location.href);
  const pid=url.searchParams.get('photoId');
  const cid=b.dataset.id;
  await fetch('/hompy/${userRow.id}/photo/'+pid+'/comment/'+cid,{method:'DELETE'});
  location.reload();
});
`:''}
document.getElementById('waveSelect')?.addEventListener('change', e=>{
  const v=e.target.value;
  if(v){location.href=v;}
});
document.getElementById('ilchonBtn')?.addEventListener('click', async ()=>{
  const msg=prompt('메시지');
  if(msg===null) return;
  const fromName=prompt('일촌 이름(내가 부를 이름)');
  if(fromName===null) return;
  const toName=prompt('일촌 이름(상대에게 부를 이름)');
  if(toName===null) return;
  await fetch('/hompy/${userRow.id}/ilchon/request',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'message='+encodeURIComponent(msg)+'&fromName='+encodeURIComponent(fromName)+'&toName='+encodeURIComponent(toName)});
  alert('신청 완료');
});
document.getElementById('profileEdit')?.addEventListener('submit', async e=>{
  e.preventDefault();
  const fd=new FormData(e.target);
  const params=new URLSearchParams(fd).toString();
  await fetch('/hompy/${userRow.id}/profile',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params});
  location.reload();
});
</script></body></html>`;
}
