'use strict';
(function () {
  function wireCounter(selector, max) {
    var area = document.querySelector(selector);
    var counter = area ? area.parentNode.querySelector('.counter') : null;
    if (area && counter) {
      area.addEventListener('input', function () {
        counter.textContent = area.value.length + '/' + max;
      });
    }
  }
  wireCounter('.gb-form textarea', 500);
  var diaryArea = document.querySelector('.diary-pane .write-form textarea');
  if (diaryArea) wireCounter('.diary-pane .write-form textarea', 5000);
  var boardArea = document.querySelector('.board-pane .write-form textarea');
  if (boardArea) wireCounter('.board-pane .write-form textarea', 3000);

  var win = document.querySelector('.hompy-window');
  var fallbackOwner = win ? win.getAttribute('data-owner') : null;

  var ROUTES = {
    guestbook: function (owner, id) { return '/hompy/' + owner + '/guestbook/' + id + '/delete'; },
    diary: function (owner, id) { return '/hompy/' + owner + '/diary/' + id + '/delete'; },
    board: function (owner, id) { return '/hompy/' + owner + '/board/' + id + '/delete'; },
    photo: function (owner, id) { return '/hompy/' + owner + '/photo/' + id + '/delete'; }
  };

  document.querySelectorAll('.gb-del, .del-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!window.confirm('삭제할까요?')) return;
      var kind = btn.classList.contains('gb-del') ? 'guestbook' : btn.getAttribute('data-kind');
      var owner = encodeURIComponent(btn.getAttribute('data-owner') || fallbackOwner);
      var id = btn.getAttribute('data-entry') || btn.getAttribute('data-id');
      var route = ROUTES[kind];
      if (!route) return;
      fetch(route(owner, encodeURIComponent(id)), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      })
        .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
        .then(function (res) {
          if (res.status === 200 && res.data.ok) {
            window.location.reload();
          } else {
            window.alert(res.data.error || '삭제할 수 없습니다');
          }
        })
        .catch(function () { window.alert('삭제 중 문제가 발생했습니다'); });
    });
  });
})();
