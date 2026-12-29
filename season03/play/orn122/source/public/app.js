'use strict';
// Progressive enhancement only. All user text is escaped server-side.

// Per-form character counter (0/max) for diary / board / guestbook / comment.
document.querySelectorAll('form').forEach(function (form) {
  const ta = form.querySelector('textarea');
  const out = form.querySelector('.gb-count');
  if (!ta || !out) return;
  const limit = Number(ta.maxLength) || 0;
  if (!limit) return;
  const update = () => { out.textContent = ta.value.length + '/' + limit; };
  ta.addEventListener('input', update);
  update();
});

// Delete buttons: confirm, then POST to the entry's delete URL.
document.addEventListener('click', function (e) {
  const btn = e.target.closest('[data-del], .gb-del-btn');
  if (!btn) return;
  const action = btn.getAttribute('data-del') || btn.getAttribute('data-action') || '';
  if (!action) return;
  if (!confirm('삭제할까요?')) return;
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  document.body.appendChild(form);
  form.submit();
});

// Photo upload: read the file as base64 and POST JSON (no multipart).
(function photoUpload() {
  document.addEventListener('submit', function (e) {
    const form = e.target.closest('.ph-upload');
    if (!form) return;
    e.preventDefault();
    const fileInput = form.querySelector('input[type="file"]');
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!file) { alert('파일을 선택해 주세요'); return; }
    if (file.size > 200 * 1024) { alert('사진은 200KB 이하로 올려 주세요'); return; }
    const action = form.getAttribute('data-upload') || '';
    const albumUrl = action.replace(/\/photo\/upload$/, '') + '?tab=photo';
    const reader = new FileReader();
    reader.onload = function () {
      const b64 = String(reader.result).replace(/^data:[^,]*,/, '');
      const title = (form.querySelector('input[name="title"]') || {}).value || '';
      fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: b64, title: title }),
      }).then(function (r) {
        return r.text().then(function (html) {
          const m = html.match(/<script>alert\((.*?)\)<\/script>/);
          if (m) { try { alert(JSON.parse(m[1])); } catch (_) { /* ignore */ } }
          location.href = albumUrl;
        });
      });
    };
    reader.readAsDataURL(file);
  });
})();

// 일촌 신청 모달: open on #openIlchon, wire the form action to the owner, close.
(function ilchonModal() {
  const opener = document.getElementById('openIlchon');
  const modal = document.getElementById('ilchonModal');
  if (!opener || !modal) return;
  const owner = opener.getAttribute('data-id') || '';
  const form = modal.querySelector('form');
  if (form) form.setAttribute('action', '/hompy/' + encodeURIComponent(owner) + '/friend/request');
  const close = () => modal.classList.remove('open');
  const closeBtn = document.getElementById('ilchonClose');
  const cancelBtn = document.getElementById('ilchonCancel');
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (cancelBtn) cancelBtn.addEventListener('click', close);
  opener.addEventListener('click', (e) => { e.preventDefault(); modal.classList.add('open'); });
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
})();

// 일촌 수락/거절: confirm on reject, then submit the existing form (keeps hidden fields).
document.addEventListener('click', function (e) {
  const btn = e.target.closest('.ilchon-act-btn');
  if (!btn) return;
  e.preventDefault();
  if (btn.dataset.action === 'reject' && !confirm('이 신청을 거절할까요?')) return;
  const form = btn.closest('form');
  if (form) form.submit();
});

// 파도타기: select -> go to that friend; 랜덤 -> GET the random endpoint.
(function waveRiding() {
  const select = document.getElementById('waveSelect');
  if (select) select.addEventListener('change', () => {
    const id = select.value;
    if (!id) return;
    location.href = '/hompy/' + encodeURIComponent(id) + '?tab=home';
  });
  const random = document.getElementById('waveRandom');
  if (random) random.addEventListener('click', () => {
    location.href = random.getAttribute('data-url') || '';
  });
})();

// "내 미니홈피 열기": open a 900x600 popup; fall back to same-tab nav if blocked.
(function openPopup() {
  const btn = document.getElementById('openHompy');
  if (!btn) return;
  const id = btn.getAttribute('data-id') || '';
  const url = '/hompy/' + encodeURIComponent(id) + '?tab=home';
  btn.addEventListener('click', () => {
    const win = window.open(url, 'hompy', 'width=900,height=600,resizable=yes,scrollbars=yes');
    if (!win || win.closed) { location.href = url; }
  });
})();
