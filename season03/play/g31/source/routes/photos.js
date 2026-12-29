const { db } = require('../db');
const { getSession } = require('../auth');
const { sendError } = require('./auth');
const fs = require('node:fs');
const path = require('node:path');

const PHOTOS_DIR = path.join(process.env.DATA_DIR || './data', 'photos');

function handleUpload(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', async () => {
    const cookies = req.headers.cookie || '';
    const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
    const session = getSession(sessionId);

    if (!session) {
      return sendError(res, '로그인이 필요합니다.', 401);
    }

    try {
      const data = JSON.parse(body);
      const { userId, title, base64Data } = data;

      if (!title || title.length > 30 || !base64Data) {
        return sendError(res, '제목(1~30자)과 사진을 정확히 입력해 주세요.', 400);
      }

      const owner = db.prepare('SELECT id FROM users WHERE username = ?').get(userId);
      if (!owner || session.userId !== owner.id) {
        return sendError(res, '권한이 없습니다.', 403);
      }

      const buffer = Buffer.from(base64Data.split(',')[1], 'base64');
      
      // Size check: 200KB = 204,800 bytes
      if (buffer.length > 204800) {
        return sendError(res, '사진 크기는 200KB 이하여야 합니다.', 400);
      }

      // Format check (Magic numbers)
      const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
      const isJpeg = buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
      
      if (!isPng && !isJpeg) {
        return sendError(res, 'PNG 또는 JPEG 파일만 업로드 가능합니다.', 400);
      }

      const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}${isPng ? '.png' : '.jpg'}`;
      const filePath = path.join(PHOTOS_DIR, fileName);
      fs.writeFileSync(filePath, buffer);

      const now = new Date().toISOString();
      db.prepare('INSERT INTO photos (user_id, title, file_path, created_at) VALUES (?, ?, ?, ?)').run(owner.id, title, fileName, now);

      res.writeHead(302, { 'Location': `/hompy/${userId}?tab=photo` });
      res.end();
    } catch (e) {
      console.error(e);
      sendError(res, '업로드 중 오류가 발생했습니다.', 500);
    }
  });
}

function handleDelete(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const photoId = url.searchParams.get('id');

  const cookies = req.headers.cookie || '';
  const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
  const session = getSession(sessionId);

  if (!session) {
    return sendError(res, '로그인이 필요합니다.', 401);
  }

  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
  if (!photo) {
    return sendError(res, '사진을 찾을 수 없습니다.', 404);
  }

  if (session.userId !== photo.user_id) {
    return sendError(res, '삭제 권한이 없습니다.', 403);
  }

  // Delete file
  const filePath = path.join(PHOTOS_DIR, photo.file_path);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  // Delete comments first (Cascading effect)
  db.prepare('DELETE FROM photo_comments WHERE photo_id = ?').run(photoId);
  db.prepare('DELETE FROM photos WHERE id = ?').run(photoId);

  const owner = db.prepare('SELECT username FROM users WHERE id = ?').get(photo.user_id);
  res.writeHead(302, { 'Location': `/hompy/${owner.username}?tab=photo` });
  res.end();
}

function handleCommentWrite(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const cookies = req.headers.cookie || '';
    const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
    const session = getSession(sessionId);

    if (!session) {
      return sendError(res, '로그인이 필요합니다.', 401);
    }

    const params = new URLSearchParams(body);
    const photoId = params.get('photo_id');
    const content = params.get('content')?.trim();

    if (!content || content.length > 100) {
      return sendError(res, '댓글 내용을 정확히 입력해 주세요 (1~100자).', 400);
    }

    const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
    if (!photo) {
      return sendError(res, '사진을 찾을 수 없습니다.', 404);
    }

    try {
      const now = new Date().toISOString();
      db.prepare('INSERT INTO photo_comments (photo_id, author_id, content, created_at) VALUES (?, ?, ?, ?)').run(photoId, session.userId, content, now);
      const owner = db.prepare('SELECT username FROM users WHERE id = ?').get(photo.user_id);
      res.writeHead(302, { 'Location': `/hompy/${owner.username}?tab=photo&photo_id=${photoId}` });
      res.end();
    } catch (e) {
      sendError(res, '서버 오류가 발생했습니다.', 500);
    }
  });
}

function handleCommentDelete(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const commentId = url.searchParams.get('id');
  const photoId = url.searchParams.get('photo_id');

  const cookies = req.headers.cookie || '';
  const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
  const session = getSession(sessionId);

  if (!session) {
    return sendError(res, '로그인이 필요합니다.', 401);
  }

  const comment = db.prepare('SELECT * FROM photo_comments WHERE id = ?').get(commentId);
  if (!comment) {
    return sendError(res, '댓글을 찾을 수 없습니다.', 404);
  }

  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
  if (!photo) {
    return sendError(res, '사진을 찾을 수 없습니다.', 404);
  }

  if (session.userId !== comment.author_id && session.userId !== photo.user_id) {
    return sendError(res, '삭제 권한이 없습니다.', 403);
  }

  db.prepare('DELETE FROM photo_comments WHERE id = ?').run(commentId);
  const owner = db.prepare('SELECT username FROM users WHERE id = ?').get(photo.user_id);
  res.writeHead(302, { 'Location': `/hompy/${owner.username}?tab=photo&photo_id=${photoId}` });
  res.end();
}

module.exports = { handleUpload, handleDelete, handleCommentWrite, handleCommentDelete };
