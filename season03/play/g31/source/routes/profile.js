const { db } = require('../db');
const { getSession } = require('../auth');
const { sendError } = require('./auth');

function handleUpdate(req, res) {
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
    const userId = params.get('userId');
    const title = params.get('title')?.trim();
    const mood = params.get('mood');
    const profileText = params.get('profileText');

    if (!userId || !title || title.length > 20 || !mood || profileText === null) {
      return sendError(res, '입력 값이 올바르지 않습니다.', 400);
    }

    if (!['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'].includes(mood)) {
      return sendError(res, '유효하지 않은 기분입니다.', 400);
    }

    if (profileText.length > 200) {
      return sendError(res, '프로필 글은 200자 이하여야 합니다.', 400);
    }

    const user = db.prepare('SELECT id FROM users WHERE username = ?').get(userId);
    if (!user || session.userId !== user.id) {
      return sendError(res, '권한이 없습니다.', 403);
    }

    try {
      db.prepare('UPDATE users SET homepage_title = ?, mood = ?, profile_text = ? WHERE id = ?').run(title, mood, profileText, user.id);
      
      const owner = db.prepare('SELECT username FROM users WHERE id = ?').get(user.id);
      res.writeHead(302, { 'Location': `/hompy/${owner.username}?tab=profile` });
      res.end();
    } catch (e) {
      sendError(res, '서버 오류가 발생했습니다.', 500);
    }
  });
}

module.exports = { handleUpdate };
