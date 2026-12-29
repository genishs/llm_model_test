const { db } = require('../db');
const { getSession } = require('../auth');
const { sendError } = require('./auth');

function handleWrite(req, res) {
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
    const userId = params.get('user_id');
    const title = params.get('title')?.trim();
    const content = params.get('content')?.trim();
    const visibility = params.get('visibility') || 'all';

    if (!title || title.length > 50 || !content || content.length > 5000) {
      return sendError(res, '제목(1~50자)과 내용(1~5000자)을 정확히 입력해 주세요.', 400);
    }

    if (!['all', 'ilchon', 'private'].includes(visibility)) {
      return sendError(res, '유효하지 않은 공개 범위입니다.', 400);
    }

    // Only the owner of the hompy can write to their diary
    const owner = db.prepare('SELECT id FROM users WHERE username = ?').get(userId);
    if (!owner || session.userId !== owner.id) {
      return sendError(res, '권한이 없습니다.', 403);
    }

    try {
      const now = new Date().toISOString();
      db.prepare('INSERT INTO diary (user_id, title, content, created_at, visibility) VALUES (?, ?, ?, ?, ?)').run(owner.id, title, content, now, visibility);
      res.writeHead(302, { 'Location': `/hompy/${userId}?tab=diary` });
      res.end();
    } catch (e) {
      sendError(res, '서버 오류가 발생했습니다.', 500);
    }
  });
}

function handleDelete(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const postId = url.searchParams.get('id');

  const cookies = req.headers.cookie || '';
  const sessionId = cookies.split('; ').find(c => c.startsWith('sessionId='))?.split('=')[1];
  const session = getSession(sessionId);

  if (!session) {
    return sendError(res, '로그인이 필요합니다.', 401);
  }

  const post = db.prepare('SELECT * FROM diary WHERE id = ?').get(postId);
  if (!post) {
    return sendError(res, '게시글을 찾을 수 없습니다.', 404);
  }

  if (session.userId !== post.user_id) {
    return sendError(res, '삭제 권한이 없습니다.', 403);
  }

  db.prepare('DELETE FROM diary WHERE id = ?').run(postId);
  const owner = db.prepare('SELECT username FROM users WHERE id = ?').get(post.user_id);
  res.writeHead(302, { 'Location': `/hompy/${owner.username}?tab=diary` });
  res.end();
}

module.exports = { handleWrite, handleDelete };
