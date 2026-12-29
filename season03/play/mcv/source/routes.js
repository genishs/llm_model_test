const crypto = require('crypto');
const auth = require('./auth');
const { escapeHtml } = require('./utils');

function parseCookies(cookieHeader) {
  const cookies = {};
  if (cookieHeader) {
    cookieHeader.split(';').forEach(cookie => {
      const [key, value] = cookie.trim().split('=');
      if (key && value) cookies[key] = value;
    });
  }
  return cookies;
}

function getSessionUserId(cookies, db) {
  const sessionId = cookies.session;
  if (!sessionId) return null;
  const stmt = db.prepare('SELECT user_id FROM sessions WHERE session_id = ? AND expired_at > ?');
  const now = new Date().toISOString();
  const row = stmt.get(sessionId, now);
  return row ? row.user_id : null;
}

function invalidateSession(db, sessionId) {
  if (sessionId) {
    db.prepare('DELETE FROM sessions WHERE session_id = ?').run(sessionId);
  }
}

function getUserById(db, userId) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

function getGuestbooksByUserId(db, userId, page = 1, perPage = 10) {
  const offset = (page - 1) * perPage;
  const rows = db.prepare(`
    SELECT g.id, g.content, g.created_at, g.visitor_id, u.nickname as visitor_nickname
    FROM guestbooks g
    JOIN users u ON g.visitor_id = u.id
    WHERE g.user_id = ?
    ORDER BY g.id DESC
    LIMIT ? OFFSET ?
  `).all(userId, perPage, offset);

  const total = db.prepare('SELECT COUNT(*) as count FROM guestbooks WHERE user_id = ?').get(userId).count;
  const totalPages = Math.ceil(total / perPage);

  return { rows, total, page, totalPages };
}

function getTodayVisits(db, userId) {
  const now = new Date();
  const kst = new Date(now.getTime() + (9 * 60 * 60 * 1000));
  const dateStr = `${kst.getFullYear()}.${String(kst.getMonth()+1).padStart(2,'0')}.${String(kst.getDate()).padStart(2,'0')}`;
  const count = db.prepare('SELECT COUNT(*) as count FROM visits WHERE user_id = ? AND visit_date = ?').get(userId, dateStr).count;
  return count;
}

function getTotalVisits(db, userId) {
  const count = db.prepare('SELECT COUNT(DISTINCT visitor_id) as count FROM visits WHERE user_id = ?').get(userId).count;
  return count;
}

function recordVisit(db, userId, visitorId) {
  if (userId === visitorId) return; // 주인 방문은 세지 않음
  const now = new Date();
  const kst = new Date(now.getTime() + (9 * 60 * 60 * 1000));
  const dateStr = `${kst.getFullYear()}.${String(kst.getMonth()+1).padStart(2,'0')}.${String(kst.getDate()).padStart(2,'0')}`;

  const existing = db.prepare('SELECT * FROM visits WHERE user_id = ? AND visitor_id = ? AND visit_date = ?').get(userId, visitorId, dateStr);
  if (!existing) {
    db.prepare('INSERT INTO visits (user_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(userId, visitorId, dateStr);
  }
}

function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const kst = new Date(d.getTime() + (9 * 60 * 60 * 1000));
  const year = kst.getFullYear();
  const month = String(kst.getMonth() + 1).padStart(2, '0');
  const day = String(kst.getDate()).padStart(2, '0');
  const hours = String(kst.getHours()).padStart(2, '0');
  const minutes = String(kst.getMinutes()).padStart(2, '0');
  return `${year}.${month}.${day} ${hours}:${minutes}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const kst = new Date(d.getTime() + (9 * 60 * 60 * 1000));
  const year = kst.getFullYear();
  const month = String(kst.getMonth() + 1).padStart(2, '0');
  const day = String(kst.getDate()).padStart(2, '0');
  return `${year}.${month}.${day}`;
}

function getDiaryEntries(db, userId, limit = 3) {
  return db.prepare(`
    SELECT id, title, diary_date, created_at
    FROM diary
    WHERE user_id = ?
    ORDER BY diary_date DESC, id DESC
    LIMIT ?
  `).all(userId, limit);
}

function getPhotos(db, userId, limit = 30) {
  return db.prepare(`
    SELECT id, filename, title, created_at
    FROM photos
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT ?
  `).all(userId, limit);
}

function getPhotoComments(db, photoId) {
  return db.prepare(`
    SELECT pc.id, pc.content, pc.created_at, u.nickname
    FROM photo_comments pc
    JOIN users u ON pc.user_id = u.id
    WHERE pc.photo_id = ?
    ORDER BY pc.id ASC
  `).all(photoId);
}

function getPhotoCommentCount(db, photoId) {
  return db.prepare('SELECT COUNT(*) as count FROM photo_comments WHERE photo_id = ?').get(photoId).count;
}

function getBoardPosts(db, userId, limit = 3) {
  return db.prepare(`
    SELECT id, title, created_at
    FROM board
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT ?
  `).all(userId, limit);
}

function homeTabContent(db, userId, visitorId) {
  // 방명록 최근 2개
  const guestbooks = db.prepare(`
    SELECT content, created_at
    FROM guestbooks
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 2
  `).all(userId);

  const gbHtml = guestbooks.length > 0
    ? guestbooks.map(g => `<div class="post-item"><div class="post-content">${escapeHtml(g.content)}</div><div class="post-date">${formatDate(g.created_at)}</div></div>`).join('')
    : '<div class="post-item">새 글이 없습니다</div>';

  // 다이어리 최근 3개 (privacy 필터링)
  const diaries = getDiaryEntriesWithPrivacy(db, userId, visitorId, 3);
  const diaryHtml = diaries.length > 0
    ? diaries.map(d => `<div class="post-item"><a href="/hompy/${userId}?tab=diary&entry=${d.id}">${escapeHtml(d.title)}</a><div class="post-date">${formatDate(d.diary_date)}</div></div>`).join('')
    : '<div class="post-item">새 글이 없습니다</div>';

  // 사진첩 최근 3개
  const photos = getPhotos(db, userId, 3);
  const photoHtml = photos.length > 0
    ? photos.map(p => `<div class="post-item"><a href="/hompy/${userId}?tab=photo&view=${p.id}">${escapeHtml(p.title)}</a><div class="post-date">${formatDate(p.created_at)}</div></div>`).join('')
    : '<div class="post-item">새 글이 없습니다</div>';

  // 게시판 최근 3개
  const boards = getBoardPosts(db, userId, 3);
  const boardHtml = boards.length > 0
    ? boards.map(b => `<div class="post-item"><a href="/hompy/${userId}?tab=board&view=${b.id}">${escapeHtml(b.title)}</a><div class="post-date">${formatDate(b.created_at)}</div></div>`).join('')
    : '<div class="post-item">새 글이 없습니다</div>';

  return `
    <div class="home-grid">
      <div class="home-cell">
        <h3>방명록</h3>
        ${gbHtml}
      </div>
      <div class="home-cell">
        <h3>다이어리</h3>
        ${diaryHtml}
      </div>
      <div class="home-cell">
        <h3>사진첩</h3>
        ${photoHtml}
      </div>
      <div class="home-cell">
        <h3>게시판</h3>
        ${boardHtml}
      </div>
    </div>
  `;
}

function profileTabContent(user, visitorId) {
  const isOwner = visitorId === user.id;
  const moods = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
  
  let editFormHtml = '';
  if (isOwner) {
    editFormHtml = `
      <div class="profile-edit-form">
        <h3>프로필 수정</h3>
        <form action="/profile/edit" method="POST">
          <label>홈피 제목: <input type="text" name="title" value="${escapeHtml(user.title)}" maxlength="20" required></label><br>
          <label>기분: 
            <select name="mood">
              ${moods.map(m => `<option value="${m}" ${user.mood === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </label><br>
          <label>프로필 글: <textarea name="profile_text" maxlength="200">${escapeHtml(user.profile_text)}</textarea></label><br>
          <button type="submit">저장</button>
        </form>
      </div>
    `;
  }
  
  return `
    <div class="profile-page">
      <div class="profile-big-pic">${renderDefaultProfilePic()}</div>
      <div class="profile-info">
        <p><strong>닉네임:</strong> ${escapeHtml(user.nickname)}</p>
        <p><strong>아이디:</strong> ${escapeHtml(user.id)}</p>
        <p><strong>가입일:</strong> ${formatDate(user.created_at)}</p>
        <p><strong>오늘의 기분:</strong> ${escapeHtml(user.mood)}</p>
        <p><strong>프로필 글:</strong></p>
        <div class="profile-text-full">${escapeHtml(user.profile_text).replace(/\n/g, '<br>')}</div>
      </div>
      ${editFormHtml}
    </div>
  `;
}

function guestbookTabContent(db, userId, visitorId, cookies, page) {
  const pageNum = parseInt(page) || 1;
  const { rows, total, page: currentPage, totalPages } = getGuestbooksByUserId(db, userId, pageNum);

  let formHtml = '';
  if (visitorId) {
    formHtml = `
      <div class="guestbook-form">
        <textarea id="guestbook-content" maxlength="500" placeholder="방명록을 escrever하세요 (500자 이내)"></textarea>
        <div class="char-count">0/500</div>
        <button id="guestbook-submit">확인</button>
        <div id="guestbook-error" class="error-msg"></div>
      </div>
    `;
  }

  let listHtml = '';
  if (rows.length > 0) {
    listHtml = rows.map((g, i) => {
      const canDelete = g.visitor_id === visitorId || g.user_id === visitorId;
      const deleteBtn = canDelete
        ? `<button class="delete-btn" data-id="${g.id}">삭제</button>`
        : '';
      return `
        <div class="guestbook-entry">
          <span class="gb-number">${total - (currentPage - 1) * 10 - i}</span>
          <span class="gb-author"><a href="/hompy/${g.visitor_id}">${escapeHtml(g.visitor_nickname)}</a></span>
          <span class="gb-time">${formatDateTime(g.created_at)}</span>
          <div class="gb-content">${escapeHtml(g.content)}</div>
          ${deleteBtn}
        </div>
      `;
    }).join('');
  } else {
    listHtml = '<div class="no-guestbooks">방명록이 없습니다.</div>';
  }

  let paginationHtml = '';
  if (totalPages > 1) {
    paginationHtml = '<div class="pagination">';
    for (let p = 1; p <= totalPages; p++) {
      paginationHtml += `      <a href="/hompy/${userId}?tab=guestbook&page=${p}" class="${p === pageNum ? 'active' : ''}">${p}</a>`;
    }
    paginationHtml += '</div>';
  }

  return `
    ${formHtml}
    <div class="guestbook-list">${listHtml}</div>
    ${paginationHtml}
  `;
}

function renderDefaultProfilePic() {
  return `
    <svg class="profile-pic" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
      <rect width="160" height="160" fill="#e8f4ff" stroke="#b0d4f1" stroke-width="2" rx="8"/>
      <circle cx="80" cy="60" r="25" fill="#ffd8b0" stroke="#f0b080" stroke-width="1"/>
      <ellipse cx="80" cy="130" rx="35" ry="25" fill="#ffd8b0" stroke="#f0b080" stroke-width="1"/>
      <circle cx="72" cy="55" r="3" fill="#333"/>
      <circle cx="88" cy="55" r="3" fill="#333"/>
      <path d="M75 65 Q80 70 85 65" stroke="#e08080" stroke-width="1.5" fill="none"/>
    </svg>
  `;
}

function renderMiniHompyWindow(userId, tab, visitorId, db, cookies, query) {
  const user = getUserById(db, userId);
  if (!user) return null;

  recordVisit(db, userId, visitorId || userId);

  const todayCount = getTodayVisits(db, userId);
  const totalCount = getTotalVisits(db, userId);

  let tabContent = '';
  switch (tab) {
    case 'home':
      tabContent = homeTabContent(db, userId, visitorId);
      break;
    case 'profile':
      tabContent = profileTabContent(user, visitorId);
      break;
    case 'guestbook':
      tabContent = guestbookTabContent(db, userId, visitorId, cookies, query.page);
      break;
    case 'diary':
      tabContent = diaryTabContent(db, userId, visitorId, query.entry);
      break;
    case 'photo':
      tabContent = photoTabContent(db, userId, visitorId, query.view);
      break;
    case 'board':
      tabContent = boardTabContent(db, userId, visitorId, query.view);
      break;
    default:
      tabContent = homeTabContent(db, userId);
  }

  const tabItems = [
    { name: '홈', value: 'home' },
    { name: '프로필', value: 'profile' },
    { name: '다이어리', value: 'diary' },
    { name: '사진첩', value: 'photo' },
    { name: '방명록', value: 'guestbook' },
    { name: '게시판', value: 'board' }
  ];

  const tabHtml = tabItems.map(t => {
    const active = t.value === tab ? ' active-tab' : '';
    return `<a href="/hompy/${userId}?tab=${t.value}" class="tab-item${active}">${t.name}</a>`;
  }).join('');

  const sharedCss = `
    <style>
      .minihompy-window { width: 900px; height: 600px; margin: 20px auto; background: #b0d4f1; border-radius: 12px; overflow: hidden; font-size: 12px; font-family: 'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; }
      .top-bar { height: 44px; background: #e8f4ff; border-bottom: 1px solid #b0d4f1; display: flex; align-items: center; justify-content: space-between; padding: 0 15px; }
      .visitor-stats { font-size: 11px; color: #666; }
      .hompy-title { font-size: 13px; font-weight: bold; color: #333; }
      .hompy-body { display: flex; height: 556px; }
      .profile-sidebar { width: 190px; background: #f0f8ff; border-right: 1px solid #b0d4f1; padding: 15px; text-align: center; }
      .profile-pic { width: 160px; height: 160px; }
      .mood-section { margin: 15px 0; }
      .mood-label { font-size: 10px; color: #888; }
      .mood-text { font-size: 11px; color: #ff8c42; }
      .profile-text-sidebar { font-size: 10px; color: #666; margin: 10px 0; max-height: 60px; overflow: hidden; }
      .nickname-sidebar { font-size: 13px; font-weight: bold; color: #333; }
      .main-content { flex: 1; background: #fff; margin: 10px; border-radius: 8px; padding: 15px; overflow-y: auto; border: 1px solid #e0e8f0; }
      .tab-menu { width: 70px; background: #e8f4ff; border-left: 1px solid #b0d4f1; display: flex; flex-direction: column; }
      .tab-item { padding: 10px 5px; text-align: center; cursor: pointer; color: #666; text-decoration: none; font-size: 11px; border-bottom: 1px solid #d0e0f0; }
      .tab-item:hover { background: #d0e8ff; }
      .tab-item.active-tab { background: #fff; color: #ff8c42; font-weight: bold; border-right: 2px solid #fff; }
      .home-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .home-cell { border: 1px dashed #d0e0f0; border-radius: 8px; padding: 10px; }
      .home-cell h3 { font-size: 12px; margin: 0 0 8px 0; color: #ff8c42; }
      .post-item { font-size: 11px; margin: 5px 0; }
      .post-date { color: #888; font-size: 10px; }
      .ready-message { text-align: center; color: #888; padding: 40px; }
      .error-msg { color: #c00; font-size: 11px; margin-top: 5px; }
      .diary-form, .board-form, .photo-upload-form, .comment-form { margin-bottom: 15px; padding: 10px; background: #f9f9f9; border-radius: 6px; }
      .diary-form input, .diary-form textarea, .board-form input, .board-form textarea, .comment-form input { width: 100%; padding: 6px; margin: 5px 0; border: 1px solid #ccc; border-radius: 4px; font-size: 11px; box-sizing: border-box; }
      .diary-form button, .board-form button, .photo-upload-form button, .comment-form button { padding: 6px 15px; background: #ff8c42; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 11px; }
      .diary-list, .board-list { }
      .diary-entry-list, .board-entry-list { padding: 8px; border-bottom: 1px solid #f0f0f0; }
      .diary-entry-list a, .board-entry-list a { color: #ff8c42; text-decoration: none; }
      .diary-entry-detail, .board-entry-detail { padding: 10px; }
      .diary-entry-detail h3, .board-entry-detail h3 { font-size: 14px; margin: 0 0 5px 0; }
      .diary-content, .board-content { margin: 10px 0; line-height: 1.5; }
      .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .photo-grid-item { border: 1px solid #e0e8f0; border-radius: 6px; padding: 8px; text-align: center; }
      .photo-thumb { width: 100%; height: 100px; object-fit: cover; border-radius: 4px; background: #f0f8ff; }
      .photo-grid-title { font-size: 11px; margin: 5px 0; }
      .photo-grid-date { font-size: 10px; color: #888; }
      .photo-comment-count { font-size: 10px; color: #ff8c42; }
      .photo-detail { text-align: center; }
      .photo-large img { max-width: 100%; max-height: 300px; border-radius: 8px; background: #f0f8ff; }
      .photo-title { font-size: 14px; font-weight: bold; margin: 10px 0; }
      .photo-comments-section { margin-top: 20px; text-align: left; }
      .photo-comment { padding: 8px; border-bottom: 1px solid #f0f0f0; font-size: 11px; }
      .comment-author { color: #ff8c42; }
      .comment-time { color: #888; font-size: 10px; margin-left: 5px; }
      .comment-content { margin: 5px 0; }
      .delete-btn, .delete-photo-btn, .delete-comment-btn { padding: 4px 10px; background: #f0f0f0; border: 1px solid #ccc; border-radius: 4px; cursor: pointer; font-size: 10px; color: #666; }
      .no-diary, .no-photos, .no-comments, .no-guestbooks { text-align: center; color: #888; padding: 20px; }
      .char-count { font-size: 10px; color: #888; text-align: right; }
      .ilchon-section { margin: 10px 0; font-size: 11px; }
      .ilchon-btn { padding: 5px 10px; background: #ff8c42; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 11px; }
      .wave-section { margin-top: 15px; font-size: 11px; }
      .wave-section select { width: 100%; padding: 4px; margin-bottom: 5px; font-size: 11px; }
      .wave-section button { width: 100%; padding: 5px; background: #87ceeb; color: #333; border: 1px solid #b0d4f1; border-radius: 4px; cursor: pointer; font-size: 11px; }
      .diary-privacy { margin: 10px 0; padding: 8px; background: #f9f9f9; border-radius: 4px; }
      .diary-privacy select { padding: 4px; font-size: 11px; }
      .diary-privacy button { padding: 4px 10px; background: #ff8c42; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 11px; }
      .profile-edit-form { margin: 15px 0; padding: 10px; background: #f9f9f9; border-radius: 6px; }
      .profile-edit-form form { display: flex; flex-direction: column; gap: 8px; }
      .profile-edit-form label { font-size: 11px; }
      .profile-edit-form input, .profile-edit-form textarea, .profile-edit-form select { padding: 6px; border: 1px solid #ccc; border-radius: 4px; font-size: 11px; }
      .profile-edit-form button { padding: 6px 15px; background: #ff8c42; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
    </style>
  `;

  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(user.nickname)}님의 미니홈피</title>
      ${sharedCss}
    </head>
    <body>
      <div class="minihompy-window">
        <div class="top-bar">
          <span class="visitor-stats">TODAY ${todayCount} | TOTAL ${totalCount.toLocaleString()}</span>
          <span class="hompy-title">${escapeHtml(user.nickname)}님의 미니홈피</span>
        </div>
        <div class="hompy-body">
          <div class="profile-sidebar">
            ${renderDefaultProfilePic()}
            <div class="mood-section">
              <div class="mood-label">TODAY IS</div>
              <div class="mood-text">${escapeHtml(user.mood)} · ${escapeHtml(user.mood_text)}</div>
            </div>
            <div class="profile-text-sidebar">${escapeHtml(user.profile_text).replace(/\n/g, '<br>').split('\n').slice(0, 4).join('<br>')}</div>
            <div class="nickname-sidebar">${escapeHtml(user.nickname)}</div>
            <!-- 일촌 버튼 -->
            ${visitorId && visitorId !== userId ? `
              <div class="ilchon-section">
                <button class="ilchon-btn" onclick="showIlchonForm('${userId}')">일촌 맺기</button>
              </div>
            ` : ''}
            <!-- 일촌 관리 링크 -->
            ${visitorId === userId ? `
              <div class="ilchon-section">
                <a href="/ilchon">일촌 관리${getIlchonCount(db, userId) > 0 ? ` (${getIlchonCount(db, userId)})` : ''}</a>
              </div>
            ` : ''}
            <!-- 파도타기 -->
            <div class="wave-section">
              <select id="wave-select">
                <option value="">일촌 파도타기</option>
                ${(() => {
                  const ilchons = db.prepare(`
                    SELECT i.friend_id, i.my_name
                    FROM ilchon i
                    WHERE i.user_id = ? AND i.status = 'confirmed'
                  `).all(userId);
                  return ilchons.map(i => `<option value="/hompy/${i.friend_id}">${escapeHtml(db.prepare('SELECT nickname FROM users WHERE id = ?').get(i.friend_id).nickname)}(${escapeHtml(i.my_name)})</option>`).join('');
                })()}
              </select>
              <button id="wave-random">랜덤 파도타기</button>
            </div>
          </div>
          <div class="main-content">
            ${tabContent}
          </div>
          <div class="tab-menu">
            ${tabHtml}
          </div>
        </div>
      </div>
      <script>
        // Diary form
        document.addEventListener('DOMContentLoaded', () => {
          const diarySubmit = document.getElementById('diary-submit');
          if (diarySubmit) {
            diarySubmit.onclick = () => {
              const date = document.getElementById('diary-date').value;
              const title = document.getElementById('diary-title').value.trim();
              const content = document.getElementById('diary-content').value.trim();
              const errorDiv = document.getElementById('diary-error');
              errorDiv.textContent = '';
              if (!title || title.length < 1 || title.length > 50) {
                errorDiv.textContent = '제목은 1~50자 입력해주세요';
                return;
              }
              if (!content || content.length < 1 || content.length > 5000) {
                errorDiv.textContent = '본문은 1~5,000자 입력해주세요';
                return;
              }
              const form = document.querySelector('.diary-form');
              const formData = new FormData(form);
              formData.append('date', date);
               fetch('/diary', { method: 'POST', body: formData }).then(r => {
                 if (r.ok) window.location.href = r.headers.get('Location') || '/hompy/' + '${userId}' + '?tab=diary';
               });
            };
          }

          // Photo upload
          const photoUpload = document.getElementById('photo-upload');
          if (photoUpload) {
            photoUpload.onclick = () => {
              const title = document.getElementById('photo-title').value.trim();
              const fileInput = document.getElementById('photo-file');
              const errorDiv = document.getElementById('upload-error');
              errorDiv.textContent = '';
              if (!title || title.length < 1 || title.length > 30) {
                errorDiv.textContent = '제목은 1~30자 입력해주세요';
                return;
              }
              if (!fileInput.files || fileInput.files.length === 0) {
                errorDiv.textContent = '파일을 선택해주세요';
                return;
              }
              const file = fileInput.files[0];
              const reader = new FileReader();
              reader.onload = () => {
                const base64 = reader.result.split(',')[1];
                fetch('/photo', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ title, image: base64 })
                }).then(r => {
                  if (r.ok) window.location.href = r.headers.get('Location') || '/hompy/' + '${userId}' + '?tab=photo';
                });
              };
              reader.readAsDataURL(file);
            };
          }

          // Photo comment
          const commentSubmit = document.getElementById('comment-submit');
          if (commentSubmit) {
            commentSubmit.onclick = () => {
              const content = document.getElementById('comment-content').value.trim();
              const errorDiv = document.getElementById('comment-error');
              errorDiv.textContent = '';
              if (!content || content.length < 1 || content.length > 100) {
                errorDiv.textContent = '댓글은 1~100자 입력해주세요';
                return;
              }
              const photoId = window.location.search.match(/view=(\d+)/);
              if (photoId) {
                const formData = new FormData();
                formData.append('photo_id', photoId[1]);
                formData.append('content', content);
                fetch('/photo-comment', { method: 'POST', body: formData }).then(r => {
                  if (r.ok) window.location.href = r.headers.get('Location');
                });
              }
            };
          }

        // Ilchon form
        window.showIlchonForm = function(friendId) {
          const message = prompt('메시지 (0~100자):');
          if (message === null) return;
          const myName = prompt('내가 상대를 부를 이름 (1~10자):');
          if (!myName || myName.length < 1 || myName.length > 10) {
            alert('내 일촌명은 1~10자 입력해주세요');
            return;
          }
          const friendName = prompt('상대가 나를 부를 이름 (1~10자):');
          if (!friendName || friendName.length < 1 || friendName.length > 10) {
            alert('상대 일촌명은 1~10자 입력해주세요');
            return;
          }
          const formData = new FormData();
          formData.append('friend_id', friendId);
          formData.append('message', message);
          formData.append('my_name', myName);
          formData.append('friend_name', friendName);
          fetch('/ilchon/apply', { method: 'POST', body: formData }).then(r => {
            if (r.ok) {
              alert('일촌 신청이 완료되었습니다');
              window.location.href = window.location.href;
            } else {
              r.text().then(t => alert(t));
            }
          });
        };

        // Wave riding
        const waveRandomBtn = document.getElementById('wave-random');
        if (waveRandomBtn) {
          waveRandomBtn.onclick = function() {
            fetch('/hompy/${userId}/random').then(r => {
              if (r.ok && r.status === 302) {
                window.location.href = r.headers.get('Location');
              } else {
                r.text().then(t => alert(t));
              }
            });
          };
        }

        // Delete buttons
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.onclick = function() {
              if (!confirm('삭제할까요?')) return;
              var id = btn.dataset.boardId || btn.dataset.diaryId;
              if (id) {
                fetch('/board/' + id + '/delete', { method: 'POST' }).then(function(r) {
                  if (r.ok) window.location.href = '/hompy/' + '${userId}' + '?tab=board';
                });
              }
            };
          });
          document.querySelectorAll('.delete-photo-btn').forEach(btn => {
            btn.onclick = function() {
              if (!confirm('삭제할까요?')) return;
              var id = btn.dataset.photoId;
              if (id) {
                fetch('/photo/' + id + '/delete', { method: 'POST' }).then(function(r) {
                  if (r.ok) window.location.href = '/hompy/' + '${userId}' + '?tab=photo';
                });
              }
            };
          });
          document.querySelectorAll('.delete-comment-btn').forEach(btn => {
            btn.onclick = function() {
              if (!confirm('삭제할까요?')) return;
              var id = btn.dataset.commentId;
              if (id) {
                fetch('/photo-comment/' + id + '/delete', { method: 'POST' }).then(function(r) {
                  if (r.ok) window.location.href = window.location.href;
                });
              }
            };
          });
        });
      </script>
    </body>
    </html>
  `;
}

function renderIlchonPage(userId, db, cookies) {
  const relations = getIlchonRelations(db, userId);
  const pendingCount = getIlchonCount(db, userId);
  
  const receivedApps = relations.filter(r => r.friend_id === userId && r.status === 'pending');
  const confirmedIlchons = relations.filter(r => r.status === 'confirmed' && r.user_id === userId);
  
  let receivedHtml = '';
  if (receivedApps.length > 0) {
    receivedHtml = receivedApps.map(app => `
      <div class="ilchon-app">
        <p><strong>${escapeHtml(app.friend_nickname)}</strong> (${escapeHtml(app.user_id)})</p>
        <p>메시지: ${escapeHtml(app.my_name)} → ${escapeHtml(app.friend_name)}</p>
        <button class="ilchon-accept" data-id="${app.id}">수락</button>
        <button class="ilchon-reject" data-id="${app.id}">거절</button>
      </div>
    `).join('');
  } else {
    receivedHtml = '<div class="no-apps">받은 신청이 없습니다</div>';
  }
  
  let ilchonListHtml = '';
  if (confirmedIlchons.length > 0) {
    ilchonListHtml = confirmedIlchons.map(i => `
      <div class="ilchon-item">
        <a href="/hompy/${i.friend_id}">${escapeHtml(i.friend_nickname)}(${escapeHtml(i.my_name)})</a>
      </div>
    `).join('');
  } else {
    ilchonListHtml = '<div class="no-ilchons">일촌이 없습니다</div>';
  }
  
  const sharedCss = `
    <style>
      .ilchon-page { padding: 20px; }
      .ilchon-app { border: 1px solid #ddd; padding: 10px; margin: 10px 0; border-radius: 6px; }
      .ilchon-accept, .ilchon-reject { padding: 5px 15px; margin-right: 5px; border: 1px solid #ccc; border-radius: 4px; cursor: pointer; }
      .ilchon-accept { background: #90ee90; }
      .ilchon-reject { background: #ffcccb; }
      .ilchon-item { padding: 8px; border-bottom: 1px solid #f0f0f0; }
      .no-apps, .no-ilchons { color: #888; text-align: center; padding: 20px; }
    </style>
  `;
  
  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>일촌 관리 - 짭이월드</title>
      ${sharedCss}
    </head>
    <body>
      <div class="ilchon-page">
        <h2>일촌 관리</h2>
        <p>받은 신청: ${pendingCount}개</p>
        <h3>받은 신청</h3>
        ${receivedHtml}
        <h3>일촌 목록</h3>
        ${ilchonListHtml}
        <br>
        <a href="/">메인으로</a>
      </div>
      <script>
        document.querySelectorAll('.ilchon-accept').forEach(btn => {
          btn.onclick = function() {
            if (!confirm('수락하시겠습니까?')) return;
            const formData = new FormData();
            formData.append('ilchon_id', this.dataset.id);
            fetch('/ilchon/accept', { method: 'POST', body: formData }).then(r => {
              if (r.ok) window.location.href = '/ilchon';
            });
          };
        });
        document.querySelectorAll('.ilchon-reject').forEach(btn => {
          btn.onclick = function() {
            if (!confirm('거절하시겠습니까?')) return;
            const formData = new FormData();
            formData.append('ilchon_id', this.dataset.id);
            fetch('/ilchon/reject', { method: 'POST', body: formData }).then(r => {
              if (r.ok) window.location.href = '/ilchon';
            });
          };
        });
      </script>
    </body>
    </html>
  `;
}

function renderMainPage(visitorId, db, cookies) {
  let isLoggedIn = !!visitorId;
  let user = null;
  if (isLoggedIn) {
    user = getUserById(db, visitorId);
  }

  if (isLoggedIn && user) {
    return `
      <!DOCTYPE html>
      <html lang="ko">
      <head>
        <meta charset="UTF-8">
        <title>짭이월드</title>
        <style>
          body { font-family: 'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; background: #e8f4ff; margin: 0; padding: 40px; text-align: center; }
          .logo { font-size: 28px; font-weight: bold; color: #ff8c42; margin-bottom: 30px; }
          .welcome { font-size: 18px; margin-bottom: 20px; }
          .btn { padding: 8px 20px; border: 1px solid #ff8c42; background: #fff; color: #ff8c42; cursor: pointer; border-radius: 4px; font-size: 13px; }
          .btn:hover { background: #ff8c42; color: #fff; }
          a { color: #ff8c42; text-decoration: none; }
        </style>
      </head>
      <body>
        <div class="logo">짭이월드</div>
        <div class="welcome">안녕하세요, ${escapeHtml(user.nickname)}님!</div>
        <button class="btn" onclick="openHompy('${user.id}')">내 미니홈피 열기</button>
        <br><br>
        <a href="/logout" class="btn">로그아웃</a>
        <script>
          function openHompy(id) {
            window.open('/hompy/' + id, 'hompy', 'width=900,height=600');
          }
        </script>
      </body>
      </html>
    `;
  } else {
    return `
      <!DOCTYPE html>
      <html lang="ko">
      <head>
        <meta charset="UTF-8">
        <title>짭이월드 - 로그인</title>
        <style>
          body { font-family: 'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; background: #e8f4ff; margin: 0; padding: 40px; text-align: center; }
          .logo { font-size: 28px; font-weight: bold; color: #ff8c42; margin-bottom: 30px; }
          .login-box { background: #fff; padding: 30px; border-radius: 12px; border: 1px solid #b0d4f1; display: inline-block; }
          input { display: block; width: 200px; padding: 8px; margin: 10px auto; border: 1px solid #ccc; border-radius: 4px; font-size: 13px; }
          .btn { padding: 8px 20px; border: 1px solid #ff8c42; background: #fff; color: #ff8c42; cursor: pointer; border-radius: 4px; font-size: 13px; }
          .btn:hover { background: #ff8c42; color: #fff; }
          a { color: #ff8c42; text-decoration: none; }
          .links { margin-top: 15px; }
        </style>
      </head>
      <body>
        <div class="logo">짭이월드</div>
        <div class="login-box">
          <form action="/login" method="POST">
            <input type="text" name="id" placeholder="아이디" required>
            <input type="password" name="password" placeholder="비밀번호" required>
            <button type="submit" class="btn">로그인</button>
          </form>
          <div class="links">
            <a href="/signup">회원가입</a>
          </div>
        </div>
      </body>
      </html>
    `;
  }
}

function renderSignupPage() {
  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
      <meta charset="UTF-8">
      <title>짭이월드 - 회원가입</title>
      <style>
        body { font-family: 'Malgun Gothic','Noto Sans CJK KR','Dotum',sans-serif; background: #e8f4ff; margin: 0; padding: 40px; text-align: center; }
        .logo { font-size: 28px; font-weight: bold; color: #ff8c42; margin-bottom: 30px; }
        .signup-box { background: #fff; padding: 30px; border-radius: 12px; border: 1px solid #b0d4f1; display: inline-block; }
        input { display: block; width: 200px; padding: 8px; margin: 10px auto; border: 1px solid #ccc; border-radius: 4px; font-size: 13px; }
        .btn { padding: 8px 20px; border: 1px solid #ff8c42; background: #fff; color: #ff8c42; cursor: pointer; border-radius: 4px; font-size: 13px; }
        .btn:hover { background: #ff8c42; color: #fff; }
        a { color: #ff8c42; text-decoration: none; }
        .error { color: #red; font-size: 12px; margin-top: 5px; }
      </style>
    </head>
    <body>
      <div class="logo">짭이월드</div>
      <div class="signup-box">
        <form action="/signup" method="POST">
          <input type="text" name="id" placeholder="아이디 (소문자·숫자·밑줄 4~16자)" required>
          <input type="password" name="password" placeholder="비밀번호 (8자 이상, 영문+숫자)" required>
          <input type="password" name="password_confirm" placeholder="비밀번호 확인" required>
          <input type="text" name="nickname" placeholder="닉네임 (2~10자)" required>
          <button type="submit" class="btn">회원가입</button>
        </form>
        <div class="links">
          <a href="/">로그인</a>
        </div>
      </div>
    </body>
    </html>
  `;
}

function diaryTabContent(db, userId, visitorId, entryId) {
  const isOwner = visitorId === userId;
  
  if (entryId) {
    // 상세 보기 - privacy 검사
    const entry = getDiaryEntryWithPrivacy(db, entryId, userId, visitorId);
    if (!entry) {
      return '<div class="error-msg">접근 권한이 없습니다</div>';
    }
    const canDelete = isOwner;
    let privacyHtml = '';
    if (isOwner) {
      const privacyLevel = entry.privacy_level || 'public';
      privacyHtml = `
        <div class="diary-privacy">
          <label>공개 범위: 
            <select id="diary-privacy" data-diary-id="${entry.id}">
              <option value="public" ${privacyLevel === 'public' ? 'selected' : ''}>전체</option>
              <option value="ilchon" ${privacyLevel === 'ilchon' ? 'selected' : ''}>일촌</option>
              <option value="private" ${privacyLevel === 'private' ? 'selected' : ''}>비공개</option>
            </select>
          </label>
          <button id="privacy-save">저장</button>
        </div>
      `;
    }
    return `
      <div class="diary-entry-detail">
        <h3>${escapeHtml(entry.title)}</h3>
        <div class="diary-date">${formatDateTime(entry.created_at)}</div>
        ${privacyHtml}
        <div class="diary-content">${escapeHtml(entry.content).replace(/\n/g, '<br>')}</div>
        ${canDelete ? `<button class="delete-btn" data-diary-id="${entry.id}">삭제</button>` : ''}
      </div>
    `;
  }
  
  // 목록 보기 - privacy 필터링
  const entries = getDiaryEntriesWithPrivacy(db, userId, visitorId, 20);
  
  let listHtml = '';
  if (entries.length > 0) {
    listHtml = entries.map(e => {
      const privacyLabel = e.privacy_level === 'public' ? '' : e.privacy_level === 'ilchon' ? ' [일촌]' : ' [비공개]';
      return `
        <div class="diary-entry-list">
          <a href="/hompy/${userId}?tab=diary&entry=${e.id}">${escapeHtml(e.title)}</a>
          <span class="diary-list-date">${formatDate(e.diary_date)}${privacyLabel}</span>
        </div>
      `;
    }).join('');
  } else {
    listHtml = '<div class="no-diary">다이어리가 없습니다</div>';
  }
  
  let formHtml = '';
  if (isOwner) {
    formHtml = `
      <div class="diary-form">
        <input type="date" id="diary-date" value="${formatDate(new Date().toISOString())}">
        <input type="text" id="diary-title" placeholder="제목 (1~50자)" maxlength="50">
        <textarea id="diary-content" placeholder="본문 (1~5,000자)" maxlength="5000"></textarea>
        <div class="char-count">0/5000</div>
        <button id="diary-submit">확인</button>
        <div id="diary-error" class="error-msg"></div>
      </div>
    `;
  }
  
  return `
    ${formHtml}
    <div class="diary-list">${listHtml}</div>
  `;
}

function photoTabContent(db, userId, visitorId, viewId) {
  const isOwner = visitorId === userId;
  
  if (viewId) {
    // 상세 보기
    const photo = db.prepare(`
      SELECT * FROM photos WHERE id = ? AND user_id = ?
    `).get(viewId, userId);
    if (!photo) {
      return '<div class="error-msg">사진을 찾을 수 없습니다</div>';
    }
    
    const comments = getPhotoComments(db, photo.id);
    const commentCount = getPhotoCommentCount(db, photo.id);
    
    let commentsHtml = '';
    if (comments.length > 0) {
      commentsHtml = comments.map(c => {
        const canDelete = visitorId === c.user_id || isOwner;
        const deleteBtn = canDelete ? `<button class="delete-comment-btn" data-comment-id="${c.id}">삭제</button>` : '';
        return `
          <div class="photo-comment">
            <span class="comment-author"><a href="/hompy/${c.user_id}">${escapeHtml(c.nickname)}</a></span>
            <span class="comment-time">${formatDateTime(c.created_at)}</span>
            <div class="comment-content">${escapeHtml(c.content)}</div>
            ${deleteBtn}
          </div>
        `;
      }).join('');
    } else {
      commentsHtml = '<div class="no-comments">댓글이 없습니다</div>';
    }
    
    let commentFormHtml = '';
    if (visitorId) {
      commentFormHtml = `
        <div class="comment-form">
          <input type="text" id="comment-content" placeholder="댓글 (1~100자)" maxlength="100">
          <button id="comment-submit">확인</button>
          <div id="comment-error" class="error-msg"></div>
        </div>
      `;
    }
    
    const deleteBtn = isOwner ? `<button class="delete-photo-btn" data-photo-id="${photo.id}">삭제</button>` : '';
    
    return `
      <div class="photo-detail">
        <div class="photo-large">
          <img src="/photo/${photo.id}" alt="${escapeHtml(photo.title)}">
        </div>
        <div class="photo-title">${escapeHtml(photo.title)}</div>
        <div class="photo-date">${formatDate(photo.created_at)}</div>
        ${deleteBtn}
        <div class="photo-comments-section">
          <h4>댓글 (${commentCount})</h4>
          <div class="comments-list">${commentsHtml}</div>
          ${commentFormHtml}
        </div>
      </div>
    `;
  }
  
  // 목록 보기 (3열 격자)
  const photos = getPhotos(db, userId, 30);
  
  let gridHtml = '';
  if (photos.length > 0) {
    gridHtml = photos.map(p => {
      const commentCount = getPhotoCommentCount(db, p.id);
      return `
        <div class="photo-grid-item">
          <a href="/hompy/${userId}?tab=photo&view=${p.id}">
            <img src="/photo/${p.id}" alt="${escapeHtml(p.title)}" class="photo-thumb">
          </a>
          <div class="photo-grid-info">
            <div class="photo-grid-title">${escapeHtml(p.title)}</div>
            <div class="photo-grid-date">${formatDate(p.created_at)}</div>
            <div class="photo-comment-count">[${commentCount}]</div>
          </div>
        </div>
      `;
    }).join('');
  } else {
    gridHtml = '<div class="no-photos">사진이 없습니다</div>';
  }
  
  let uploadFormHtml = '';
  if (isOwner) {
    uploadFormHtml = `
      <div class="photo-upload-form">
        <input type="text" id="photo-title" placeholder="제목 (1~30자)" maxlength="30" required>
        <input type="file" id="photo-file" accept="image/png,image/jpeg" required>
        <button id="photo-upload">업로드</button>
        <div id="upload-error" class="error-msg"></div>
      </div>
    `;
  }
  
  return `
    ${uploadFormHtml}
    <div class="photo-grid">${gridHtml}</div>
  `;
}

function boardTabContent(db, userId, visitorId, viewId) {
  const isOwner = visitorId === userId;
  
  if (viewId) {
    // 상세 보기
    const post = db.prepare(`
      SELECT * FROM board WHERE id = ? AND user_id = ?
    `).get(viewId, userId);
    if (!post) {
      return '<div class="error-msg">게시물을 찾을 수 없습니다</div>';
    }
    const canDelete = isOwner;
    return `
      <div class="board-entry-detail">
        <h3>${escapeHtml(post.title)}</h3>
        <div class="board-date">${formatDateTime(post.created_at)}</div>
        <div class="board-content">${escapeHtml(post.content).replace(/\n/g, '<br>')}</div>
        ${canDelete ? `<button class="delete-btn" data-board-id="${post.id}">삭제</button>` : ''}
      </div>
    `;
  }
  
  // 목록 보기
  const posts = db.prepare(`
    SELECT id, title, created_at
    FROM board
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 20
  `).all(userId);
  
  let listHtml = '';
  if (posts.length > 0) {
    listHtml = posts.map(p => `
      <div class="board-entry-list">
        <a href="/hompy/${userId}?tab=board&view=${p.id}">${escapeHtml(p.title)}</a>
        <span class="board-list-date">${formatDate(p.created_at)}</span>
      </div>
    `).join('');
  } else {
    listHtml = '<div class="no-boards">게시물이 없습니다</div>';
  }
  
  let formHtml = '';
  if (isOwner) {
    formHtml = `
      <div class="board-form">
        <input type="text" id="board-title" placeholder="제목 (1~50자)" maxlength="50">
        <textarea id="board-content" placeholder="본문 (1~3,000자)" maxlength="3000"></textarea>
        <div class="char-count">0/3000</div>
        <button id="board-submit">확인</button>
        <div id="board-error" class="error-msg"></div>
      </div>
    `;
  }
  
  return `
    ${formHtml}
    <div class="board-list">${listHtml}</div>
  `;
}

function getIlchonRelations(db, userId) {
  // Get all ilchon relations where user is involved
  const relations = db.prepare(`
    SELECT i.*, u.nickname as friend_nickname
    FROM ilchon i
    JOIN users u ON i.friend_id = u.id
    WHERE i.user_id = ? OR i.friend_id = ?
  `).all(userId, userId);
  return relations;
}

function getIlchonCount(db, userId) {
  // Count pending received applications
  const count = db.prepare(`
    SELECT COUNT(*) as count
    FROM ilchon
    WHERE friend_id = ? AND status = 'pending'
  `).get(userId).count;
  return count;
}

function isIlchon(db, userId, friendId) {
  // Check if two users are confirmed ilchon
  const row = db.prepare(`
    SELECT * FROM ilchon
    WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)
    AND status = 'confirmed'
  `).get(userId, friendId, friendId, userId);
  return !!row;
}

function getIlchonName(db, userId, friendId) {
  // Get the name this user calls this friend
  const row = db.prepare(`
    SELECT my_name FROM ilchon
    WHERE user_id = ? AND friend_id = ? AND status = 'confirmed'
  `).get(userId, friendId);
  return row ? row.my_name : null;
}

function getDiaryEntriesWithPrivacy(db, userId, visitorId, limit = 3) {
  // Get diary entries with privacy filtering
  const entries = db.prepare(`
    SELECT d.id, d.title, d.diary_date, d.created_at, dp.privacy_level
    FROM diary d
    LEFT JOIN diary_privacy dp ON d.id = dp.diary_id
    WHERE d.user_id = ?
    ORDER BY d.diary_date DESC, d.id DESC
    LIMIT ?
  `).all(userId, limit);
  
  // Filter based on privacy
  const isOwner = visitorId === userId;
  const filtered = entries.filter(e => {
    if (isOwner) return true;
    if (e.privacy_level === 'public') return true;
    if (e.privacy_level === 'ilchon') {
      return isIlchon(db, visitorId, userId);
    }
    if (e.privacy_level === 'private') return false;
    return true;
  });
  
  return filtered;
}

function getDiaryEntryWithPrivacy(db, diaryId, userId, visitorId) {
  const entry = db.prepare(`
    SELECT d.*, dp.privacy_level
    FROM diary d
    LEFT JOIN diary_privacy dp ON d.id = dp.diary_id
    WHERE d.id = ? AND d.user_id = ?
  `).get(diaryId, userId);
  
  if (!entry) return null;
  
  const isOwner = visitorId === userId;
  if (isOwner) return entry;
  
  if (entry.privacy_level === 'public') return entry;
  if (entry.privacy_level === 'ilchon') {
    if (isIlchon(db, visitorId, userId)) return entry;
  }
  return null;
}

module.exports = {
  parseCookies,
  getSessionUserId,
  invalidateSession,
  getUserById,
  getGuestbooksByUserId,
  getTodayVisits,
  getTotalVisits,
  recordVisit,
  formatDateTime,
  formatDate,
  homeTabContent,
  profileTabContent,
  guestbookTabContent,
  diaryTabContent,
  photoTabContent,
  boardTabContent,
  getDiaryEntries,
  getPhotos,
  getPhotoComments,
  getPhotoCommentCount,
  getBoardPosts,
  renderDefaultProfilePic,
  renderMiniHompyWindow,
  renderMainPage,
  renderSignupPage,
  getIlchonRelations,
  getIlchonCount,
  isIlchon,
  getIlchonName,
  getDiaryEntriesWithPrivacy,
  getDiaryEntryWithPrivacy,
  renderIlchonPage
};
