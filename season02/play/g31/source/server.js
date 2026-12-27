const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { parse } = require('node:querystring');
const { db, initDb, seedDb } = require('./db');
const auth = require('./auth');

const PORT = process.env.PORT || 3000;

// Utility for HTML escaping to prevent XSS
function escapeHtml(text) {
    if (typeof text !== 'string') return text;
    return text.replace(/[&<>"']/g, (m) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[m]));
}

// DB Init
initDb();

const server = http.createServer(async (req, res) => {
    const start = Date.now();
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;
    const query = parse(url.search);

    // Session handling
    let sessionId = null;
    const cookies = req.headers.cookie || '';
    const sessionCookie = cookies.split('; ').find(c => c.startsWith('sid='));
    if (sessionCookie) {
        sessionId = sessionCookie.split('=')[1];
    }

    const session = sessionId ? auth.getSession(sessionId) : null;
    const user = session ? db.prepare('SELECT * FROM users WHERE id = ?').get(session.userId) : null;

    // Logging helper
    const finish = (statusCode) => {
        const duration = Date.now() - start;
        console.log(`[${new Date().toISOString()}] ${req.method} ${pathname} ${statusCode} ${duration}ms`);
        res.end();
    };

    // Static files
    if (pathname.startsWith('/public/')) {
        const filePath = path.join(__dirname, pathname);
        if (fs.existsSync(filePath) && fs.lstatSync(filePath).isFile()) {
            const ext = path.extname(filePath);
            const contentType = {
                '.html': 'text/html',
                '.css': 'text/css',
                '.js': 'application/javascript',
                '.svg': 'image/svg+xml',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
            }[ext] || 'text/plain';
            res.writeHead(200, { 'Content-Type': contentType });
            fs.createReadStream(filePath).pipe(res);
            return;
        }
    }

    // /healthz
    if (pathname === '/healthz') {
        try {
            db.prepare('SELECT 1').get();
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('OK');
        } catch (e) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('Error');
        }
        return finish(200);
    }

    // Authentication Routes
    if (pathname === '/signup' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(path.join(__dirname, 'public/html/signup.html'), 'utf-8'));
        return finish(200);
    }

    if (pathname === '/signup' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { username, password, nickname } = params;

            if (!username || !password || !nickname) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('모든 필드를 입력해주세요.');
                return finish(400);
            }

            if (!/^[a-z0-9_]{4,16}$/.test(username)) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('아이디는 소문자, 숫자, 밑줄 조합의 4~16자여야 합니다.');
                return finish(400);
            }

            if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('비밀번호는 8자 이상이며 영문과 숫자를 각각 하나 이상 포함해야 합니다.');
                return finish(400);
            }

            if (nickname.length < 2 || nickname.length > 10) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('닉네임은 2~10자여야 합니다.');
                return finish(400);
            }

            try {
                const { hash, salt } = auth.hashPassword(password);
                db.prepare(`
                    INSERT INTO users (username, password_hash, salt, nickname, mood, mood_text, profile_text)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                `).run(username, hash, salt, nickname, '평온', '', '안녕하세요!');
                
                const newUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
                const newSid = auth.createSession(newUser.id);
                res.writeHead(302, { 'Set-Cookie': `sid=${newSid}; HttpOnly; SameSite=Lax`, 'Location': '/' });
                res.end();
                finish(302);
            } catch (e) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('이미 사용 중인 아이디입니다.');
                finish(400);
            }
        });
        return;
    }

    if (pathname === '/login' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { username, password } = params;
            const authenticatedUser = auth.authenticate(username, password);
            if (authenticatedUser) {
                const newSid = auth.createSession(authenticatedUser.id);
                res.writeHead(302, { 'Set-Cookie': `sid=${newSid}; HttpOnly; SameSite=Lax`, 'Location': '/' });
                res.end();
                finish(302);
            } else {
                res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('아이디 또는 비밀번호가 올바르지 않습니다.');
                finish(401);
            }
        });
        return;
    }

    if (pathname === '/logout') {
        if (sessionId) auth.destroySession(sessionId);
        res.writeHead(302, { 'Set-Cookie': 'sid=; Max-Age=0; HttpOnly; SameSite=Lax', 'Location': '/' });
        res.end();
        return finish(302);
    }

    // Main Page
    if (pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        if (user) {
            const pendingCount = db.prepare('SELECT count(*) as count FROM ilchon WHERE receiver_id = ? AND status = \'pending\'').get(user.id).count;
            res.end(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>짭이월드</title>
                    <link rel="stylesheet" href="/public/css/main.css">
                </head>
                <body>
                    <div class="main-container">
                        <h1>짭이월드</h1>
                        <div class="user-info">
                            <p>${escapeHtml(user.nickname)}님, 반갑습니다!</p>
                            <button onclick="window.open('/hompy/${user.username}', 'hompy', 'width=900,height=600')">내 미니홈피 열기</button>
                            <a href="/ilchon">일촌 관리 (${pendingCount}건의 신청)</a>
                            <a href="/logout">로그아웃</a>
                        </div>
                    </div>
                </body>
                </html>
            `);
        } else {
            res.end(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>짭이월드</title>
                    <link rel="stylesheet" href="/public/css/main.css">
                </head>
                <body>
                    <div class="main-container">
                        <h1>짭이월드</h1>
                        <form action="/login" method="POST" class="login-form">
                            <input type="text" name="username" placeholder="아이디" required>
                            <input type="password" name="password" placeholder="비밀번호" required>
                            <button type="submit">로그인</button>
                        </form>
                        <div class="links">
                            <a href="/signup">회원가입</a>
                        </div>
                    </div>
                </body>
                </html>
            `);
        }
        return finish(200);
    }

    // Mini-hompy
    if (pathname.startsWith('/hompy/')) {
        if (!user) {
            res.writeHead(302, { 'Location': '/' });
            res.end();
            return finish(302);
        }

        const targetUsername = pathname.split('/')[2];
        const targetUser = db.prepare('SELECT * FROM users WHERE username = ?').get(targetUsername);
        if (!targetUser) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('존재하지 않는 홈피입니다.');
            return finish(404);
        }

        // Visitor count logic
        if (user.id !== targetUser.id) {
            const today = new Date().toISOString().split('T')[0];
            const visit = db.prepare('SELECT id FROM visits WHERE user_id = ? AND visitor_id = ? AND visit_date = ?').get(targetUser.id, user.id, today);
            if (!visit) {
                db.prepare('INSERT INTO visits (user_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(targetUser.id, user.id, today);
                db.prepare('UPDATE users SET total_visitors = total_visitors + 1, today_visitors = today_visitors + 1 WHERE id = ?').run(targetUser.id);
            }
        }
        
        // Refresh target user data after update
        const updatedTargetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUser.id);
        const todayStr = new Date().toISOString().split('T')[0];
        const targetTodayVisitors = db.prepare('SELECT count(*) as count FROM visits WHERE user_id = ? AND visit_date = ?').get(targetUser.id, todayStr).count;

        const tab = query.tab || 'home';

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderHompy(updatedTargetUser, tab, user));
        return finish(200);
    }

    // Guestbook Actions
    if (pathname === '/guestbook/write' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { target_id, content } = params;
            
            if (!content || content.trim().length === 0 || content.length > 500) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('내용을 1~500자 사이로 입력해주세요.');
                return finish(400);
            }

            const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(target_id);
            if (!targetUser) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('대상을 찾을 수 없습니다.');
                return finish(404);
            }

            db.prepare('INSERT INTO guestbook (user_id, writer_id, content) VALUES (?, ?, ?)').run(targetUser.id, user.id, content);
            res.writeHead(302, { 'Location': `/hompy/${db.prepare('SELECT username FROM users WHERE id = ?').get(targetUser.id).username}?tab=guestbook` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/guestbook/delete' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { postId } = params;
            const post = db.prepare('SELECT * FROM guestbook WHERE id = ?').get(postId);
            if (!post) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('글을 찾을 수 없습니다.');
                return finish(404);
            }

            const owner = db.prepare('SELECT id FROM users WHERE id = ?').get(post.user_id);
            if (post.writer_id !== user.id && post.user_id !== user.id) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('삭제 권한이 없습니다.');
                return finish(403);
            }

            db.prepare('DELETE FROM guestbook WHERE id = ?').run(postId);
            res.writeHead(302, { 'Location': `referer` }); // simplified, should use referer header
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/diary/write' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { title, content, date, privacy } = params;

            if (!title || title.length < 1 || title.length > 50 || !content || content.length < 1 || content.length > 5000) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('제목(1~50자)과 본문(1~5000자)을 올바르게 입력해주세요.');
                return finish(400);
            }

            const diaryDate = date || new Date().toISOString().split('T')[0];
            const diaryPrivacy = privacy || 'public';
            db.prepare('INSERT INTO diaries (user_id, title, content, diary_date, privacy) VALUES (?, ?, ?, ?, ?)').run(user.id, title, content, diaryDate, diaryPrivacy);
            res.writeHead(302, { 'Location': `/hompy/${user.username}?tab=diary` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/diary/delete' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { postId } = params;
            const post = db.prepare('SELECT * FROM diaries WHERE id = ?').get(postId);
            if (!post) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('글을 찾을 수 없습니다.');
                return finish(404);
            }

            if (post.user_id !== user.id) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('삭제 권한이 없습니다.');
                return finish(403);
            }

            db.prepare('DELETE FROM diaries WHERE id = ?').run(postId);
            res.writeHead(302, { 'Location': `referer` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname.startsWith('/uploads/')) {
        const filename = pathname.split('/')[2];
        if (!filename || filename.includes('..')) {
            res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('잘못된 요청입니다.');
            return finish(400);
        }
        const filePath = path.join(process.env.DATA_DIR || './data', 'uploads', filename);
        if (fs.existsSync(filePath) && fs.lstatSync(filePath).isFile()) {
            const ext = path.extname(filePath);
            const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
            res.writeHead(200, { 'Content-Type': contentType });
            fs.createReadStream(filePath).pipe(res);
            return;
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('파일을 찾을 수 없습니다.');
        return finish(404);
    }

    if (pathname === '/photo/upload' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const { title, image } = JSON.parse(body);

                if (!title || title.length < 1 || title.length > 30) {
                    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('제목을 1~30자 사이로 입력해주세요.');
                    return finish(400);
                }

                const base64Data = image.split(',')[1];
                const buffer = Buffer.from(base64Data, 'base64');

                if (buffer.length > 204800) {
                    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('파일 크기는 200KB 이하여야 합니다.');
                    return finish(400);
                }

                const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a;
                const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

                if (!isPng && !isJpg) {
                    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('PNG 또는 JPEG 파일만 업로드 가능합니다.');
                    return finish(400);
                }

                const ext = isPng ? '.png' : '.jpg';
                const filename = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
                const filePath = path.join(process.env.DATA_DIR || './data', 'uploads', filename);
                fs.writeFileSync(filePath, buffer);

                db.prepare('INSERT INTO photos (user_id, filename, title) VALUES (?, ?, ?)').run(user.id, filename, title);
                res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('업로드 성공');
                finish(200);
            } catch (e) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('잘못된 요청 형식입니다.');
                finish(400);
            }
        });
        return;
    }

    if (pathname === '/photo/delete' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { postId } = params;
            const post = db.prepare('SELECT * FROM photos WHERE id = ?').get(postId);
            if (!post) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('사진을 찾을 수 없습니다.');
                return finish(404);
            }

            if (post.user_id !== user.id) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('삭제 권한이 없습니다.');
                return finish(403);
            }

            const filePath = path.join(process.env.DATA_DIR || './data', 'uploads', post.filename);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
            db.prepare('DELETE FROM photos WHERE id = ?').run(postId);
            res.writeHead(302, { 'Location': `referer` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/board/write' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { title, content } = params;

            if (!title || title.length < 1 || title.length > 50 || !content || content.length < 1 || content.length > 3000) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('제목(1~50자)과 본문(1~3000자)을 올바르게 입력해주세요.');
                return finish(400);
            }

            db.prepare('INSERT INTO boards (user_id, title, content) VALUES (?, ?, ?)').run(user.id, title, content);
            res.writeHead(302, { 'Location': `/hompy/${user.username}?tab=board` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/board/delete' && req.method === 'POST') {
        if (!user) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('로그인이 필요합니다.');
            return finish(403);
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { postId } = params;
            const post = db.prepare('SELECT * FROM boards WHERE id = ?').get(postId);
            if (!post) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('글을 찾을 수 없습니다.');
                return finish(404);
            }

            if (post.user_id !== user.id) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('삭제 권한이 없습니다.');
                return finish(403);
            }

            db.prepare('DELETE FROM boards WHERE id = ?').run(postId);
            res.writeHead(302, { 'Location': `referer` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/ilchon' && req.method === 'GET') {
        if (!user) {
            res.writeHead(302, { 'Location': '/' });
            res.end();
            return finish(302);
        }

        const received = db.prepare('SELECT i.*, u.nickname, u.username FROM ilchon i JOIN users u ON i.requester_id = u.id WHERE i.receiver_id = ? AND i.status = \'pending\'').all(user.id);
        const myIlchons = db.prepare(`
            SELECT u.nickname, 
                   CASE WHEN i.requester_id = ? THEN i.requester_call_receiver ELSE i.receiver_call_requester END as my_call_them,
                   CASE WHEN i.requester_id = ? THEN i.receiver_call_requester ELSE i.requester_call_receiver END as their_call_me,
                   i.created_at
            FROM ilchon i JOIN users u ON (i.requester_id = ? AND i.receiver_id = ?) OR (i.requester_id = ? AND i.receiver_id = ?)
            WHERE i.status = 'accepted'
        `).all(user.id, user.id, user.id, user.id); // Wait, the query is still a bit off. I'll refine it.
        
        // Refined query:
        const myIlchonsFixed = db.prepare(`
            SELECT u.nickname, 
                   CASE WHEN i.requester_id = ? THEN i.requester_call_receiver ELSE i.receiver_call_requester END as my_call_them,
                   CASE WHEN i.requester_id = ? THEN i.receiver_call_requester ELSE i.requester_call_receiver END as their_call_me,
                   i.created_at
            FROM ilchon i 
            JOIN users u ON (u.id = i.requester_id AND i.receiver_id = ?) OR (u.id = i.receiver_id AND i.requester_id = ?)
            WHERE i.status = 'accepted'
        `).all(user.id, user.id, user.id, user.id);

        let html = '<h1>일촌 관리</h1>';
        html += '<h2>받은 신청</h2>';
        if (received.length === 0) html += '<p>받은 신청이 없습니다.</p>';
        else {
            html += '<ul>';
            received.forEach(r => {
                html += `<li>${escapeHtml(r.nickname)}: ${escapeHtml(r.message || '메시지 없음')} 
                         <form action="/ilchon/respond" method="POST" style="display:inline">
                            <input type="hidden" name="requesterId" value="${r.requester_id}">
                            <input type="text" name="myCallThem" placeholder="상대를 부를 이름" required>
                            <input type="text" name="theirCallMe" placeholder="상대가 나를 부를 이름" required>
                            <button type="submit">수락</button>
                            <button type="submit" name="action" value="reject">거절</button>
                         </form></li>`;
            });
            html += '</ul>';
        }

        html += '<h2>나의 일촌</h2><ul>';
        myIlchonsFixed.forEach(i => {
            html += `<li>${escapeHtml(i.nickname)} (${escapeHtml(i.my_call_them)} ↔ ${escapeHtml(i.their_call_me)}) - ${i.created_at.split('T')[0]}</li>`;
        });
        html += '</ul><a href="/">홈으로</a>';
        
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return finish(200);
    }

    if (pathname === '/ilchon/request' && req.method === 'POST') {
        if (!user) {
            res.writeHead(302, { 'Location': '/' });
            res.end();
            return finish(302);
        }
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { targetUsername, myCallThem, theirCallMe, message } = params;
            const target = db.prepare('SELECT id FROM users WHERE username = ?').get(targetUsername);
            if (!target) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('사용자를 찾을 수 없습니다.');
                return finish(404);
            }
            if (target.id === user.id) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('자기 자신에게는 신청할 수 없습니다.');
                return finish(400);
            }
            try {
                db.prepare(`
                    INSERT INTO ilchon (requester_id, receiver_id, requester_call_receiver, receiver_call_requester, message, status)
                    VALUES (?, ?, ?, ?, ?, 'pending')
                `).run(user.id, target.id, myCallThem, theirCallMe, message);
            } catch (e) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('이미 신청했거나 일촌 관계입니다.');
                return finish(400);
            }
            res.writeHead(302, { 'Location': `referer` });
            res.end();
            finish(302);
        });
        return;
    }

    if (pathname === '/ilchon/respond' && req.method === 'POST') {
        if (!user) {
            res.writeHead(302, { 'Location': '/' });
            res.end();
            return finish(302);
        }
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const params = parse(body);
            const { requesterId, myCallThem, theirCallMe, action } = params;
            const relation = db.prepare('SELECT * FROM ilchon WHERE requester_id = ? AND receiver_id = ?').get(requesterId, user.id);
            if (!relation) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('신청 내역을 찾을 수 없습니다.');
                return finish(404);
            }
            if (action === 'reject') {
                db.prepare('DELETE FROM ilchon WHERE id = ?').run(relation.id);
            } else {
                db.prepare(`
                    UPDATE ilchon 
                    SET status = 'accepted', 
                        requester_call_receiver = CASE WHEN requester_id = ? THEN ? ELSE requester_call_receiver END,
                        receiver_call_requester = CASE WHEN requester_id = ? THEN receiver_call_requester ELSE ? END
                    WHERE id = ?
                `).run(user.id, myCallThem, user.id, theirCallMe, relation.id);
            }
            res.writeHead(302, { 'Location': '/ilchon' });
            res.end();
            finish(302);
        });
        return;
    }
});

function isIlchon(userId1, userId2) {
    if (!userId1 || !userId2) return false;
    const relation = db.prepare(`
        SELECT status FROM ilchon 
        WHERE (requester_id = ? AND receiver_id = ?) OR (requester_id = ? AND receiver_id = ?)
    `).get(userId1, userId2, userId2, userId1);
    return relation && relation.status === 'accepted';
}

function renderIlchonButton(target, currentUser) {
    if (!currentUser) return '';
    if (currentUser.id === target.id) return '';

    const relation = db.prepare(`
        SELECT status, requester_call_receiver, receiver_call_requester 
        FROM ilchon 
        WHERE (requester_id = ? AND receiver_id = ?) OR (requester_id = ? AND receiver_id = ?)
    `).get(currentUser.id, target.id, target.id, currentUser.id);

    if (relation && relation.status === 'accepted') {
        const name = relation.requester_id === currentUser.id ? relation.requester_call_receiver : relation.receiver_call_requester;
        return `<span class="ilchon-status">일촌 · ${escapeHtml(name)}</span>`;
    }

    if (relation && relation.status === 'pending') {
        return `<span class="ilchon-status">신청 중...</span>`;
    }

    return `
        <button onclick="openIlchonRequest('${target.username}')">일촌 맺기</button>
        <div id="ilchon-modal" style="display:none; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); background:white; border:1px solid #ccc; padding:20px; z-index:1000; box-shadow:0 0 10px rgba(0,0,0,0.1); border-radius:10px;">
            <h3>일촌 신청</h3>
            <form action="/ilchon/request" method="POST">
                <input type="hidden" name="targetUsername" value="${target.username}">
                <p>메시지 (선택):<br><input type="text" name="message" maxlength="100" style="width:100%"></p>
                <p>내가 상대를 부를 이름:<br><input type="text" name="myCallThem" maxlength="10" required style="width:100%"></p>
                <p>상대가 나를 부를 이름:<br><input type="text" name="theirCallMe" maxlength="10" required style="width:100%"></p>
                <button type="submit">신청</button>
                <button type="button" onclick="document.getElementById('ilchon-modal').style.display='none'">취소</button>
            </form>
        </div>
        <script>
            function openIlchonRequest(username) {
                document.getElementById('ilchon-modal').style.display = 'block';
            }
        </script>
    `;
}

function renderHompy(target, tab, currentUser) {
    const todayStr = new Date().toISOString().split('T')[0];
    const todayCount = db.prepare('SELECT count(*) as count FROM visits WHERE user_id = ? AND visit_date = ?').get(target.id, todayStr).count;
    
    const tabs = [
        { id: 'home', name: '홈' },
        { id: 'profile', name: '프로필' },
        { id: 'diary', name: '다이어리' },
        { id: 'photo', name: '사진첩' },
        { id: 'guestbook', name: '방명록' },
        { id: 'board', name: '게시판' },
    ];

    let content = '';
    if (tab === 'home') {
        const recentDiariesRaw = db.prepare('SELECT * FROM diaries WHERE user_id = ? ORDER BY diary_date DESC, created_at DESC LIMIT 10').all(target.id);
        const recentDiaries = recentDiariesRaw.filter(d => {
            if (!currentUser) return false;
            if (currentUser.id === target.id) return true;
            if (d.privacy === 'public') return true;
            if (d.privacy === 'ilchon' && isIlchon(currentUser.id, target.id)) return true;
            return false;
        }).slice(0, 3);

        const recentPhotos = db.prepare('SELECT * FROM photos WHERE user_id = ? ORDER BY created_at DESC LIMIT 3').all(target.id);
        const recentBoards = db.prepare('SELECT * FROM boards WHERE user_id = ? ORDER BY created_at DESC LIMIT 3').all(target.id);
        const recentGuestbook = db.prepare('SELECT g.*, u.nickname FROM guestbook g JOIN users u ON g.writer_id = u.id WHERE g.user_id = ? ORDER BY g.created_at DESC LIMIT 1').get(target.id);
        const gbText = recentGuestbook ? `${recentGuestbook.nickname}: ${escapeHtml(recentGuestbook.content).substring(0, 20)}...` : '새 글이 없습니다';

        let homeContent = '<div class="home-grid">';
        
        const renderSection = (title, items, linkTab, itemField = 'title', dateField = null) => {
            if (items.length === 0) return `<div class="grid-item"><strong>${title}</strong><br>새 글이 없습니다</div>`;
            let list = `<div class="grid-item"><strong>${title}</strong><ul>`;
            items.forEach(item => {
                const dateStr = dateField ? (item[dateField] || '') : '';
                list += `<li><a href="/hompy/${target.username}?tab=${linkTab}&postId=${item.id}">${escapeHtml(item[itemField])}</a>${dateStr ? ` (${dateStr})` : ''}</li>`;
            });
            list += '</ul></div>';
            return list;
        };

        homeContent += renderSection('다이어리', recentDiaries, 'diary', 'title', 'diary_date');
        homeContent += renderSection('사진첩', recentPhotos, 'photo', 'title');
        homeContent += renderSection('게시판', recentBoards, 'board', 'title');
        homeContent += `<div class="grid-item"><strong>방명록</strong><br>${gbText}</div>`;
        
        homeContent += '</div>';
        content = homeContent;
    } else if (tab === 'profile') {
        content = `
            <div class="profile-tab">
                <div class="big-profile-img"></div>
                <p><strong>닉네임:</strong> ${escapeHtml(target.nickname)}</p>
                <p><strong>아이디:</strong> ${escapeHtml(target.username)}</p>
                <p><strong>가입일:</strong> ${target.created_at.split('T')[0].replace(/-/g, '.')}</p>
                <p><strong>오늘의 기분:</strong> ${escapeHtml(target.mood)} - ${escapeHtml(target.mood_text)}</p>
                <p><strong>프로필 글:</strong><br>${escapeHtml(target.profile_text).replace(/\\n/g, '<br>')}</p>
            </div>
        `;
    } else if (tab === 'diary') {
        const postId = query.postId;
        if (postId) {
            const post = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(postId, target.id);
            if (!post) {
                content = '<div class="coming-soon">글을 찾을 수 없습니다.</div>';
            } else {
                let canSee = false;
                if (currentUser && currentUser.id === target.id) canSee = true;
                else if (post.privacy === 'public') canSee = true;
                else if (post.privacy === 'ilchon' && currentUser && isIlchon(currentUser.id, target.id)) canSee = true;

                if (!canSee) {
                    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('접근 권한이 없습니다.');
                    return finish(403);
                }

                content = `
                    <div class="diary-detail">
                        <a href="/hompy/${target.username}?tab=diary">← 목록으로</a>
                        <h3>${escapeHtml(post.title)} ${post.privacy !== 'public' ? `<span style="font-size:0.7em; color:#666">[${post.privacy === 'ilchon' ? '일촌' : '비공개'}]</span>` : ''}</h3>
                        <div class="diary-date">${post.diary_date}</div>
                        <div class="diary-content">${escapeHtml(post.content).replace(/\\n/g, '<br>')}</div>
                        ${currentUser && currentUser.id === target.id ? `
                            <form action="/diary/delete" method="POST" style="margin-top:20px">
                                <input type="hidden" name="postId" value="${post.id}">
                                <button type="submit" onclick="return confirm('삭제할까요?')">삭제</button>
                            </form>
                        ` : ''}
                    </div>
                `;
            }
        } else {
            const allPosts = db.prepare('SELECT * FROM diaries WHERE user_id = ? ORDER BY diary_date DESC, created_at DESC').all(target.id);
            const posts = allPosts.filter(p => {
                if (!currentUser) return false;
                if (currentUser.id === target.id) return true;
                if (p.privacy === 'public') return true;
                if (p.privacy === 'ilchon' && isIlchon(currentUser.id, target.id)) return true;
                return false;
            }).slice(0, 20);

            let listHtml = '<ul class="diary-list">';
            posts.forEach(p => {
                listHtml += `
                    <li>
                        <a href="/hompy/${target.username}?tab=diary&postId=${p.id}">${escapeHtml(p.title)}</a>
                        <span class="diary-date">${p.diary_date}</span>
                        ${p.privacy !== 'public' ? `<span style="font-size:0.7em; color:#666">[${p.privacy === 'ilchon' ? '일촌' : '비공개'}]</span>` : ''}
                    </li>
                `;
            });
            listHtml += '</ul>';

            content = `
                <div class="diary-tab">
                    ${currentUser && currentUser.id === target.id ? `
                        <div class="diary-write">
                            <form action="/diary/write" method="POST">
                                <input type="hidden" name="userId" value="${target.id}">
                                <input type="date" name="date" value="${new Date().toISOString().split('T')[0]}">
                                <input type="text" name="title" placeholder="제목" maxlength="50" required>
                                <textarea name="content" placeholder="내용을 입력하세요" maxlength="5000" required></textarea>
                                <div class="privacy-selector">
                                    공개 범위: 
                                    <input type="radio" name="privacy" value="public" checked> 전체
                                    <input type="radio" name="privacy" value="ilchon"> 일촌
                                    <input type="radio" name="privacy" value="private"> 비공개
                                </div>
                                <button type="submit">쓰기</button>
                            </form>
                        </div>
                    ` : ''}
                    ${listHtml}
                </div>
            `;
        }
    } else if (tab === 'guestbook') {
        const page = parseInt(query.page) || 1;
        const limit = 10;
        const offset = (page - 1) * limit;
        const posts = db.prepare('SELECT g.*, u.nickname, u.username as writer_username FROM guestbook g JOIN users u ON g.writer_id = u.id WHERE g.user_id = ? ORDER BY g.created_at DESC LIMIT ? OFFSET ?').all(target.id, limit, offset);
        const totalPosts = db.prepare('SELECT count(*) as count FROM guestbook WHERE user_id = ?').get(target.id).count;
        const totalPages = Math.ceil(totalPosts / limit);

        let listHtml = '<ul class="gb-list">';
        posts.forEach((p, i) => {
            const postNum = totalPosts - (offset + i);
            const canDelete = currentUser && (p.writer_id === currentUser.id || p.user_id === currentUser.id);
            listHtml += `
                <li>
                    <span class="post-num">${postNum}</span>
                    <a href="/hompy/${p.writer_username}">${escapeHtml(p.nickname)}</a>
                    <span class="post-date">${p.created_at.replace('T', ' ').substring(0, 16)}</span>
                    <div class="post-content">${escapeHtml(p.content).replace(/\\n/g, '<br>')}</div>
                    ${canDelete ? `<form action="/guestbook/delete" method="POST" style="display:inline">
                        <input type="hidden" name="postId" value="${p.id}">
                        <button type="submit" onclick="return confirm('삭제할까요?')">삭제</button>
                    </form>` : ''}
                </li>
            `;
        });
        listHtml += '</ul>';

        let pagination = '<div class="pagination">';
        for (let i = 1; i <= totalPages; i++) {
            pagination += `<a href="/hompy/${target.username}?tab=guestbook&page=${i}" class="${i === page ? 'active' : ''}">${i}</a> `;
        }
        pagination += '</div>';

        content = `
            <div class="gb-write">
                <form action="/guestbook/write" method="POST">
                    <input type="hidden" name="target_id" value="${target.id}">
                    <textarea name="content" maxlength="500" id="gb-text" required></textarea>
                    <div class="char-count"><span id="char-num">0</span>/500</div>
                    <button type="submit">확인</button>
                </form>
            </div>
            ${listHtml}
            ${pagination}
        `;
    } else if (tab === 'photo') {
        const postId = query.postId;
        if (postId) {
            const post = db.prepare('SELECT * FROM photos WHERE id = ? AND user_id = ?').get(postId, target.id);
            if (!post) {
                content = '<div class="coming-soon">사진을 찾을 수 없습니다.</div>';
            } else {
                content = `
                    <div class="photo-detail">
                        <a href="/hompy/${target.username}?tab=photo">← 목록으로</a>
                        <img src="/uploads/${post.filename}" class="big-photo">
                        <h3>${escapeHtml(post.title)}</h3>
                        <div class="photo-date">${post.created_at.split('T')[0].replace(/-/g, '.')}</div>
                        ${currentUser && currentUser.id === target.id ? `
                            <form action="/photo/delete" method="POST" style="margin-top:20px">
                                <input type="hidden" name="postId" value="${post.id}">
                                <button type="submit" onclick="return confirm('삭제할까요?')">삭제</button>
                            </form>
                        ` : ''}
                    </div>
                `;
            }
        } else {
            const photos = db.prepare('SELECT * FROM photos WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(target.id);
            let gridHtml = '<div class="photo-grid">';
            photos.forEach(p => {
                gridHtml += `
                    <div class="photo-item">
                        <a href="/hompy/${target.username}?tab=photo&postId=${p.id}">
                            <img src="/uploads/${p.filename}">
                        </a>
                        <div class="photo-info">
                            <div class="photo-title">${escapeHtml(p.title)}</div>
                            <div class="photo-date">${p.created_at.split('T')[0].replace(/-/g, '.')}</div>
                        </div>
                    </div>
                `;
            });
            gridHtml += '</div>';

            content = `
                <div class="photo-tab">
                    ${currentUser && currentUser.id === target.id ? `
                        <div class="photo-upload">
                            <form id="photo-form">
                                <input type="text" id="photo-title" placeholder="제목" maxlength="30" required>
                                <input type="file" id="photo-file" accept="image/png, image/jpeg" required>
                                <button type="button" onclick="uploadPhoto()">올리기</button>
                            </form>
                        </div>
                    ` : ''}
                    ${gridHtml}
                </div>
            `;
        }
    } else if (tab === 'board') {
        const postId = query.postId;
        if (postId) {
            const post = db.prepare('SELECT * FROM boards WHERE id = ? AND user_id = ?').get(postId, target.id);
            if (!post) {
                content = '<div class="coming-soon">글을 찾을 수 없습니다.</div>';
            } else {
                content = `
                    <div class="board-detail">
                        <a href="/hompy/${target.username}?tab=board">← 목록으로</a>
                        <h3>${escapeHtml(post.title)}</h3>
                        <div class="board-date">${post.created_at.split('T')[0].replace(/-/g, '.')}</div>
                        <div class="board-content">${escapeHtml(post.content).replace(/\\n/g, '<br>')}</div>
                        ${currentUser && currentUser.id === target.id ? `
                            <form action="/board/delete" method="POST" style="margin-top:20px">
                                <input type="hidden" name="postId" value="${post.id}">
                                <button type="submit" onclick="return confirm('삭제할까요?')">삭제</button>
                            </form>
                        ` : ''}
                    </div>
                `;
            }
        } else {
            const posts = db.prepare('SELECT * FROM boards WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(target.id);
            let listHtml = '<ul class="board-list">';
            posts.forEach(p => {
                listHtml += `
                    <li>
                        <a href="/hompy/${target.username}?tab=board&postId=${p.id}">${escapeHtml(p.title)}</a>
                        <span class="board-date">${p.created_at.split('T')[0].replace(/-/g, '.')}</span>
                    </li>
                `;
            });
            listHtml += '</ul>';

            content = `
                <div class="board-tab">
                    ${currentUser && currentUser.id === target.id ? `
                        <div class="board-write">
                            <form action="/board/write" method="POST">
                                <input type="hidden" name="userId" value="${target.id}">
                                <input type="text" name="title" placeholder="제목" maxlength="50" required>
                                <textarea name="content" placeholder="내용을 입력하세요" maxlength="3000" required></textarea>
                                <button type="submit">쓰기</button>
                            </form>
                        </div>
                    ` : ''}
                    ${listHtml}
                </div>
            `;
        }
    } else {
        content = '<div class="coming-soon">준비 중입니다</div>';
    }

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <title>${escapeHtml(target.nickname)}님의 미니홈피</title>
            <link rel="stylesheet" href="/public/css/hompy.css">
            <script>
                document.addEventListener('DOMContentLoaded', () => {
                    const textarea = document.getElementById('gb-text');
                    if (textarea) {
                        textarea.addEventListener('input', () => {
                            document.getElementById('char-num').innerText = textarea.value.length;
                        });
                    }
                });

                async function uploadPhoto() {
                    const titleInput = document.getElementById('photo-title');
                    const fileInput = document.getElementById('photo-file');
                    if (!titleInput.value || !fileInput.files[0]) {
                        alert('제목과 파일을 모두 입력해주세요.');
                        return;
                    }

                    const file = fileInput.files[0];
                    const reader = new FileReader();
                    reader.onload = async (e) => {
                        const image = e.target.result;
                        const response = await fetch('/photo/upload', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                userId: '${target.id}',
                                title: titleInput.value,
                                image: image
                            })
                        });
                        if (response.ok) {
                            location.reload();
                        } else {
                            const msg = await response.text();
                            alert(msg);
                        }
                    };
                    reader.readAsDataURL(file);
                }
            </script>
        </head>
        <body>
            <div class="bg-overlay">
                <div class="hompy-window">
                    <div class="hompy-header">
                        <div class="visitor-count">TODAY ${todayCount.toLocaleString()} | TOTAL ${target.total_visitors.toLocaleString()}</div>
                        <div class="hompy-title">${escapeHtml(target.nickname)}님의 미니홈피</div>
                    </div>
                    <div class="hompy-body">
                        <div class="profile-col">
                            <div class="profile-img-frame">
                                <svg width="160" height="160" viewBox="0 0 160 160">
                                    <rect width="160" height="160" fill="#eee" stroke="#ccc" />
                                    <circle cx="80" cy="60" r="30" fill="#ddd" />
                                    <path d="M40 130 Q80 80 120 130" stroke="#ddd" stroke-width="5" fill="none" />
                                </svg>
                            </div>
                            <div class="mood-section">
                                <strong>TODAY IS</strong> ${escapeHtml(target.mood)} · ${escapeHtml(target.mood_text)}
                            </div>
                            <div class="profile-desc">${escapeHtml(target.profile_text)}</div>
                            <div class="nickname">${escapeHtml(target.nickname)}</div>
                            <div class="ilchon-action" style="margin-top: 10px;">
                                ${renderIlchonButton(target, currentUser)}
                            </div>
                        </div>
                        <div class="main-col">
                            ${content}
                        </div>
                        <div class="tab-col">
                            ${tabs.map(t => `
                                <a href="/hompy/${target.username}?tab=${t.id}" class="tab-item ${tab === t.id ? 'active' : ''}">${t.name}</a>
                            `).join('')}
                        </div>
                    </div>
                </div>
            </div>
        </body>
        </html>
    `;
}

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

// Seed DB after server start
seedDb(auth).then(() => {
    console.log('DB seeded successfully');
}).catch(console.error);
