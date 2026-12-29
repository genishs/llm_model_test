const escapeHtml = (text) => {
  if (typeof text !== 'string') return text;
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
};

const getLoginHtml = (error = '') => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>짭이월드 - 로그인</title>
<style>
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Dotum', sans-serif; background: #e6f2ff; margin: 0; padding: 40px; }
  .container { max-width: 400px; margin: 0 auto; background: #fff; border: 1px solid #b3d9ff; border-radius: 8px; padding: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
  .logo { text-align: center; font-size: 24px; font-weight: bold; color: #ff6600; margin-bottom: 24px; }
  .logo svg { width: 48px; height: 48px; margin-bottom: 8px; }
  input { width: 100%; padding: 8px; margin: 8px 0; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; }
  button { width: 100%; padding: 10px; background: #ff6600; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; }
  button:hover { background: #e65c00; }
  .link { text-align: center; margin-top: 16px; font-size: 13px; }
  .link a { color: #0066cc; text-decoration: none; }
  .error { color: #cc0000; font-size: 13px; margin-bottom: 8px; }
</style>
</head>
<body>
<div class="container">
  <div class="logo">
    <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <circle cx="24" cy="24" r="20" fill="#ff9933" stroke="#ff6600" stroke-width="2"/>
      <circle cx="16" cy="20" r="3" fill="#fff"/>
      <circle cx="32" cy="20" r="3" fill="#fff"/>
      <path d="M 16 32 Q 24 38 32 32" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>
    <br>짭이월드
  </div>
  ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
  <form method="POST" action="/login">
    <label>아이디</label>
    <input type="text" name="id" required minlength="4" maxlength="16">
    <label>비밀번호</label>
    <input type="password" name="password" required minlength="8">
    <button type="submit">로그인</button>
  </form>
  <div class="link">계정이 없으신가요? <a href="/signup">회원가입</a></div>
</div>
</body>
</html>`;

const getSignupHtml = (error = '') => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>짭이월드 - 회원가입</title>
<style>
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Dotum', sans-serif; background: #e6f2ff; margin: 0; padding: 40px; }
  .container { max-width: 400px; margin: 0 auto; background: #fff; border: 1px solid #b3d9ff; border-radius: 8px; padding: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
  .logo { text-align: center; font-size: 24px; font-weight: bold; color: #ff6600; margin-bottom: 24px; }
  input { width: 100%; padding: 8px; margin: 8px 0; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; }
  button { width: 100%; padding: 10px; background: #ff6600; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; }
  .link { text-align: center; margin-top: 16px; font-size: 13px; }
  .link a { color: #0066cc; text-decoration: none; }
  .error { color: #cc0000; font-size: 13px; margin-bottom: 8px; }
</style>
</head>
<body>
<div class="container">
  <div class="logo">짭이월드</div>
  ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
  <form method="POST" action="/signup">
    <label>아이디 (소문자·숫자·밑줄 4~16자)</label>
    <input type="text" name="id" required pattern="[a-z0-9_]{4,16}">
    <label>비밀번호 (8자 이상, 영문과 숫자 각각 1자 이상)</label>
    <input type="password" name="password" required minlength="8">
    <label>비밀번호 확인</label>
    <input type="password" name="password_confirm" required minlength="8">
    <label>닉네임 (2~10자)</label>
    <input type="text" name="nickname" required minlength="2" maxlength="10">
    <button type="submit">회원가입</button>
  </form>
  <div class="link">이미 계정이 있으신가요? <a href="/">로그인</a></div>
</div>
</body>
</html>`;

const getDashboardHtml = (nickname) => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>짭이월드 - 대시보드</title>
<style>
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Dotum', sans-serif; background: #e6f2ff; margin: 0; padding: 40px; }
  .container { max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #b3d9ff; border-radius: 8px; padding: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
  .logo { text-align: center; font-size: 24px; font-weight: bold; color: #ff6600; margin-bottom: 24px; }
  .welcome { font-size: 16px; margin-bottom: 24px; text-align: center; }
  .btn { display: inline-block; padding: 10px 20px; background: #ff6600; color: #fff; text-decoration: none; border-radius: 4px; margin: 8px; font-weight: bold; }
  .btn:hover { background: #e65c00; }
  .btn-secondary { background: #99ccff; color: #003366; }
  .btn-secondary:hover { background: #66b3ff; }
</style>
</head>
<body>
<div class="container">
  <div class="logo">짭이월드</div>
  <div class="welcome">환영합니다, ${escapeHtml(nickname)}님!</div>
  <div style="text-align: center;">
    <a href="/hompy/${escapeHtml(nickname)}?tab=home" class="btn">내 미니홈피 열기</a>
    <form method="POST" action="/logout" style="display: inline;">
      <button type="submit" class="btn btn-secondary">로그아웃</button>
    </form>
  </div>
</div>
</body>
</html>`;

const getHompyHtml = (ownerId, ownerNickname, ownerTitle, ownerMood, ownerMoodText, ownerProfileText, ownerJoinDate, todayVisits, totalVisits, tab, loggedInUserId, guestbooks, guestbookPage, totalGuestbookPages, totalGuestbookCount, recentDiaries, recentPhotos, recentBoards, diariesList, photosList, boardsList, ilchons, applications) => {
  const tabs = [
    { key: 'home', label: '홈' },
    { key: 'profile', label: '프로필' },
    { key: 'diary', label: '다이어리' },
    { key: 'photo', label: '사진첩' },
    { key: 'guestbook', label: '방명록' },
    { key: 'board', label: '게시판' },
    { key: 'ilchon', label: '일촌' }
  ];

  const isOwner = loggedInUserId === ownerId;

  let content = '';
  if (tab === 'home' || tab === '') {
    content = getHomeContent(ownerId, ownerNickname, recentDiaries, recentPhotos, recentBoards);
  } else if (tab === 'profile') {
    content = getProfileEditContent(ownerNickname, ownerId, ownerJoinDate, ownerMood, ownerMoodText, ownerProfileText, isOwner);
  } else if (tab === 'diary') {
    content = getDiaryListContent(ownerId, ownerNickname, loggedInUserId, isOwner, diariesList);
  } else if (tab === 'photo') {
    content = getPhotoListContent(ownerId, ownerNickname, loggedInUserId, isOwner, photosList);
  } else if (tab === 'board') {
    content = getBoardListContent(ownerId, ownerNickname, loggedInUserId, isOwner, boardsList);
  } else if (tab === 'guestbook') {
    content = getGuestbookContent(ownerId, ownerNickname, loggedInUserId, guestbooks, guestbookPage, totalGuestbookPages, isOwner, totalGuestbookCount);
  } else if (tab === 'ilchon') {
    const ilchonsList = ilchons || [];
    const applicationsList = applications || [];
    content = getIlchonListContent(ownerId, ownerNickname, loggedInUserId, isOwner, ilchonsList, applicationsList);
  }

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(ownerTitle)}</title>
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
  .guestbook-form textarea { width: 100%; height: 60px; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-family: inherit; font-size: 12px; resize: none; }
  .guestbook-form .char-count { font-size: 11px; color: #666; text-align: right; margin-top: 4px; }
  .guestbook-form button { margin-top: 8px; padding: 6px 16px; background: #ff6600; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
  .guestbook-entry { padding: 12px; border-bottom: 1px dotted #cce6ff; font-size: 12px; }
  .guestbook-entry-header { display: flex; justify-content: space-between; margin-bottom: 8px; color: #666; }
  .guestbook-entry-author { font-weight: bold; color: #0066cc; }
  .guestbook-entry-content { white-space: pre-wrap; word-break: break-word; color: #333; }
  .guestbook-entry-delete { color: #cc0000; cursor: pointer; text-decoration: underline; }
  .page-nav { text-align: center; margin-top: 16px; font-size: 12px; }
  .page-nav a { margin: 0 4px; color: #0066cc; text-decoration: none; }
  .page-nav a.active { font-weight: bold; color: #ff6600; }
  .home-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .home-cell { border: 1px solid #cce6ff; border-radius: 6px; padding: 12px; background: #f9fcff; }
  .home-cell-title { font-weight: bold; color: #ff6600; font-size: 13px; margin-bottom: 8px; }
  .home-cell-empty { color: #999; font-size: 12px; text-align: center; padding: 20px 0; }
</style>
</head>
<body>
<div class="hompy-window">
  <div class="top-bar">
    <div class="top-bar-left">TODAY ${todayVisits} | TOTAL ${totalVisits.toLocaleString()}</div>
    <div class="top-bar-center">${escapeHtml(ownerTitle)}</div>
  </div>
  <div class="main-area">
    <div class="left-panel">
      <div class="profile-img">
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="50" fill="#e6f2ff" stroke="#99ccff" stroke-width="2"/>
          <circle cx="60" cy="45" r="18" fill="#ffcc99"/>
          <path d="M 30 85 Q 60 105 90 85" fill="#ffcc99"/>
        </svg>
      </div>
      <div class="today-mood"><span class="today-mood-label">TODAY IS</span> ${escapeHtml(ownerMood)} · ${escapeHtml(ownerMoodText)}</div>
      <div class="profile-text">${escapeHtml(ownerProfileText)}</div>
      <div class="nickname">${escapeHtml(ownerNickname)}님</div>
      ${isOwner && ilchons ? getWaveRideContent(ownerId, ownerNickname, loggedInUserId, isOwner, ilchons) : ''}
    </div>
    <div class="right-tabs">
      ${tabs.map(t => `<button class="tab-btn ${tab === t.key ? 'active' : ''}" onclick="location.href='/hompy/${escapeHtml(ownerId)}?tab=${t.key}'>${t.label}</button>`).join('')}
    </div>
    <div class="content-area">
      ${content}
    </div>
  </div>
</div>
<script>
  function deleteGuestbook(gbId) {
    if (!confirm('삭제할까요?')) return;
    fetch('/guestbook/' + gbId + '/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    location.reload();
  }
</script>
</body>
</html>`;
};

const getHomeContent = (ownerId, ownerNickname, recentDiaries, recentPhotos, recentBoards) => {
  const formatRecentItems = (items) => {
    if (!items || items.length === 0) {
      return '<div class="home-cell-empty">새 글이 없습니다</div>';
    }
    let html = '';
    const limit = Math.min(items.length, 3);
    for (let i = 0; i < limit; i++) {
      const item = items[i];
      html += `<div style="font-size: 12px; margin-bottom: 4px;"><a href="/hompy/${escapeHtml(ownerId)}?tab=${item.tab}&id=${item.id}" style="color: #0066cc; text-decoration: none;">${escapeHtml(item.title || item.filename || '')}</a> <span style="color: #999;">(${escapeHtml(item.date)})</span></div>`;
    }
    return html;
  };

  const diaryItems = recentDiaries ? recentDiaries.map(d => ({ tab: 'diary', id: d.id, title: d.title, date: d.diary_date })) : [];
  const photoItems = recentPhotos ? recentPhotos.map(p => ({ tab: 'photo', id: p.id, title: p.title, filename: p.filename, date: p.created_at.split(' ')[0] })) : [];
  const boardItems = recentBoards ? recentBoards.map(b => ({ tab: 'board', id: b.id, title: b.title, date: b.created_at.split(' ')[0] })) : [];

  return `<div class="home-grid">
    <div class="home-cell">
      <div class="home-cell-title">방명록</div>
      <div class="home-cell-empty">최근 방명록이 없습니다</div>
    </div>
    <div class="home-cell">
      <div class="home-cell-title">다이어리</div>
      ${formatRecentItems(diaryItems)}
    </div>
    <div class="home-cell">
      <div class="home-cell-title">사진첩</div>
      ${formatRecentItems(photoItems)}
    </div>
    <div class="home-cell">
      <div class="home-cell-title">게시판</div>
      ${formatRecentItems(boardItems)}
    </div>
  </div>`;
};

const getProfileContent = (nickname, id, joinDate, mood, moodText, profileText) => {
  return `<div style="padding: 20px;">
    <div style="font-size: 14px; font-weight: bold; margin-bottom: 16px;">프로필 정보</div>
    <div style="margin-bottom: 8px;"><strong>닉네임:</strong> ${escapeHtml(nickname)}</div>
    <div style="margin-bottom: 8px;"><strong>아이디:</strong> ${escapeHtml(id)}</div>
    <div style="margin-bottom: 8px;"><strong>가입일:</strong> ${escapeHtml(joinDate)}</div>
    <div style="margin-bottom: 8px;"><strong>오늘의 기분:</strong> ${escapeHtml(mood)} · ${escapeHtml(moodText)}</div>
    <div style="margin-bottom: 8px;"><strong>프로필 글:</strong></div>
    <div style="background: #f9fcff; border: 1px solid #cce6ff; border-radius: 6px; padding: 12px; font-size: 12px; white-space: pre-wrap;">${escapeHtml(profileText)}</div>
  </div>`;
};

const getProfileEditContent = (nickname, id, joinDate, mood, moodText, profileText, isOwner) => {
  let editFormHtml = '';
  if (isOwner) {
    editFormHtml = `
    <div class="guestbook-form" style="margin-top: 16px;">
      <form method="POST" action="/profile/edit/${id}">
        <div style="margin-bottom: 8px;"><label>홈피 제목 (1~20자)</label><input type="text" name="title" value="${escapeHtml(moodText.split('·')[0].replace('오늘의 기분: ', ''))}" maxlength="20" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>기분</label>
          <select name="mood" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;">
            <option value="행복" ${mood === '행복' ? 'selected' : ''}>행복</option>
            <option value="즐거움" ${mood === '즐거움' ? 'selected' : ''}>즐거움</option>
            <option value="평온" ${mood === '평온' ? 'selected' : ''}>평온</option>
            <option value="설렘" ${mood === '설렘' ? 'selected' : ''}>설렘</option>
            <option value="졸림" ${mood === '졸림' ? 'selected' : ''}>졸림</option>
            <option value="우울" ${mood === '우울' ? 'selected' : ''}>우울</option>
            <option value="슬픔" ${mood === '슬픔' ? 'selected' : ''}>슬픔</option>
            <option value="화남" ${mood === '화남' ? 'selected' : ''}>화남</option>
          </select>
        </div>
        <div style="margin-bottom: 8px;"><label>프로필 글 (0~200자)</label><textarea name="profile_text" maxlength="200" style="width: 100%; height: 100px; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-family: inherit; font-size: 12px; resize: none;">${escapeHtml(profileText)}</textarea></div>
        <button type="submit">수정하기</button>
      </form>
    </div>`;
  }
  return `<div style="padding: 20px;">
    <div style="font-size: 14px; font-weight: bold; margin-bottom: 16px;">프로필 정보</div>
    <div style="margin-bottom: 8px;"><strong>닉네임:</strong> ${escapeHtml(nickname)}</div>
    <div style="margin-bottom: 8px;"><strong>아이디:</strong> ${escapeHtml(id)}</div>
    <div style="margin-bottom: 8px;"><strong>가입일:</strong> ${escapeHtml(joinDate)}</div>
    <div style="margin-bottom: 8px;"><strong>오늘의 기분:</strong> ${escapeHtml(mood)} · ${escapeHtml(moodText)}</div>
    <div style="margin-bottom: 8px;"><strong>프로필 글:</strong></div>
    <div style="background: #f9fcff; border: 1px solid #cce6ff; border-radius: 6px; padding: 12px; font-size: 12px; white-space: pre-wrap;">${escapeHtml(profileText)}</div>
    ${editFormHtml}
  </div>`;
};

const getIlchonApplyContent = (targetOwnerId, targetNickname, loggedInUserId, isOwner) => {
  if (!loggedInUserId || isOwner) return '<div style="padding: 16px;">일촌 신청은 다른 사용자에게만 가능합니다.</div>';
  
  return `<div style="padding: 16px;">
    <div style="font-size: 14px; font-weight: bold; margin-bottom: 16px;">${escapeHtml(targetNickname)}님에게 일촌 신청하기</div>
    <div class="guestbook-form">
      <form id="ilchon-form">
        <div style="margin-bottom: 8px;"><label>내가 상대를 부를 이름 (1~10자)</label><input type="text" id="applicant_friend_name" required maxlength="10" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>상대가 나를 부를 이름 (1~10자)</label><input type="text" id="recipient_friend_name" required maxlength="10" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>메시지 (100자 이하)</label><textarea id="message" maxlength="100" style="width: 100%; height: 60px; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-family: inherit; font-size: 12px; resize: none;"></textarea></div>
        <button type="button" onclick="submitIlchonApply('${targetOwnerId}')">신청하기</button>
      </form>
    </div>
  </div>
  <script>
    function submitIlchonApply(targetId) {
      const applicantFriendName = document.getElementById('applicant_friend_name').value;
      const recipientFriendName = document.getElementById('recipient_friend_name').value;
      const message = document.getElementById('message').value;
      
      fetch('/ilchon/apply/' + targetId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'applicant_friend_name=' + encodeURIComponent(applicantFriendName) + '&recipient_friend_name=' + encodeURIComponent(recipientFriendName) + '&message=' + encodeURIComponent(message)
      }).then(res => res.json()).then(data => {
        if (data.success) {
          alert('일촌 신청이 완료되었습니다.');
          location.href = '/hompy/' + targetId + '?tab=ilchon';
        } else {
          alert(data.error || '신청에 실패했습니다.');
        }
      });
    }
  </script>`;
};

const getIlchonListContent = (ownerId, ownerNickname, loggedInUserId, isOwner, ilchons, applications) => {
  let ilchonsHtml = '';
  if (ilchons && ilchons.length > 0) {
    ilchons.forEach(f => {
      ilchonsHtml += `<div style="padding: 8px; border-bottom: 1px dotted #cce6ff;">${escapeHtml(f.nickname)} (${escapeHtml(f.friend_name)})</div>`;
    });
  } else {
    ilchonsHtml = '<div class="home-cell-empty">일촌이 없습니다</div>';
  }

  let applicationsHtml = '';
  if (applications && applications.length > 0) {
    applications.forEach(app => {
      applicationsHtml += `
        <div style="padding: 8px; border-bottom: 1px dotted #cce6ff;">
          <div><strong>${escapeHtml(app.applicant_nickname)}</strong> 님이 신청했습니다.</div>
          <div style="font-size: 11px; color: #666; margin: 4px 0;">내가 부를 이름: ${escapeHtml(app.applicant_friend_name)} | 상대가 부를 이름: ${escapeHtml(app.recipient_friend_name)}</div>
          ${app.message ? `<div style="font-size: 11px; color: #333; margin: 4px 0;">메시지: ${escapeHtml(app.message)}</div>` : ''}
          <div style="margin-top: 4px;">
            <button onclick="acceptIlchon(${app.id})" style="padding: 4px 12px; background: #ff6600; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 11px;">수락</button>
            <button onclick="rejectIlchon(${app.id})" style="padding: 4px 12px; background: #999; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 11px;">거절</button>
          </div>
        </div>`;
    });
  } else {
    applicationsHtml = '<div class="home-cell-empty">대기 중인 신청이 없습니다</div>';
  }

  return `<div style="padding: 16px;">
    <div style="font-size: 14px; font-weight: bold; margin-bottom: 16px;">내 일촌 목록</div>
    <div style="margin-bottom: 24px;">${ilchonsHtml}</div>
    <div style="font-size: 14px; font-weight: bold; margin-bottom: 16px;">일촌 신청 대기 목록</div>
    <div>${applicationsHtml}</div>
  </div>
  <script>
    function acceptIlchon(id) {
      if (!confirm('수락할까요?')) return;
      fetch('/ilchon/' + id + '/accept', { method: 'POST' }).then(res => res.json()).then(data => {
        if (data.success) location.reload();
        else alert(data.error || '수락에 실패했습니다.');
      });
    }
    function rejectIlchon(id) {
      if (!confirm('거절할까요?')) return;
      fetch('/ilchon/' + id + '/reject', { method: 'POST' }).then(res => res.json()).then(data => {
        if (data.success) location.reload();
        else alert(data.error || '거절에 실패했습니다.');
      });
    }
  </script>`;
};

const getWaveRideContent = (ownerId, ownerNickname, loggedInUserId, isOwner, ilchons) => {
  let friendsHtml = '';
  if (ilchons && ilchons.length > 0) {
    ilchons.forEach(f => {
      friendsHtml += `<option value="${f.friend_id}">${escapeHtml(f.nickname)} (${escapeHtml(f.friend_name)})</option>`;
    });
  }

  return `<div style="padding: 16px; margin-top: 16px; border-top: 1px solid #cce6ff;">
    <div style="font-size: 12px; font-weight: bold; color: #ff6600; margin-bottom: 8px;">파도타기</div>
    <select id="wave-friend-select" style="width: 100%; padding: 6px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-size: 12px; margin-bottom: 8px;">
      <option value="">일촌 파도타기</option>
      ${friendsHtml}
    </select>
    <button onclick="doWaveRide()" style="width: 100%; padding: 6px; background: #ff6600; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">랜덤 파도타기</button>
  </div>
  <script>
    function doWaveRide() {
      const selectEl = document.getElementById('wave-friend-select');
      const targetId = selectEl.value;
      
      fetch('/wave/random/${ownerId}', { method: 'GET' }).then(res => res.json()).then(data => {
        if (data.error) {
          alert(data.error);
        } else {
          location.href = '/hompy/' + data.friend_id + '?tab=home';
        }
      });
    }
  </script>`;
};

const getDiaryListContent = (ownerId, ownerNickname, loggedInUserId, isOwner, diaries) => {
  let writeFormHtml = '';
  if (isOwner) {
    writeFormHtml = `
    <div class="guestbook-form">
      <form method="POST" action="/diary/write/${ownerId}">
        <div style="margin-bottom: 8px;"><label>날짜</label><input type="date" name="diary_date" value="${new Date().toISOString().split('T')[0]}" required style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>제목</label><input type="text" name="title" required maxlength="50" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>공개 범위</label>
          <select name="visibility" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;">
            <option value="전체">전체</option>
            <option value="일촌">일촌</option>
            <option value="비공개">비공개</option>
          </select>
        </div>
        <div style="margin-bottom: 8px;"><label>본문</label><textarea name="content" required maxlength="5000" style="width: 100%; height: 150px; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-family: inherit; font-size: 12px; resize: none;"></textarea></div>
        <button type="submit">작성하기</button>
      </form>
    </div>`;
  }

  let diariesHtml = '';
  if (diaries && diaries.length > 0) {
    diaries.forEach(d => {
      const visLabel = d.visibility ? ` [${escapeHtml(d.visibility)}]` : '';
      diariesHtml += `<div style="padding: 8px; border-bottom: 1px dotted #cce6ff;"><a href="/hompy/${escapeHtml(ownerId)}?tab=diary&id=${d.id}" style="color: #0066cc; text-decoration: none;">${escapeHtml(d.title)}</a> <span style="color: #999;">(${escapeHtml(d.diary_date)})</span>${visLabel}</div>`;
    });
  } else {
    diariesHtml = '<div class="home-cell-empty">다이어리가 없습니다</div>';
  }

  return `<div style="padding: 16px;">
    ${writeFormHtml}
    <div style="margin-top: 16px;">
      ${diariesHtml}
    </div>
  </div>`;
};

const getPhotoListContent = (ownerId, ownerNickname, loggedInUserId, isOwner, photos) => {
  let uploadFormHtml = '';
  if (isOwner) {
    uploadFormHtml = `
    <div class="guestbook-form">
      <form method="POST" action="/photo/upload/${ownerId}" enctype="multipart/form-data">
        <div style="margin-bottom: 8px;"><label>제목</label><input type="text" name="title" required maxlength="30" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>파일 (PNG/JPEG, 200KB 이하)</label><input type="file" name="photo_file" accept="image/png,image/jpeg" required style="width: 100%;"></div>
        <button type="submit">업로드</button>
      </form>
    </div>`;
  }

  let photosHtml = '';
  if (photos && photos.length > 0) {
    photos.forEach(p => {
      const commentCount = p.comment_count || 0;
      photosHtml += `
        <div style="border: 1px solid #cce6ff; border-radius: 6px; padding: 8px; background: #f9fcff; text-align: center;">
          <a href="/hompy/${escapeHtml(ownerId)}?tab=photo&id=${p.id}" style="text-decoration: none; color: inherit;">
            <img src="/photo/${p.id}/image" style="max-width: 100%; height: 120px; object-fit: cover; border-radius: 4px;" alt="photo">
            <div style="margin-top: 8px; font-size: 12px;">${escapeHtml(p.title)} <span style="color: #666;">[${commentCount}]</span></div>
            <div style="font-size: 11px; color: #999;">${escapeHtml(p.created_at.split(' ')[0])}</div>
          </a>
        </div>`;
    });
  } else {
    photosHtml = '<div class="home-cell-empty" style="grid-column: 1 / -1;">사진이 없습니다</div>';
  }

  return `<div style="padding: 16px;">
    ${uploadFormHtml}
    <div style="margin-top: 16px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;">
      ${photosHtml}
    </div>
  </div>`;
};

const getBoardListContent = (ownerId, ownerNickname, loggedInUserId, isOwner, boards) => {
  let writeFormHtml = '';
  if (isOwner) {
    writeFormHtml = `
    <div class="guestbook-form">
      <form method="POST" action="/board/write/${ownerId}">
        <div style="margin-bottom: 8px;"><label>제목</label><input type="text" name="title" required maxlength="50" style="width: 100%; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box;"></div>
        <div style="margin-bottom: 8px;"><label>본문</label><textarea name="content" required maxlength="3000" style="width: 100%; height: 150px; padding: 8px; border: 1px solid #b3d9ff; border-radius: 4px; box-sizing: border-box; font-family: inherit; font-size: 12px; resize: none;"></textarea></div>
        <button type="submit">작성하기</button>
      </form>
    </div>`;
  }

  let boardsHtml = '';
  if (boards && boards.length > 0) {
    boards.forEach(b => {
      boardsHtml += `<div style="padding: 8px; border-bottom: 1px dotted #cce6ff;"><a href="/hompy/${escapeHtml(ownerId)}?tab=board&id=${b.id}" style="color: #0066cc; text-decoration: none;">${escapeHtml(b.title)}</a> <span style="color: #999;">(${escapeHtml(b.created_at.split(' ')[0])})</span></div>`;
    });
  } else {
    boardsHtml = '<div class="home-cell-empty">게시물이 없습니다</div>';
  }

  return `<div style="padding: 16px;">
    ${writeFormHtml}
    <div style="margin-top: 16px;">
      ${boardsHtml}
    </div>
  </div>`;
};

const getGuestbookContent = (ownerId, ownerNickname, loggedInUserId, guestbooks, page, totalPages, isOwner, totalGuestbookCount) => {
  let formHtml = '';
  if (loggedInUserId) {
    formHtml = `
    <div class="guestbook-form">
      <form method="POST" action="/guestbook/${escapeHtml(ownerId)}">
        <textarea name="content" id="gb-content-${ownerId}" maxlength="500" oninput="document.getElementById('gb-count-${ownerId}').textContent = this.value.length + '/500'"></textarea>
        <div class="char-count" id="gb-count-${ownerId}">0/500</div>
        <button type="submit">확인</button>
      </form>
    </div>`;
  }

  let entriesHtml = '';
  if (guestbooks && guestbooks.length > 0) {
    guestbooks.forEach((gb, index) => {
      const globalIndex = totalGuestbookCount - (page - 1) * 10 - index;
      const canDelete = isOwner || gb.writer_id === loggedInUserId;
      entriesHtml += `
        <div class="guestbook-entry">
          <div class="guestbook-entry-header">
            <span><strong>#${globalIndex}</strong> 작성자: <a href="/hompy/${escapeHtml(gb.writer_id)}?tab=home">${escapeHtml(gb.writer_nickname)}</a> | ${escapeHtml(gb.created_at)}</span>
            ${canDelete ? `<span class="guestbook-entry-delete" onclick="deleteGuestbook(${gb.id})">삭제</span>` : ''}
          </div>
          <div class="guestbook-entry-content">${escapeHtml(gb.content)}</div>
        </div>`;
    });
  } else {
    entriesHtml = '<div class="home-cell-empty">방명록이 없습니다</div>';
  }

  let pageNavHtml = '';
  if (totalPages > 1) {
    pageNavHtml = '<div class="page-nav">';
    for (let i = 1; i <= totalPages; i++) {
      pageNavHtml += `<a href="/hompy/${escapeHtml(ownerId)}?tab=guestbook&page=${i}" class="${i === page ? 'active' : ''}">${i}</a>`;
    }
    pageNavHtml += '</div>';
  }

  return formHtml + entriesHtml + pageNavHtml;
};

const getPhotoDetailContent = (photo, ownerId, ownerNickname, loggedInUserId, isOwner, comments, photoCommentsCount) => {
  let deleteBtnHtml = '';
  if (isOwner) {
    deleteBtnHtml = `<button onclick="deletePhoto(${photo.id})" style="padding: 6px 16px; background: #cc0000; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">삭제</button>`;
  }

  let commentFormHtml = '';
  if (loggedInUserId) {
    commentFormHtml = `
    <div class="guestbook-form" style="margin-top: 16px;">
      <form method="POST" action="/photo-comment/write/${photo.id}">
        <textarea name="content" id="pc-content-${photo.id}" maxlength="100" oninput="document.getElementById('pc-count-${photo.id}').textContent = this.value.length + '/100'" style="height: 40px;"></textarea>
        <div class="char-count" id="pc-count-${photo.id}">0/100</div>
        <button type="submit">확인</button>
      </form>
    </div>`;
  }

  let commentsHtml = '';
  if (comments && comments.length > 0) {
    comments.forEach((pc, index) => {
      const canDelete = pc.writer_id === loggedInUserId || isOwner;
      commentsHtml += `
        <div class="guestbook-entry">
          <div class="guestbook-entry-header">
            <span><strong>댓글 ${index + 1}</strong> 작성자: <a href="/hompy/${escapeHtml(pc.writer_id)}?tab=home">${escapeHtml(pc.writer_nickname)}</a> | ${escapeHtml(pc.created_at)}</span>
            ${canDelete ? `<span class="guestbook-entry-delete" onclick="deletePhotoComment(${pc.id})">삭제</span>` : ''}
          </div>
          <div class="guestbook-entry-content">${escapeHtml(pc.content)}</div>
        </div>`;
    });
  } else {
    commentsHtml = '<div class="home-cell-empty">댓글이 없습니다</div>';
  }

  return `
  <div style="padding: 16px;">
    <div style="text-align: center; margin-bottom: 16px;">
      <img src="/photo/${photo.id}/image" style="max-width: 100%; max-height: 400px; border: 1px solid #cce6ff; border-radius: 6px;" alt="photo">
    </div>
    <div style="margin-bottom: 8px;"><strong>제목:</strong> ${escapeHtml(photo.title)}</div>
    <div style="margin-bottom: 16px;"><strong>올린 날:</strong> ${escapeHtml(photo.created_at)}</div>
    <div style="margin-bottom: 16px;">${deleteBtnHtml}</div>
    <div style="margin-bottom: 8px;"><strong>댓글 (${photoCommentsCount})</strong></div>
    ${commentFormHtml}
    <div style="margin-top: 16px;">
      ${commentsHtml}
    </div>
  </div>`;
};

const getDiaryDetailContent = (diary, ownerId, ownerNickname, loggedInUserId, isOwner) => {
  let deleteBtnHtml = '';
  if (isOwner) {
    deleteBtnHtml = `<button onclick="deleteDiary(${diary.id})" style="padding: 6px 16px; background: #cc0000; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">삭제</button>`;
  }

  return `
  <div style="padding: 16px;">
    <div style="margin-bottom: 8px;"><strong>날짜:</strong> ${escapeHtml(diary.diary_date)}</div>
    <div style="margin-bottom: 8px;"><strong>제목:</strong> ${escapeHtml(diary.title)}</div>
    <div style="margin-bottom: 16px;">${deleteBtnHtml}</div>
    <div style="background: #f9fcff; border: 1px solid #cce6ff; border-radius: 6px; padding: 12px; font-size: 12px; white-space: pre-wrap;">${escapeHtml(diary.content)}</div>
  </div>`;
};

const getBoardDetailContent = (board, ownerId, ownerNickname, loggedInUserId, isOwner) => {
  let deleteBtnHtml = '';
  if (isOwner) {
    deleteBtnHtml = `<button onclick="deleteBoard(${board.id})" style="padding: 6px 16px; background: #cc0000; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">삭제</button>`;
  }

  return `
  <div style="padding: 16px;">
    <div style="margin-bottom: 8px;"><strong>작성일:</strong> ${escapeHtml(board.created_at)}</div>
    <div style="margin-bottom: 8px;"><strong>제목:</strong> ${escapeHtml(board.title)}</div>
    <div style="margin-bottom: 16px;">${deleteBtnHtml}</div>
    <div style="background: #f9fcff; border: 1px solid #cce6ff; border-radius: 6px; padding: 12px; font-size: 12px; white-space: pre-wrap;">${escapeHtml(board.content)}</div>
  </div>`;
};

module.exports = { escapeHtml, getLoginHtml, getSignupHtml, getDashboardHtml, getHompyHtml, getPhotoDetailContent, getDiaryDetailContent, getBoardDetailContent };
