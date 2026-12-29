const { db } = require('../db');
const { escapeHtml, formatNumber, formatDateTime, formatDate } = require('../utils');

function handleHompy(req, res, session) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const idParam = url.pathname.split('/hompy/')[1];
  
  if (!idParam) {
    res.writeHead(302, { 'Location': '/' });
    return res.end();
  }

  const username = idParam === 'me' ? 
    db.prepare('SELECT username FROM users WHERE id = ?').get(session.userId).username : 
    idParam;

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) {
    res.writeHead(404);
    return res.end('사용자를 찾을 수 없습니다.');
  }

  // Update visitor counts
  if (session && session.userId !== user.id) {
    const today = new Date().toISOString().split('T')[0];
    try {
      db.prepare('INSERT INTO visits (user_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(user.id, session.userId, today);
      // Since we just inserted a new record, we increment TOTAL in users table
      db.prepare('UPDATE users SET total_visitors = total_visitors + 1 WHERE id = ?').run(user.id);
    } catch (e) {
      // Already visited today
    }
  }

  const today = new Date().toISOString().split('T')[0];
  const todayCount = db.prepare('SELECT count(*) as count FROM visits WHERE user_id = ? AND visit_date = ?').get(user.id, today).count;
  const totalCount = db.prepare('SELECT total_visitors FROM users WHERE id = ?').get(user.id).total_visitors;

  const tab = url.searchParams.get('tab') || 'home';
  
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(renderHompy(user, todayCount, totalCount, tab, session, url));
}

function renderHompy(user, todayCount, totalCount, tab, session, url) {
  const tabs = [
    { id: 'home', name: '홈' },
    { id: 'profile', name: '프로필' },
    { id: 'diary', name: '다이어리' },
    { id: 'photo', name: '사진첩' },
    { id: 'guestbook', name: '방명록' },
    { id: 'board', name: '게시판' },
  ];

  const tabHtml = tabs.map(t => `
    <div class="tab-item ${t.id === tab ? 'active' : ''}" onclick="location.href='?tab=${t.id}'">
      ${t.name}
    </div>
  `).join('');

  let contentHtml = '';
  if (tab === 'home') {
    contentHtml = renderHomeTab(user, session);
  } else if (tab === 'profile') {
    contentHtml = renderProfileTab(user, session);
  } else if (tab === 'diary') {
    contentHtml = renderDiaryTab(user, session);
  } else if (tab === 'board') {
    contentHtml = renderBoardTab(user, session);
  } else if (tab === 'photo') {
    const photoId = url.searchParams.get('photo_id');
    contentHtml = photoId ? renderPhotoDetail(user, session, photoId) : renderPhotoTab(user, session);
  } else if (tab === 'guestbook') {
    const page = parseInt(url.searchParams.get('page')) || 1;
    contentHtml = renderGuestbookTab(user, session, page);
  } else {
    contentHtml = `<div class="construction">준비 중입니다.</div>`;
  }

  // Ilchon button status
  let ilchonButtonHtml = '';
  if (session && session.userId !== user.id) {
    const ilchon = db.prepare('SELECT nickname FROM ilchon WHERE user_id = ? AND friend_id = ?').get(session.userId, user.id);
    if (ilchon) {
      ilchonButtonHtml = `<div class="ilchon-status">일촌 · ${escapeHtml(ilchon.nickname)}</div>`;
    } else {
      const request = db.prepare('SELECT status FROM ilchon_requests WHERE ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)) AND status = \'pending\'').get(session.userId, user.id, user.id, session.userId);
      if (request) {
        ilchonButtonHtml = `<div class="ilchon-status">신청 중</div>`;
      } else {
        ilchonButtonHtml = `
          <button class="ilchon-btn" onclick="showIlchonRequestModal('${user.username}')">일촌 맺기</button>
          <div id="ilchonModal" class="modal" style="display:none">
            <div class="modal-content">
              <h3>일촌 신청</h3>
              <form action="/ilchon/request" method="POST">
                <input type="hidden" name="targetUsername" value="${user.username}">
                <textarea name="message" placeholder="신청 메시지(0~100자)" maxlength="100"></textarea>
                <input type="text" name="fromNickname" placeholder="내가 상대를 부를 이름(1~10자)" maxlength="10" required>
                <input type="text" name="toNickname" placeholder="상대가 나를 부를 이름(1~10자)" maxlength="10" required>
                <div class="modal-btns">
                  <button type="submit">신청</button>
                  <button type="button" onclick="document.getElementById('ilchonModal').style.display='none'">취소</button>
                </div>
              </form>
            </div>
          </div>
          <script>
            function showIlchonRequestModal(username) {
              document.getElementById('ilchonModal').style.display = 'block';
            }
          </script>
        `;
      }
    }
  }

  // Surfing
  const friends = db.prepare(`
    SELECT u.username, i.nickname 
    FROM ilchon i 
    JOIN users u ON i.friend_id = u.id 
    WHERE i.user_id = ?
  `).all(user.id);

  const surfingOptions = friends.map(f => `<option value="/hompy/${f.username}">${escapeHtml(f.nickname)}(${escapeHtml(f.username)})</option>`).join('');
  const surfingHtml = `
    <div class="surfing-box">
      <select onchange="if(this.value) location.href=this.value">
        <option value="">일촌 파도타기</option>
        ${surfingOptions}
      </select>
      <button onclick="location.href='/hompy/${user.username}/random'">랜덤 파도타기</button>
    </div>
  `;

  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(user.nickname)}님의 미니홈피</title>
      <link rel="stylesheet" href="/public/css/style.css">
    </head>
    <body class="hompy-body">
      <div class="hompy-window">
        <div class="hompy-header">
          <div class="visitor-counts">TODAY ${formatNumber(todayCount)} | TOTAL ${formatNumber(totalCount)}</div>
          <div class="hompy-title">${escapeHtml(user.homepage_title || user.nickname + '님의 미니홈피')}</div>
        </div>
        <div class="hompy-main">
          <div class="profile-col">
            <div class="profile-img-frame">
              <div class="profile-img-default"></div>
            </div>
            <div class="mood-box">
              <strong>TODAY IS</strong> ${escapeHtml(user.mood)} · ${escapeHtml(user.mood_text)}
            </div>
            <div class="profile-text">${escapeHtml(user.profile_text)}</div>
            <div class="nickname">${escapeHtml(user.nickname)}</div>
            ${ilchonButtonHtml}
            <div style="margin-top: auto">${surfingHtml}</div>
          </div>
          <div class="content-area">
            ${contentHtml}
          </div>
          <div class="tab-col">
            ${tabHtml}
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}

function renderHomeTab(user, session) {
  const viewerId = session ? session.userId : null;
  // Guestbook recent posts
  const recentGuestbook = db.prepare(`
    SELECT g.content, u.nickname, g.created_at 
    FROM guestbook g 
    JOIN users u ON g.author_id = u.id 
    WHERE g.user_id = ? 
    ORDER BY g.created_at DESC LIMIT 3
  `).all(user.id);

  const recentDiary = db.prepare(`
    SELECT title, created_at FROM diary 
    WHERE user_id = ? 
    AND (
      visibility = 'all' 
      OR (visibility = 'ilchon' AND EXISTS (SELECT 1 FROM ilchon WHERE user_id = ? AND friend_id = ?))
      OR (visibility = 'private' AND ? = ?)
    )
    ORDER BY created_at DESC LIMIT 3
  `).all(user.id, viewerId, user.id, viewerId, user.id);

  const recentPhotos = db.prepare(`
    SELECT title, created_at FROM photos WHERE user_id = ? ORDER BY created_at DESC LIMIT 3
  `).all(user.id);

  const recentBoard = db.prepare(`
    SELECT title, created_at FROM board WHERE user_id = ? ORDER BY created_at DESC LIMIT 3
  `).all(user.id);

  const renderSummary = (posts, type) => {
    if (posts.length === 0) return '새 글이 없습니다';
    return posts.map(p => {
      const title = p.title || p.content;
      const nickname = p.nickname ? `${p.nickname}: ` : '';
      return `<div class="summary-item">
        <a href="?tab=${type}">${escapeHtml(nickname)}${escapeHtml(title.substring(0, 20))}...</a> 
        <span class="summary-date">(${formatDate(p.created_at)})</span>
      </div>`;
    }).join('');
  };

  return `
    <div class="home-grid">
      <div class="home-card">
        <h3>다이어리</h3>
        <div class="summary">${renderSummary(recentDiary, 'diary')}</div>
      </div>
      <div class="home-card">
        <h3>사진첩</h3>
        <div class="summary">${renderSummary(recentPhotos, 'photo')}</div>
      </div>
      <div class="home-card">
        <h3>게시판</h3>
        <div class="summary">${renderSummary(recentBoard, 'board')}</div>
      </div>
      <div class="home-card">
        <h3>방명록</h3>
        <div class="summary">${renderSummary(recentGuestbook, 'guestbook')}</div>
      </div>
    </div>
  `;
}

function renderProfileTab(user, session) {
  const isOwner = session && session.userId === user.id;
  return `
    <div class="profile-detail">
      <div class="profile-img-frame large">
        <div class="profile-img-default"></div>
      </div>
      <div class="profile-info">
        ${isOwner ? `
          <form action="/profile/update" method="POST" class="profile-edit-form">
            <input type="hidden" name="userId" value="${user.username}">
            <div class="edit-item">
              <label>홈피 제목:</label>
              <input type="text" name="title" value="${escapeHtml(user.nickname + '님의 미니홈피')}" maxlength="20" required>
            </div>
            <div class="edit-item">
              <label>오늘의 기분:</label>
              <select name="mood">
                ${['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'].map(m => 
                  `<option value="${m}" ${user.mood === m ? 'selected' : ''}>${m}</option>`
                ).join('')}
              </select>
            </div>
            <div class="edit-item">
              <label>프로필 글:</label>
              <textarea name="profileText" maxlength="200">${escapeHtml(user.profile_text || '')}</textarea>
            </div>
            <button type="submit">저장</button>
          </form>
        ` : `
          <p><strong>닉네임:</strong> ${escapeHtml(user.nickname)}</p>
          <p><strong>아이디:</strong> ${escapeHtml(user.username)}</p>
          <p><strong>가입일:</strong> ${formatDate(user.created_at)}</p>
          <p><strong>오늘의 기분:</strong> ${escapeHtml(user.mood)}</p>
          <p><strong>프로필 글:</strong><br>${escapeHtml(user.profile_text)}</p>
        `}
      </div>
    </div>
  `;
}

function renderDiaryTab(user, session) {
  const isOwner = session && session.userId === user.id;
  const viewerId = session ? session.userId : null;

  const posts = db.prepare(`
    SELECT * FROM diary 
    WHERE user_id = ? 
    AND (
      visibility = 'all' 
      OR (visibility = 'ilchon' AND EXISTS (SELECT 1 FROM ilchon WHERE user_id = ? AND friend_id = ?))
      OR (visibility = 'private' AND ? = ?)
    )
    ORDER BY created_at DESC LIMIT 20
  `).all(user.id, viewerId, user.id, viewerId, user.id);

  const listHtml = posts.map(p => `
    <div class="diary-item">
      <div class="diary-meta">
        <span class="diary-date">${formatDate(p.created_at)}</span>
        <span class="visibility-tag ${p.visibility}">${p.visibility === 'all' ? '전체' : p.visibility === 'ilchon' ? '일촌' : '비공개'}</span>
        ${isOwner ? `<button class="delete-btn" onclick="if(confirm('삭제할까요?')) location.href='/diary/delete?id=${p.id}'">삭제</button>` : ''}
      </div>
      <div class="diary-title">${escapeHtml(p.title)}</div>
      <div class="diary-content">${escapeHtml(p.content).replace(/\\n/g, '<br>')}</div>
    </div>
  `).join('') || '작성된 다이어리가 없습니다.';

  return `
    <div class="diary-container">
      ${isOwner ? `
        <div class="diary-write">
          <form action="/diary/write" method="POST">
            <input type="hidden" name="user_id" value="${user.username}">
            <input type="text" name="title" placeholder="제목" maxlength="50" required>
            <textarea name="content" placeholder="내용을 입력하세요." maxlength="5000" required></textarea>
            <div class="visibility-select">
              공개 범위: 
              <label><input type="radio" name="visibility" value="all" checked> 전체</label>
              <label><input type="radio" name="visibility" value="ilchon"> 일촌</label>
              <label><input type="radio" name="visibility" value="private"> 비공개</label>
            </div>
            <button type="submit">확인</button>
          </form>
        </div>
      ` : ''}
      <div class="diary-list">${listHtml}</div>
    </div>
  `;
}

function renderBoardTab(user, session) {
  const isOwner = session && session.userId === user.id;
  const posts = db.prepare(`
    SELECT * FROM board WHERE user_id = ? ORDER BY created_at DESC LIMIT 20
  `).all(user.id);

  const listHtml = posts.map(p => `
    <div class="board-item">
      <div class="board-meta">
        <span class="board-date">${formatDate(p.created_at)}</span>
        ${isOwner ? `<button class="delete-btn" onclick="if(confirm('삭제할까요?')) location.href='/board/delete?id=${p.id}'">삭제</button>` : ''}
      </div>
      <div class="board-title">${escapeHtml(p.title)}</div>
      <div class="board-content">${escapeHtml(p.content).replace(/\\n/g, '<br>')}</div>
    </div>
  `).join('') || '작성된 게시글이 없습니다.';

  return `
    <div class="board-container">
      ${isOwner ? `
        <div class="board-write">
          <form action="/board/write" method="POST">
            <input type="hidden" name="user_id" value="${user.username}">
            <input type="text" name="title" placeholder="제목" maxlength="50" required>
            <textarea name="content" placeholder="내용을 입력하세요." maxlength="3000" required></textarea>
            <button type="submit">확인</button>
          </form>
        </div>
      ` : ''}
      <div class="board-list">${listHtml}</div>
    </div>
  `;
}

function renderPhotoTab(user, session) {
  const isOwner = session && session.userId === user.id;
  const photos = db.prepare(`
    SELECT p.*, (SELECT count(*) FROM photo_comments WHERE photo_id = p.id) as comment_count
    FROM photos p WHERE p.user_id = ? ORDER BY p.created_at DESC LIMIT 30
  `).all(user.id);

  const gridHtml = photos.map(p => `
    <div class="photo-grid-item">
      <a href="?tab=photo&photo_id=${p.id}">
        <div class="photo-thumb" style="background-image: url('/public/photos/${p.file_path}')"></div>
        <div class="photo-thumb-info">
          ${escapeHtml(p.title)} [${p.comment_count}]<br>
          ${formatDate(p.created_at)}
        </div>
      </a>
    </div>
  `).join('') || '올린 사진이 없습니다.';

  return `
    <div class="photo-container">
      ${isOwner ? `
        <div class="photo-upload">
          <form id="photoForm" enctype="multipart/form-data">
            <input type="hidden" name="userId" value="${user.username}">
            <input type="text" id="photoTitle" name="title" placeholder="사진 제목" maxlength="30" required>
            <input type="file" id="photoFile" accept="image/png, image/jpeg" required>
            <button type="button" onclick="uploadPhoto()">올리기</button>
          </form>
        </div>
        <script>
          async function uploadPhoto() {
            const title = document.getElementById('photoTitle').value;
            const fileInput = document.getElementById('photoFile');
            const userId = document.getElementsByName('userId')[0].value;
            if (!title || !fileInput.files[0]) return alert('제목과 사진을 입력해 주세요.');
            
            const file = fileInput.files[0];
            if (file.size > 204800) return alert('사진 크기는 200KB 이하여야 합니다.');
            
            const reader = new FileReader();
            reader.onload = async (e) => {
              const base64Data = e.target.result;
              const res = await fetch('/photos/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, title, base64Data })
              });
              if (res.ok) {
                location.reload();
              } else {
                const errText = await res.text();
                alert(errText);
              }
            };
            reader.readAsDataURL(file);
          }
        </script>
      ` : ''}
      <div class="photo-grid">${gridHtml}</div>
    </div>
  `;
}

function renderPhotoDetail(user, session, photoId) {
  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(photoId);
  if (!photo) return '사진을 찾을 수 없습니다.';
  
  const isOwner = session && session.userId === photo.user_id;
  const comments = db.prepare(`
    SELECT c.*, u.nickname 
    FROM photo_comments c 
    JOIN users u ON c.author_id = u.id 
    WHERE c.photo_id = ? 
    ORDER BY c.created_at ASC
  `).all(photoId);

  const commentsHtml = comments.map(c => `
    <div class="photo-comment-item">
      <div class="photo-comment-meta">
        <a href="/hompy/${db.prepare('SELECT username FROM users WHERE id = ?').get(c.author_id).username}">${escapeHtml(c.nickname)}</a>
        <span class="photo-comment-date">${formatDateTime(c.created_at)}</span>
        ${(session && (session.userId === c.author_id || session.userId === photo.user_id)) ? 
          `<button class="delete-btn" onclick="if(confirm('삭제할까요?')) location.href='/photos/comment/delete?id=${c.id}&photo_id=${photoId}'">삭제</button>` : ''}
      </div>
      <div class="photo-comment-content">${escapeHtml(c.content)}</div>
    </div>
  `).join('') || '댓글이 없습니다.';

  return `
    <div class="photo-detail-container">
      <div class="photo-detail-main">
        <img src="/public/photos/${photo.file_path}" class="photo-detail-img">
        <div class="photo-detail-info">
          <h3>${escapeHtml(photo.title)}</h3>
          <p>${formatDate(photo.created_at)}</p>
          ${isOwner ? `<button class="delete-btn" onclick="if(confirm('삭제할까요?')) location.href='/photos/delete?id=${photo.id}'">삭제</button>` : ''}
        </div>
      </div>
      <div class="photo-comments-section">
        <h4>댓글</h4>
        <div class="photo-comments-list">${commentsHtml}</div>
        ${session ? `
          <form action="/photos/comment/write" method="POST" class="photo-comment-write">
            <input type="hidden" name="photo_id" value="${photo.id}">
            <input type="text" name="content" placeholder="댓글을 입력하세요 (최대 100자)" maxlength="100" required>
            <button type="submit">확인</button>
          </form>
        ` : ''}
      </div>
    </div>
  `;
}

function renderGuestbookTab(user, session, page) {
  return `
    <div class="guestbook-container">
      <div class="guestbook-write">
        <form action="/guestbook/write" method="POST">
          <input type="hidden" name="user_id" value="${user.id}">
          <textarea name="content" maxlength="500" placeholder="방명록을 남겨주세요." required></textarea>
          <div class="char-count">0/500</div>
          <button type="submit">확인</button>
        </form>
      </div>
      <div class="guestbook-list">
        ${renderGuestbookList(user, session, page)}
      </div>
    </div>
  `;
}

function renderGuestbookList(user, session, page) {
  const limit = 10;
  const offset = (page - 1) * limit;
  
  const posts = db.prepare(`
    SELECT g.id, g.content, u.nickname, u.id as author_id, g.created_at 
    FROM guestbook g 
    JOIN users u ON g.author_id = u.id 
    WHERE g.user_id = ? 
    ORDER BY g.created_at DESC LIMIT ? OFFSET ?
  `).all(user.id, limit, offset);

  const totalPosts = db.prepare('SELECT count(*) as count FROM guestbook WHERE user_id = ?').get(user.id).count;
  const totalPages = Math.ceil(totalPosts / limit);

  const postsHtml = posts.map((p, idx) => `
    <div class="guestbook-item">
      <div class="guestbook-meta">
        <span class="post-num">${totalPosts - (offset + idx)}</span>
        <a href="/hompy/${db.prepare('SELECT username FROM users WHERE id = ?').get(p.author_id).username}" class="author-name">${escapeHtml(p.nickname)}</a>
        <span class="post-date">${formatDateTime(p.created_at)}</span>
        ${(session && (session.userId === p.author_id || session.userId === user.id)) ? 
          `<button class="delete-btn" onclick="if(confirm('삭제할까요?')) location.href='/guestbook/delete?id=${p.id}'">삭제</button>` : ''}
      </div>
      <div class="guestbook-content">${escapeHtml(p.content)}</div>
    </div>
  `).join('');

  let paginationHtml = '';
  if (totalPages > 1) {
    paginationHtml = `<div class="pagination">`;
    for (let i = 1; i <= totalPages; i++) {
      paginationHtml += `<a href="?tab=guestbook&page=${i}" class="${i === page ? 'active' : ''}">${i}</a> `;
    }
    paginationHtml += `</div>`;
  }

  return `
    <div class="posts-wrapper">
      ${postsHtml}
      ${paginationHtml}
    </div>
  `;
}

function handleRandomSurfing(req, res, session) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const username = url.pathname.split('/hompy/')[1].split('/')[0];
  const user = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (!user) {
    res.writeHead(404);
    return res.end('사용자를 찾을 수 없습니다.');
  }

  const friends = db.prepare(`
    SELECT friend_id FROM ilchon WHERE user_id = ?
  `).all(user.id);

  if (friends.length === 0) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('갈 곳이 없어요');
  }

  const eligibleFriends = friends.filter(f => f.friend_id !== session.userId);
  if (eligibleFriends.length === 0) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('갈 곳이 없어요');
  }

  const randomFriend = eligibleFriends[Math.floor(Math.random() * eligibleFriends.length)];
  const friendUsername = db.prepare('SELECT username FROM users WHERE id = ?').get(randomFriend.friend_id).username;

  res.writeHead(302, { 'Location': `/hompy/${friendUsername}` });
  res.end();
}

module.exports = {
  handleHompy,
  handleRandomSurfing
};
