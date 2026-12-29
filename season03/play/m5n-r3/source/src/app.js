import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { clearSessionCookie, createSession, destroyPresentedSession, getSessionUser } from './auth.js';
import { transaction } from './database.js';
import { dummyCredentials, hashPassword, verifyPassword } from './security.js';
import { koreaDateKey } from './time.js';
import { renderMain, renderSignup } from './views/main.js';
import { renderHompy } from './views/hompy.js';
import { renderIlchon } from './views/ilchon.js';
import { renderEditor } from './views/editor.js';
import {
  miniroomCatalog, createDefaultRoom, getMiniroom, recordMiniroomVisit, validateMiniroomPayload,
} from './miniroom.js';

const allowedTabs = new Set(['home', 'profile', 'diary', 'photo', 'guestbook', 'board']);
const pageSize = 10;
const maxBodyBytes = 256 * 1024;
const maxUploadBytes = 320 * 1024;
const maxPhotoBytes = 204800;
const loginError = '아이디 또는 비밀번호가 올바르지 않습니다';
const loginLockedError = '로그인 실패가 5회 누적되어 5분간 잠겼습니다. 잠시 후 다시 시도해 주세요.';
const loginRateError = '로그인 시도가 너무 많습니다. 1분 후 다시 시도해 주세요.';
const moods = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
const diaryVisibilities = new Set(['전체', '일촌', '비공개']);

function sendHtml(res, status, html) {
  const body = Buffer.from(html);
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Length', body.length);
  res.end(body);
}

function sendText(res, status, text) {
  const body = Buffer.from(text);
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Length', body.length);
  res.end(body);
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', body.length);
  res.end(body);
}

function sendBuffer(res, content, contentType) {
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', content.length);
  res.end(content);
}

function redirect(res, location, status = 303) {
  res.statusCode = status;
  res.setHeader('Location', location);
  res.setHeader('Content-Length', '0');
  res.end();
}

function requestError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function readBody(req, limit = maxBodyBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        reject(requestError(413, '요청이 너무 큽니다.'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

async function readForm(req) {
  return new URLSearchParams((await readBody(req)).toString('utf8'));
}

async function readJsonBody(req) {
  const body = await readBody(req, 64 * 1024);
  const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
  if (!contentType.includes('application/json')) throw requestError(400, 'JSON 본문이 필요합니다.');
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw requestError(400, 'JSON 본문이 올바르지 않습니다.');
  }
}

function parseMultipart(body, contentType) {
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) throw requestError(400, '업로드 형식이 올바르지 않습니다.');
  const boundary = boundaryMatch[1] ?? boundaryMatch[2];
  const delimiter = Buffer.from(`--${boundary}`);
  const fields = new Map();
  const files = new Map();
  let position = body.indexOf(delimiter);
  while (position >= 0) {
    position += delimiter.length;
    if (body.subarray(position, position + 2).toString() === '--') break;
    if (body.subarray(position, position + 2).toString() === '\r\n') position += 2;
    const next = body.indexOf(delimiter, position);
    if (next < 0) throw requestError(400, '업로드 형식이 올바르지 않습니다.');
    let part = body.subarray(position, next);
    if (part.subarray(-2).toString() === '\r\n') part = part.subarray(0, part.length - 2);
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd < 0) throw requestError(400, '업로드 형식이 올바르지 않습니다.');
    const headers = part.subarray(0, headerEnd).toString('latin1');
    const content = part.subarray(headerEnd + 4);
    const disposition = headers.match(/content-disposition:\s*form-data;([^\r\n]*)/i)?.[1] ?? '';
    const name = disposition.match(/(?:^|;)\s*name="([^"]*)"/i)?.[1];
    const filename = disposition.match(/(?:^|;)\s*filename="([^"]*)"/i)?.[1];
    if (name) {
      if (filename !== undefined) files.set(name, { filename, data: content });
      else fields.set(name, content.toString('utf8'));
    }
    position = next;
  }
  return { fields, files };
}

function decodeBase64(value) {
  if (typeof value !== 'string') throw requestError(400, '파일 데이터가 올바르지 않습니다.');
  const encoded = value.replace(/^data:[^;]+;base64,/i, '').replace(/\s/g, '');
  if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 === 1) {
    throw requestError(400, '파일 데이터가 올바르지 않습니다.');
  }
  const data = Buffer.from(encoded, 'base64');
  if (!data.length || data.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) {
    throw requestError(400, '파일 데이터가 올바르지 않습니다.');
  }
  return data;
}

async function readUpload(req) {
  const contentType = req.headers['content-type'] ?? '';
  const body = await readBody(req, maxUploadBytes);
  if (contentType.toLowerCase().includes('multipart/form-data')) {
    const { fields, files } = parseMultipart(body, contentType);
    return { title: fields.get('title') ?? '', file: files.get('file') };
  }
  if (contentType.toLowerCase().includes('application/json')) {
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8'));
    } catch {
      throw requestError(400, '업로드 형식이 올바르지 않습니다.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw requestError(400, '업로드 형식이 올바르지 않습니다.');
    }
    return {
      title: typeof payload.title === 'string' ? payload.title : '',
      file: { data: decodeBase64(payload.data ?? payload.base64 ?? '') },
    };
  }
  throw requestError(415, '업로드 형식이 올바르지 않습니다.');
}

function photoType(data) {
  if (!data || data.length === 0) return { error: '사진 파일을 선택해 주세요.' };
  if (data.length > maxPhotoBytes) return { error: '사진은 200KB 이하로 올릴 수 있습니다.' };
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (data.subarray(0, 8).equals(png)) return { mime: 'image/png', extension: 'png' };
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { mime: 'image/jpeg', extension: 'jpg' };
  }
  return { error: 'PNG 또는 JPEG 파일만 올릴 수 있습니다.' };
}

function decodeId(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

function detailId(value) {
  if (!/^\d+$/.test(value ?? '')) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getOwner(db, id) {
  return db.prepare(`
    SELECT id, nickname, mood, mood_message, profile_text, title, total_visits, created_at
    FROM users WHERE id = ?
  `).get(id) ?? null;
}

function pairKey(firstId, secondId) {
  return [firstId, secondId].sort()[0] === firstId ? `${firstId}|${secondId}` : `${secondId}|${firstId}`;
}

function areFriends(db, firstId, secondId) {
  if (!firstId || !secondId || firstId === secondId) return false;
  const [low, high] = [firstId, secondId].sort();
  return Boolean(db.prepare('SELECT 1 FROM ilchon_friends WHERE user_low = ? AND user_high = ?').get(low, high));
}

function listFriends(db, ownerId) {
  return db.prepare(`
    SELECT u.id, u.nickname, u.title,
           CASE WHEN f.user_low = ? THEN f.low_calls_high ELSE f.high_calls_low END AS call_name,
           f.created_at
    FROM ilchon_friends f
    JOIN users u ON u.id = CASE WHEN f.user_low = ? THEN f.user_high ELSE f.user_low END
    WHERE f.user_low = ? OR f.user_high = ?
    ORDER BY u.nickname, u.id
  `).all(ownerId, ownerId, ownerId, ownerId);
}

function pendingBetween(db, firstId, secondId) {
  return db.prepare(`
    SELECT * FROM ilchon_requests WHERE pair_key = ? AND status = 'pending'
  `).get(pairKey(firstId, secondId)) ?? null;
}

function incomingCount(db, userId) {
  if (!userId) return 0;
  return Number(db.prepare("SELECT COUNT(*) AS count FROM ilchon_requests WHERE recipient_id = ? AND status = 'pending'").get(userId).count);
}

function canViewDiary(access, visibility) {
  if (access === 'owner' || visibility === '전체') return true;
  return access === 'friends' && visibility === '일촌';
}

function getHompyData(db, ownerId, searchParams, currentUser) {
  const owner = getOwner(db, ownerId);
  if (!owner) return { owner: null };
  const requestedTab = searchParams.get('tab') ?? 'home';
  const tab = allowedTabs.has(requestedTab) ? requestedTab : 'home';
  const requestedPage = searchParams.get('page') ?? '1';
  const parsedPage = /^\d+$/.test(requestedPage) ? Number(requestedPage) : 1;
  const totalEntries = Number(db.prepare('SELECT COUNT(*) AS count FROM guestbooks WHERE owner_id = ?').get(ownerId).count);
  const pageCount = Math.max(1, Math.ceil(totalEntries / pageSize));
  const page = Math.min(Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1, pageCount);
  const offset = (page - 1) * pageSize;
  const entries = db.prepare(`
    SELECT g.id, g.owner_id, g.author_id, g.body, g.created_at, u.nickname
    FROM guestbooks g JOIN users u ON u.id = g.author_id
    WHERE g.owner_id = ?
    ORDER BY g.created_at DESC, g.id DESC
    LIMIT ? OFFSET ?
  `).all(ownerId, pageSize, offset);
  const homeEntries = db.prepare(`
    SELECT id, body, created_at FROM guestbooks
    WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT 3
  `).all(ownerId);
  const viewerId = currentUser?.id ?? null;
  const diaryAccess = viewerId === ownerId ? 'owner' : areFriends(db, viewerId, ownerId) ? 'friends' : 'public';
  const diaryFilter = diaryAccess === 'owner' ? '' : diaryAccess === 'friends'
    ? " AND visibility IN ('전체', '일촌')"
    : " AND visibility = '전체'";
  const homeDiaries = db.prepare(`
    SELECT id, diary_date, title, visibility FROM diaries WHERE owner_id = ?${diaryFilter}
    ORDER BY diary_date DESC, created_at DESC, id DESC LIMIT 3
  `).all(ownerId);
  const homePhotos = db.prepare(`
    SELECT id, title, created_at FROM photos WHERE owner_id = ?
    ORDER BY created_at DESC, id DESC LIMIT 3
  `).all(ownerId);
  const homeBoards = db.prepare(`
    SELECT id, title, created_at FROM boards WHERE owner_id = ?
    ORDER BY created_at DESC, id DESC LIMIT 3
  `).all(ownerId);
  const today = Number(db.prepare('SELECT COUNT(*) AS count FROM visitors WHERE owner_id = ? AND visit_date = ?')
    .get(ownerId, koreaDateKey()).count);
  const data = {
    owner, tab, entries, homeEntries, homeDiaries, homePhotos, homeBoards,
    totalEntries, pageCount, page, offset, today,
    diaries: [], diaryDetail: null, photos: [], photoDetail: null,
    boards: [], boardDetail: null, missingDetail: false,
    ilchonFriends: listFriends(db, ownerId), viewerFriendName: '', pendingRequest: null,
    ilchonIncoming: incomingCount(db, viewerId),
    room: getMiniroom(db, ownerId),
  };
  if (viewerId) {
    data.viewerFriendName = listFriends(db, viewerId).find((friend) => friend.id === ownerId)?.call_name ?? '';
    if (viewerId !== ownerId) data.pendingRequest = pendingBetween(db, viewerId, ownerId);
  }
  if (tab === 'diary') {
    data.diaries = db.prepare(`
      SELECT id, diary_date, title, body, visibility, created_at FROM diaries
      WHERE owner_id = ?${diaryFilter}
      ORDER BY diary_date DESC, created_at DESC, id DESC LIMIT 20
    `).all(ownerId);
    if (searchParams.has('diary')) {
      const id = detailId(searchParams.get('diary'));
      const entry = id ? db.prepare('SELECT * FROM diaries WHERE id = ? AND owner_id = ?').get(id, ownerId) ?? null : null;
      data.diaryDetail = entry && canViewDiary(diaryAccess, entry.visibility) ? entry : null;
      data.missingDetail = !data.diaryDetail;
    }
  } else if (tab === 'photo') {
    data.photos = db.prepare(`
      SELECT p.id, p.title, p.stored_name, p.created_at,
             (SELECT COUNT(*) FROM photo_comments c WHERE c.photo_id = p.id) AS comment_count
      FROM photos p WHERE p.owner_id = ?
      ORDER BY p.created_at DESC, p.id DESC LIMIT 30
    `).all(ownerId);
    if (searchParams.has('photo')) {
      const id = detailId(searchParams.get('photo'));
      const photo = id ? db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(id, ownerId) ?? null : null;
      data.photoDetail = photo ? {
        ...photo,
        comments: db.prepare(`
          SELECT c.id, c.author_id, c.body, c.created_at, u.nickname
          FROM photo_comments c JOIN users u ON u.id = c.author_id
          WHERE c.photo_id = ? ORDER BY c.created_at ASC, c.id ASC
        `).all(photo.id),
      } : null;
      data.missingDetail = !data.photoDetail;
    }
  } else if (tab === 'board') {
    data.boards = db.prepare(`
      SELECT id, title, body, created_at FROM boards WHERE owner_id = ?
      ORDER BY created_at DESC, id DESC LIMIT 20
    `).all(ownerId);
    if (searchParams.has('board')) {
      const id = detailId(searchParams.get('board'));
      data.boardDetail = id ? db.prepare('SELECT * FROM boards WHERE id = ? AND owner_id = ?').get(id, ownerId) ?? null : null;
      data.missingDetail = !data.boardDetail;
    }
  }
  return data;
}

function recordVisit(db, ownerId, visitorId, homeTab = false) {
  if (!visitorId || visitorId === ownerId) return;
  transaction(db, () => {
    const now = new Date();
    const result = db.prepare(`
      INSERT OR IGNORE INTO visitors (owner_id, visitor_id, visit_date, first_visited_at)
      VALUES (?, ?, ?, ?)
    `).run(ownerId, visitorId, koreaDateKey(now), now.toISOString());
    if (Number(result.changes) === 1) {
      db.prepare('UPDATE users SET total_visits = total_visits + 1 WHERE id = ?').run(ownerId);
    }
    if (homeTab) recordMiniroomVisit(db, ownerId, visitorId, now);
  });
}

function validateSignup(values) {
  if (!/^[a-z0-9_]{4,16}$/.test(values.id)) return '아이디는 소문자·숫자·밑줄 4~16자여야 합니다.';
  const nicknameLength = Array.from(values.nickname.trim()).length;
  if (nicknameLength < 2 || nicknameLength > 10) return '닉네임은 2~10자여야 합니다.';
  if (values.password.length < 8 || !/[A-Za-z]/.test(values.password) || !/[0-9]/.test(values.password)) {
    return '비밀번호는 8자 이상, 영문과 숫자를 각각 포함해야 합니다.';
  }
  if (values.password !== values.passwordConfirm) return '비밀번호 확인이 일치하지 않습니다.';
  return '';
}

function validDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function textLength(value) {
  return Array.from(value).length;
}

export function createRequestHandler({ db, config }) {
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;
    try {
      if (method === 'GET' && pathname === '/healthz') {
        db.prepare('SELECT 1 AS ok').get();
        sendText(res, 200, 'ok');
        return;
      }
      if (method === 'GET' && (pathname === '/style.css' || pathname === '/app.js')) {
        const filename = pathname.slice(1);
        const content = fs.readFileSync(path.join(config.publicDir, filename));
        sendBuffer(res, content, filename.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
        return;
      }
      if (method === 'GET' && pathname === '/favicon.ico') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const currentUser = getSessionUser(db, req, config);
      const showHompyError = (ownerId, params, error, errorFor, values = {}, draft = '', commentDraft = '', ilchonValues = {}) => {
        const data = getHompyData(db, ownerId, params, currentUser);
        sendHtml(res, 400, renderHompy({ currentUser, owner: data.owner, data, error, errorFor, values, draft, commentDraft, ilchonValues }));
      };

      if (method === 'GET' && pathname === '/api/miniroom-catalog') {
        if (!currentUser) {
          sendJson(res, 401, { error: '로그인이 필요합니다.' });
          return;
        }
        sendJson(res, 200, miniroomCatalog);
        return;
      }

      const miniroomApiMatch = pathname.match(/^\/api\/miniroom\/([^/]+)\/?$/);
      if (miniroomApiMatch && (method === 'GET' || method === 'PUT')) {
        if (!currentUser) {
          sendJson(res, 401, { error: '로그인이 필요합니다.' });
          return;
        }
        const ownerId = decodeId(miniroomApiMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendJson(res, 404, { error: '미니홈피를 찾을 수 없습니다.' });
          return;
        }
        if (method === 'GET') {
          const room = getMiniroom(db, ownerId);
          if (!room) sendJson(res, 404, { error: '미니룸을 찾을 수 없습니다.' });
          else sendJson(res, 200, room);
          return;
        }
        if (currentUser.id !== ownerId) {
          sendJson(res, 403, { error: '남의 방은 저장할 수 없습니다.' });
          return;
        }
        const existing = getMiniroom(db, ownerId);
        if (!existing) {
          sendJson(res, 404, { error: '미니룸을 찾을 수 없습니다.' });
          return;
        }
        const payload = await readJsonBody(req);
        let values;
        try {
          values = validateMiniroomPayload(payload);
        } catch (error) {
          throw requestError(400, error.message || '방 값이 올바르지 않습니다.');
        }
        transaction(db, () => {
          const current = db.prepare('SELECT version FROM minirooms WHERE owner_id = ?').get(ownerId);
          if (!current) throw requestError(404, '미니룸을 찾을 수 없습니다.');
          if (Number(current.version) !== values.version) throw requestError(409, '다른 창에서 먼저 저장했습니다. 최신 방을 불러온 뒤 다시 시도해 주세요.');
          db.prepare(`
            UPDATE minirooms SET version = version + 1, wall = ?, floor = ?, message = ?, items = ?
            WHERE owner_id = ?
          `).run(values.wall, values.floor, values.message, JSON.stringify(values.items), ownerId);
        });
        sendJson(res, 200, getMiniroom(db, ownerId));
        return;
      }

      if (method === 'GET' && pathname === '/miniroom') {
        if (!currentUser) {
          redirect(res, '/', 302);
          return;
        }
        createDefaultRoom(db, currentUser.id);
        const room = getMiniroom(db, currentUser.id);
        sendHtml(res, 200, renderEditor({ currentUser, room }));
        return;
      }

      const uploadMatch = pathname.match(/^\/uploads\/([a-f0-9]{32}\.(?:png|jpg))\/?$/);
      if (method === 'GET' && uploadMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const photo = db.prepare('SELECT stored_name, mime_type FROM photos WHERE stored_name = ?').get(uploadMatch[1]);
        if (!photo) {
          sendText(res, 404, '사진을 찾을 수 없습니다.');
          return;
        }
        let content;
        try {
          content = fs.readFileSync(path.join(config.uploadsDir, photo.stored_name));
        } catch {
          sendText(res, 404, '사진 파일을 찾을 수 없습니다.');
          return;
        }
        sendBuffer(res, content, photo.mime_type);
        return;
      }

      if (method === 'GET' && pathname === '/') {
        sendHtml(res, 200, renderMain({ user: currentUser, incomingCount: incomingCount(db, currentUser?.id) }));
        return;
      }
      if (method === 'GET' && pathname === '/signup') {
        if (currentUser) redirect(res, '/', 302);
        else sendHtml(res, 200, renderSignup({}));
        return;
      }
      if (method === 'POST' && pathname === '/signup') {
        const form = await readForm(req);
        const values = {
          id: form.get('id') ?? '',
          nickname: form.get('nickname') ?? '',
          password: form.get('password') ?? '',
          passwordConfirm: form.get('passwordConfirm') ?? '',
        };
        const error = validateSignup(values);
        if (error) {
          sendHtml(res, 400, renderSignup({ values: { id: values.id, nickname: values.nickname }, error }));
          return;
        }
        if (db.prepare('SELECT 1 FROM users WHERE id = ?').get(values.id)) {
          sendHtml(res, 400, renderSignup({ values: { id: values.id, nickname: values.nickname }, error: '이미 사용 중인 아이디입니다.' }));
          return;
        }
        const password = hashPassword(values.password);
        const nickname = values.nickname.trim();
        db.prepare(`
          INSERT INTO users
            (id, nickname, password_salt, password_hash, mood, mood_message, profile_text, title, total_visits, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(values.id, nickname, password.salt, password.hash, '평온', '', '안녕하세요!', `${nickname}님의 미니홈피`, 0, new Date().toISOString());
        createDefaultRoom(db, values.id);
        createSession(db, req, res, config, values.id);
        redirect(res, '/');
        return;
      }
      if (method === 'POST' && pathname === '/login') {
        const form = await readForm(req);
        const id = form.get('id') ?? '';
        const password = form.get('password') ?? '';
        const user = db.prepare('SELECT id, password_salt, password_hash FROM users WHERE id = ?').get(id);
        const candidate = user ?? dummyCredentials;
        const passwordMatches = verifyPassword(password, candidate.password_salt ?? candidate.salt, candidate.password_hash ?? candidate.hash);
        if (!user || !passwordMatches) {
          sendHtml(res, 401, renderMain({ error: loginError }));
          return;
        }
        createSession(db, req, res, config, user.id);
        redirect(res, '/');
        return;
      }
      if (method === 'POST' && pathname === '/logout') {
        destroyPresentedSession(db, req, config);
        clearSessionCookie(res, config);
        redirect(res, '/');
        return;
      }

      if (method === 'GET' && pathname === '/ilchon') {
        if (!currentUser) {
          redirect(res, '/', 302);
          return;
        }
        const received = db.prepare(`
          SELECT r.*, u.nickname AS sender_nickname FROM ilchon_requests r
          JOIN users u ON u.id = r.sender_id
          WHERE r.recipient_id = ? AND r.status = 'pending'
          ORDER BY r.created_at DESC, r.id DESC
        `).all(currentUser.id);
        const sent = db.prepare(`
          SELECT r.*, u.nickname AS recipient_nickname FROM ilchon_requests r
          JOIN users u ON u.id = r.recipient_id
          WHERE r.sender_id = ? AND r.status = 'pending'
          ORDER BY r.created_at DESC, r.id DESC
        `).all(currentUser.id);
        sendHtml(res, 200, renderIlchon({ user: currentUser, received, sent, friends: listFriends(db, currentUser.id) }));
        return;
      }

      const ilchonActionMatch = pathname.match(/^\/ilchon\/requests\/(\d+)\/(accept|reject)\/?$/);
      if (method === 'POST' && ilchonActionMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const requestId = Number(ilchonActionMatch[1]);
        const action = ilchonActionMatch[2];
        transaction(db, () => {
          const request = db.prepare('SELECT * FROM ilchon_requests WHERE id = ?').get(requestId);
          if (!request) throw requestError(404, '일촌 신청을 찾을 수 없습니다.');
          if (request.recipient_id !== currentUser.id) throw requestError(403, '받은 신청만 수락하거나 거절할 수 있습니다.');
          if (action === 'accept') {
            if (request.status === 'accepted') return;
            if (request.status !== 'pending') throw requestError(409, '이미 처리된 일촌 신청입니다.');
            const [low, high] = [request.sender_id, request.recipient_id].sort();
            const lowCallsHigh = request.sender_id === low ? request.sender_name : request.recipient_name;
            const highCallsLow = request.sender_id === low ? request.recipient_name : request.sender_name;
            db.prepare(`
              INSERT INTO ilchon_friends (user_low, user_high, low_calls_high, high_calls_low, created_at)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(user_low, user_high) DO NOTHING
            `).run(low, high, lowCallsHigh, highCallsLow, new Date().toISOString());
            db.prepare("UPDATE ilchon_requests SET status = 'accepted' WHERE id = ? AND status = 'pending'").run(requestId);
          } else {
            if (request.status === 'rejected') return;
            if (request.status !== 'pending') throw requestError(409, '이미 처리된 일촌 신청입니다.');
            db.prepare("UPDATE ilchon_requests SET status = 'rejected' WHERE id = ? AND status = 'pending'").run(requestId);
          }
        });
        redirect(res, '/ilchon');
        return;
      }

      const hompyMatch = pathname.match(/^\/hompy\/([^/]+)\/?$/);
      if (method === 'GET' && hompyMatch) {
        if (!currentUser) {
          redirect(res, '/', 302);
          return;
        }
        const ownerId = decodeId(hompyMatch[1]);
        let data = getHompyData(db, ownerId, url.searchParams, currentUser);
        if (!data.owner) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        if (data.missingDetail) {
          sendText(res, 404, '글을 찾을 수 없습니다.');
          return;
        }
        recordVisit(db, ownerId, currentUser.id, data.tab === 'home');
        data = getHompyData(db, ownerId, url.searchParams, currentUser);
        sendHtml(res, 200, renderHompy({ currentUser, owner: data.owner, data }));
        return;
      }

      const ilchonApplyMatch = pathname.match(/^\/hompy\/([^/]+)\/ilchon\/?$/);
      if (method === 'POST' && ilchonApplyMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(ilchonApplyMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        const form = await readForm(req);
        const values = {
          message: form.get('message') ?? '', sender_name: form.get('sender_name') ?? '',
          recipient_name: form.get('recipient_name') ?? '',
        };
        let error = '';
        if (currentUser.id === ownerId) error = '자기 자신에게는 일촌을 신청할 수 없습니다.';
        else if (textLength(values.message) > 100) error = '메시지는 100자까지 입력할 수 있습니다.';
        else if (!values.sender_name.trim() || !values.recipient_name.trim()) error = '두 일촌명을 모두 입력해 주세요.';
        else if (textLength(values.sender_name) > 10 || textLength(values.recipient_name) > 10) error = '일촌명은 각각 1~10자로 입력해 주세요.';
        if (error) {
          showHompyError(ownerId, new URLSearchParams('tab=home'), error, 'ilchon', {}, '', '', values);
          return;
        }
        let conflict = '';
        try {
          transaction(db, () => {
            if (areFriends(db, currentUser.id, ownerId)) conflict = '이미 일촌입니다.';
            else if (pendingBetween(db, currentUser.id, ownerId)) conflict = '이미 일촌 신청이 대기 중입니다.';
            else {
              db.prepare(`
                INSERT INTO ilchon_requests
                  (pair_key, sender_id, recipient_id, message, sender_name, recipient_name, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
              `).run(pairKey(currentUser.id, ownerId), currentUser.id, ownerId, values.message, values.sender_name, values.recipient_name, new Date().toISOString());
            }
          });
        } catch (insertError) {
          if (String(insertError.message).includes('UNIQUE constraint failed')) conflict = '이미 일촌 신청이 대기 중입니다.';
          else throw insertError;
        }
        if (conflict) {
          showHompyError(ownerId, new URLSearchParams('tab=home'), conflict, 'ilchon', {}, '', '', values);
          return;
        }
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=home`);
        return;
      }

      const profileUpdateMatch = pathname.match(/^\/hompy\/([^/]+)\/profile\/?$/);
      if (method === 'POST' && profileUpdateMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(profileUpdateMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '프로필을 수정할 권한이 없습니다.');
          return;
        }
        const form = await readForm(req);
        const values = {
          title: form.get('title') ?? '', mood: form.get('mood') ?? '', profile_text: form.get('profile_text') ?? '',
        };
        let error = '';
        if (!values.title.trim() || textLength(values.title) > 20) error = '홈피 제목은 1~20자로 입력해 주세요.';
        else if (!moods.includes(values.mood)) error = '기분을 8가지 중에서 선택해 주세요.';
        else if (textLength(values.profile_text) > 200) error = '프로필 글은 200자까지 입력할 수 있습니다.';
        if (error) {
          showHompyError(ownerId, new URLSearchParams('tab=profile'), error, 'profile', values);
          return;
        }
        db.prepare('UPDATE users SET title = ?, mood = ?, profile_text = ? WHERE id = ?')
          .run(values.title, values.mood, values.profile_text, ownerId);
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=profile`);
        return;
      }

      const randomHompyMatch = pathname.match(/^\/hompy\/([^/]+)\/random\/?$/);
      if (method === 'GET' && randomHompyMatch) {
        if (!currentUser) {
          redirect(res, '/', 302);
          return;
        }
        const ownerId = decodeId(randomHompyMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        const candidates = listFriends(db, ownerId).filter((friend) => friend.id !== currentUser.id);
        if (!candidates.length) {
          sendText(res, 200, '갈 곳이 없어요');
          return;
        }
        const selected = candidates[crypto.randomInt(candidates.length)];
        redirect(res, `/hompy/${encodeURIComponent(selected.id)}?tab=home`, 302);
        return;
      }

      const diaryWriteMatch = pathname.match(/^\/hompy\/([^/]+)\/diary\/?$/);
      if (method === 'POST' && diaryWriteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(diaryWriteMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '쓰기 권한이 없습니다.');
          return;
        }
        const form = await readForm(req);
        const values = {
          date: form.get('date') ?? koreaDateKey(), title: form.get('title') ?? '', body: form.get('body') ?? '',
          visibility: form.get('visibility') ?? '전체',
        };
        let error = '';
        if (!validDateKey(values.date)) error = '날짜를 올바르게 입력해 주세요.';
        else if (!values.title.trim() || textLength(values.title) > 50) error = '제목은 1~50자로 입력해 주세요.';
        else if (!values.body.trim() || textLength(values.body) > 5000) error = '본문은 1~5,000자로 입력해 주세요.';
        else if (!diaryVisibilities.has(values.visibility)) error = '공개 범위를 올바르게 선택해 주세요.';
        if (error) {
          showHompyError(ownerId, new URLSearchParams('tab=diary'), error, 'diary', values);
          return;
        }
        const result = db.prepare('INSERT INTO diaries (owner_id, diary_date, title, body, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(ownerId, values.date, values.title, values.body, values.visibility, new Date().toISOString());
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=diary&diary=${result.lastInsertRowid}`);
        return;
      }

      const diaryDeleteMatch = pathname.match(/^\/hompy\/([^/]+)\/diary\/(\d+)\/delete\/?$/);
      if (method === 'POST' && diaryDeleteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(diaryDeleteMatch[1]);
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '삭제 권한이 없습니다.');
          return;
        }
        const entry = db.prepare('SELECT id FROM diaries WHERE id = ? AND owner_id = ?').get(Number(diaryDeleteMatch[2]), ownerId);
        if (!entry) {
          sendText(res, 404, '다이어리를 찾을 수 없습니다.');
          return;
        }
        db.prepare('DELETE FROM diaries WHERE id = ? AND owner_id = ?').run(entry.id, ownerId);
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=diary#diary-list`);
        return;
      }

      const photoWriteMatch = pathname.match(/^\/hompy\/([^/]+)\/photo\/?$/);
      if (method === 'POST' && photoWriteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(photoWriteMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '쓰기 권한이 없습니다.');
          return;
        }
        const upload = await readUpload(req);
        const title = upload.title;
        let error = '';
        if (!title.trim() || textLength(title) > 30) error = '사진 제목은 1~30자로 입력해 주세요.';
        const type = photoType(upload.file?.data);
        if (!error && type.error) error = type.error;
        if (error) {
          showHompyError(ownerId, new URLSearchParams('tab=photo'), error, 'photo-upload', { title });
          return;
        }
        const storedName = `${crypto.randomBytes(16).toString('hex')}.${type.extension}`;
        const filePath = path.join(config.uploadsDir, storedName);
        fs.writeFileSync(filePath, upload.file.data, { flag: 'wx' });
        try {
          const result = db.prepare('INSERT INTO photos (owner_id, title, stored_name, mime_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            .run(ownerId, title, storedName, type.mime, upload.file.data.length, new Date().toISOString());
          redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=photo&photo=${result.lastInsertRowid}`);
        } catch (error) {
          try { fs.unlinkSync(filePath); } catch {}
          throw error;
        }
        return;
      }

      const photoDeleteMatch = pathname.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/delete\/?$/);
      if (method === 'POST' && photoDeleteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(photoDeleteMatch[1]);
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '삭제 권한이 없습니다.');
          return;
        }
        const photo = db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(Number(photoDeleteMatch[2]), ownerId);
        if (!photo) {
          sendText(res, 404, '사진을 찾을 수 없습니다.');
          return;
        }
        transaction(db, () => {
          db.prepare('DELETE FROM photo_comments WHERE photo_id = ?').run(photo.id);
          db.prepare('DELETE FROM photos WHERE id = ? AND owner_id = ?').run(photo.id, ownerId);
          try {
            fs.unlinkSync(path.join(config.uploadsDir, photo.stored_name));
          } catch (error) {
            if (error.code !== 'ENOENT') throw error;
          }
        });
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=photo#photo-list`);
        return;
      }

      const commentWriteMatch = pathname.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/comments\/?$/);
      if (method === 'POST' && commentWriteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(commentWriteMatch[1]);
        const photoId = Number(commentWriteMatch[2]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        const photo = db.prepare('SELECT id FROM photos WHERE id = ? AND owner_id = ?').get(photoId, ownerId);
        if (!photo) {
          sendText(res, 404, '사진을 찾을 수 없습니다.');
          return;
        }
        const form = await readForm(req);
        const body = form.get('body') ?? '';
        let error = '';
        if (!body.trim()) error = '댓글을 입력해 주세요.';
        else if (textLength(body) > 100) error = '댓글은 100자까지 입력할 수 있습니다.';
        const params = new URLSearchParams(`tab=photo&photo=${photoId}`);
        if (error) {
          showHompyError(ownerId, params, error, 'comment', {}, '', body);
          return;
        }
        db.prepare('INSERT INTO photo_comments (photo_id, author_id, body, created_at) VALUES (?, ?, ?, ?)')
          .run(photoId, currentUser.id, body, new Date().toISOString());
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=photo&photo=${photoId}#comments`);
        return;
      }

      const commentDeleteMatch = pathname.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/comments\/(\d+)\/delete\/?$/);
      if (method === 'POST' && commentDeleteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(commentDeleteMatch[1]);
        const photoId = Number(commentDeleteMatch[2]);
        const commentId = Number(commentDeleteMatch[3]);
        const comment = db.prepare(`
          SELECT c.id, c.author_id FROM photo_comments c
          JOIN photos p ON p.id = c.photo_id
          WHERE c.id = ? AND c.photo_id = ? AND p.owner_id = ?
        `).get(commentId, photoId, ownerId);
        if (!comment) {
          sendText(res, 404, '댓글을 찾을 수 없습니다.');
          return;
        }
        if (currentUser.id !== comment.author_id && currentUser.id !== ownerId) {
          sendText(res, 403, '삭제 권한이 없습니다.');
          return;
        }
        db.prepare('DELETE FROM photo_comments WHERE id = ?').run(commentId);
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=photo&photo=${photoId}#comments`);
        return;
      }

      const boardWriteMatch = pathname.match(/^\/hompy\/([^/]+)\/board\/?$/);
      if (method === 'POST' && boardWriteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(boardWriteMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '쓰기 권한이 없습니다.');
          return;
        }
        const form = await readForm(req);
        const values = { title: form.get('title') ?? '', body: form.get('body') ?? '' };
        let error = '';
        if (!values.title.trim() || textLength(values.title) > 50) error = '제목은 1~50자로 입력해 주세요.';
        else if (!values.body.trim() || textLength(values.body) > 3000) error = '본문은 1~3,000자로 입력해 주세요.';
        if (error) {
          showHompyError(ownerId, new URLSearchParams('tab=board'), error, 'board', values);
          return;
        }
        const result = db.prepare('INSERT INTO boards (owner_id, title, body, created_at) VALUES (?, ?, ?, ?)')
          .run(ownerId, values.title, values.body, new Date().toISOString());
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=board&board=${result.lastInsertRowid}`);
        return;
      }

      const boardDeleteMatch = pathname.match(/^\/hompy\/([^/]+)\/board\/(\d+)\/delete\/?$/);
      if (method === 'POST' && boardDeleteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(boardDeleteMatch[1]);
        if (currentUser.id !== ownerId) {
          sendText(res, 403, '삭제 권한이 없습니다.');
          return;
        }
        const entry = db.prepare('SELECT id FROM boards WHERE id = ? AND owner_id = ?').get(Number(boardDeleteMatch[2]), ownerId);
        if (!entry) {
          sendText(res, 404, '게시물을 찾을 수 없습니다.');
          return;
        }
        db.prepare('DELETE FROM boards WHERE id = ? AND owner_id = ?').run(entry.id, ownerId);
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=board#board-list`);
        return;
      }

      const writeMatch = pathname.match(/^\/hompy\/([^/]+)\/guestbook\/?$/);
      if (method === 'POST' && writeMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(writeMatch[1]);
        if (!getOwner(db, ownerId)) {
          sendText(res, 404, '미니홈피를 찾을 수 없습니다.');
          return;
        }
        const form = await readForm(req);
        const body = form.get('body') ?? '';
        let error = '';
        if (Array.from(body.trim()).length === 0) error = '방명록을 입력해 주세요.';
        else if (Array.from(body).length > 500) error = '방명록은 500자까지 입력할 수 있습니다.';
        if (error) {
          const data = getHompyData(db, ownerId, new URLSearchParams('tab=guestbook'), currentUser);
          sendHtml(res, 400, renderHompy({ currentUser, owner: data.owner, data, error, draft: body }));
          return;
        }
        db.prepare('INSERT INTO guestbooks (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)')
          .run(ownerId, currentUser.id, body, new Date().toISOString());
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=guestbook#guestbook-list`);
        return;
      }

      const deleteMatch = pathname.match(/^\/hompy\/([^/]+)\/guestbook\/(\d+)\/delete\/?$/);
      if (method === 'POST' && deleteMatch) {
        if (!currentUser) {
          sendText(res, 401, '로그인이 필요합니다.');
          return;
        }
        const ownerId = decodeId(deleteMatch[1]);
        const entryId = Number(deleteMatch[2]);
        const entry = db.prepare('SELECT id, owner_id, author_id FROM guestbooks WHERE id = ? AND owner_id = ?')
          .get(entryId, ownerId);
        if (!entry) {
          sendText(res, 404, '방명록을 찾을 수 없습니다.');
          return;
        }
        if (currentUser.id !== entry.author_id && currentUser.id !== ownerId) {
          sendText(res, 403, '삭제 권한이 없습니다.');
          return;
        }
        db.prepare('DELETE FROM guestbooks WHERE id = ? AND owner_id = ?').run(entryId, ownerId);
        redirect(res, `/hompy/${encodeURIComponent(ownerId)}?tab=guestbook#guestbook-list`);
        return;
      }

      sendText(res, 404, '페이지를 찾을 수 없습니다.');
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      const status = Number(error.status) || 500;
      if (status >= 500) console.error(error);
      if (pathname.startsWith('/api/miniroom')) {
        sendJson(res, status, { error: status === 500 ? '서버 오류가 발생했습니다.' : error.message || '요청을 처리할 수 없습니다.' });
      } else {
        sendText(res, status, status === 500 ? '서버 오류가 발생했습니다.' : error.message || '요청을 처리할 수 없습니다.');
      }
    }
  };
}
