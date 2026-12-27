'use strict';
(function () {
  var trigger = document.querySelector('.ilchon-apply');
  var dialog = document.getElementById('ilchon-dialog');
  if (trigger && dialog) {
    trigger.addEventListener('click', function () {
      dialog.hidden = false;
      var first = dialog.querySelector('input[name="message"]');
      if (first) first.focus();
    });
    var cancel = document.getElementById('ilchon-cancel');
    if (cancel) cancel.addEventListener('click', function () { dialog.hidden = true; });
  }

  function decide(id, action) {
    fetch('/ilchon/' + encodeURIComponent(id) + '/' + action, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (res) {
        if (res.status === 200 && res.data.ok) {
          window.location.reload();
        } else {
          window.alert(res.data.error || '처리할 수 없습니다');
        }
      })
      .catch(function () { window.alert('처리 중 문제가 발생했습니다'); });
  }

  document.querySelectorAll('.ilchon-accept').forEach(function (btn) {
    btn.addEventListener('click', function () { decide(btn.getAttribute('data-id'), 'accept'); });
  });
  document.querySelectorAll('.ilchon-reject').forEach(function (btn) {
    btn.addEventListener('click', function () { decide(btn.getAttribute('data-id'), 'reject'); });
  });
})();
