'use strict';
/* browser-side helpers for the hompy window (no framework). */

(function () {
  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  window.countChars = function (textarea, countEl) {
    const len = textarea.value.length;
    countEl.textContent = len + '/' + (countEl.textContent.split('/')[1] || '500');
  };

  window.showError = function (sel, msg) {
    const el = document.querySelector(sel);
    if (el) el.textContent = msg || '';
  };

  // ---- guestbook ----

  async function postGuestbook(form) {
    const body = form.body.value;
    if (!body.trim()) { window.showError('.gb-error', '방명록 내용을 입력해주세요'); return false; }
    if (body.length > 500) { window.showError('.gb-error', '방명록은 500자까지 입력할 수 있습니다'); return false; }
    const res = await fetch('/guestbook-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ owner: form.owner.value, body: body }).toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.showError('.gb-error', data.error || '방명록을 저장하지 못했습니다'); return false; }
    location.reload();
    return true;
  }

  // ---- diary / board (shared submit) ----

  async function postEntry(form, endpoint, errSel, bodyName) {
    const body = form[bodyName].value;
    if (!body.trim()) { window.showError(errSel, '본문을 입력해주세요'); return false; }
    const fd = new FormData(form);
    const res = await fetch(endpoint, { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.showError(errSel, data.error || '저장하지 못했습니다'); return false; }
    location.reload();
    return true;
  }

  // ---- photo upload ----

  async function postPhoto(form) {
    const file = form.file.files[0];
    if (!file) { window.showError('.photo-error', '파일을 선택해주세요'); return false; }
    if (!/image\/(png|jpeg)/.test(file.type)) { window.showError('.photo-error', 'PNG 또는 JPEG 파일만 업로드할 수 있습니다'); return false; }
    if (file.size > 204800) { window.showError('.photo-error', '파일 크기는 200KB를 넘을 수 없습니다'); return false; }

    const reader = new FileReader();
    const dataUrl = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const fd = new FormData(form);
    fd.set('file', dataUrl);
    const res = await fetch('/photo-upload', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.showError('.photo-error', data.error || '사진을 업로드하지 못했습니다'); return false; }
    location.reload();
    return true;
  }

  // ---- comments ----

  async function postComment(form) {
    const body = form.body.value;
    if (!body.trim()) { window.showError('.comment-error', '댓글을 입력해주세요'); return false; }
    if (body.length > 100) { window.showError('.comment-error', '댓글은 100자까지 입력할 수 있습니다'); return false; }
    const res = await fetch('/comment-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ photo: form.photo.value, body: body }).toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.showError('.comment-error', data.error || '댓글을 저장하지 못했습니다'); return false; }
    location.reload();
    return true;
  }

  // ---- delete (guestbook / diary / photo / board / comment) ----

  async function remove(url) {
    if (!confirm('삭제할까요?')) return;
    const res = await fetch(url, { method: 'POST' });
    if (res.ok) location.reload();
    else window.showError('.gb-error', '삭제하지 못했습니다');
  }

  // ---- friends (일촌) ----

  async function postFriendsApply(form) {
    const target = form.target.value;
    const message = form.message.value;
    const myName = form.myName.value;
    const theirName = form.theirName.value;
    if (!/^[a-z0-9_]{4,16}$/.test(target)) { window.showError('.friends-error', '존재하지 않는 사용자입니다'); return false; }
    const fd = new FormData(form);
    const res = await fetch('/friends-apply', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.showError('.friends-error', data.error || '신청을 보낼 수 없습니다'); return false; }
    location.reload();
    return true;
  }

  async function friendsAction(url) {
    const res = await fetch(url, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) location.reload();
    else window.showError('.friends-error', data.error || '처리하지 못했습니다');
  }

  // ---- profile edit ----

  async function postProfile(form) {
    const fd = new FormData(form);
    const res = await fetch('/profile-update', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.showError('.profile-error', data.error || '저장하지 못했습니다'); return false; }
    location.reload();
    return true;
  }

  // ---- wave-riding ----

  async function randomWave(ownerEl) {
    const ownerId = ownerEl.getAttribute('data-owner');
    const res = await fetch('/hompy/' + ownerId + '/random');
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) { location.href = '/hompy/' + data.id; }
    else { alert(data.message || '방문할 수 없습니다'); }
  }

  document.addEventListener('submit', function (e) {
    const form = e.target;
    if (!form) return;
    if (form.classList.contains('gb-form')) { e.preventDefault(); postGuestbook(form); }
    else if (form.classList.contains('diary-form')) { e.preventDefault(); postEntry(form, '/diary-post', '.diary-error', 'body'); }
    else if (form.classList.contains('board-form')) { e.preventDefault(); postEntry(form, '/board-post', '.board-error', 'body'); }
    else if (form.classList.contains('photo-form')) { e.preventDefault(); postPhoto(form); }
    else if (form.classList.contains('comment-form')) { e.preventDefault(); postComment(form); }
    else if (form.classList.contains('friends-form')) { e.preventDefault(); postFriendsApply(form); }
    else if (form.classList.contains('profile-form')) { e.preventDefault(); postProfile(form); }
  });

  document.addEventListener('click', function (e) {
    const t = e.target.closest ? e.target.closest('[data-id],[data-diary],[data-photo],[data-board],[data-comment],[data-accept],[data-reject],[data-owner]') : null;
    if (!t) return;
    if (t.hasAttribute('data-gb-id') || t.classList.contains('del')) {
      // guestbook delete kept via data-id; others use specific data-* attributes
    }
    if (t.getAttribute('data-comment')) return remove('/comment/' + t.getAttribute('data-comment'));
    if (t.getAttribute('data-photo')) return remove('/photo/' + t.getAttribute('data-photo'));
    if (t.getAttribute('data-board')) return remove('/board/' + t.getAttribute('data-board'));
    if (t.getAttribute('data-diary')) return remove('/diary/' + t.getAttribute('data-diary'));
    if (t.getAttribute('data-id')) return remove('/guestbook/' + t.getAttribute('data-id'));
    if (t.getAttribute('data-accept')) return friendsAction('/friends/accept/' + t.getAttribute('data-accept'));
    if (t.getAttribute('data-reject')) return friendsAction('/friends/reject/' + t.getAttribute('data-reject'));
    if (t.hasAttribute('data-owner')) return randomWave(t);
  });

  document.addEventListener('click', function (e) {
    const t = e.target.closest ? e.target.closest('[data-id],[data-diary],[data-photo],[data-board],[data-comment]') : null;
    if (!t) return;
    if (t.hasAttribute('data-gb-id') || t.classList.contains('del')) {
      // guestbook delete kept via data-id; others use specific data-* attributes
    }
    if (t.getAttribute('data-comment')) return remove('/comment/' + t.getAttribute('data-comment'));
    if (t.getAttribute('data-photo')) return remove('/photo/' + t.getAttribute('data-photo'));
    if (t.getAttribute('data-board')) return remove('/board/' + t.getAttribute('data-board'));
    if (t.getAttribute('data-diary')) return remove('/diary/' + t.getAttribute('data-diary'));
    if (t.getAttribute('data-id')) return remove('/guestbook/' + t.getAttribute('data-id'));
  });
})();
