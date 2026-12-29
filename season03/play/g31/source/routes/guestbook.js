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
    const content = params.get('content')?.trim();

    if (!content || content.length > 500) {
      return sendError(res, '내용을 정확히 입력해 주세요 (1~500자).', 400);
    }

    try {
      const now = new Date().toISOString();
      db.prepare('INSERT INTO guestbook (user_id, author_id, content, created_at) VALUES (?, ?, ?, ?)').run(userId, session.userId, content, now);
      
      const targetUser = db.prepare('SELECT username FROM users WHERE id = ?').get(userId);
      res.writeHead(302, { 'Location': `/hompy/${targetUser.username}?tab=guestbook` });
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

  const post = db.prepare('SELECT * FROM guestbook WHERE id = ?').get(postId);
  if (!post) {
    return sendError(res, '게시글을 찾을 수 없습니다.', 404);
  }

  if (session.userId !== post.author_id && session.userId !== post.user_id) {
    return sendError(res, '삭제 권한이 없습니다.', 403);
  }

  db.prepare('DELETE FROM guestbook WHERE id = ?').run(postId);
  
  const targetUser = db.prepare('SELECT username FROM users WHERE id = ?').get(post.user_id);
  res.writeHead(302, { 'Location': `/hompy/${targetUser.username}?tab=guestbook` });
  res.end();
}

module.exports = {
  handleWrite,
  handleDelete
};
