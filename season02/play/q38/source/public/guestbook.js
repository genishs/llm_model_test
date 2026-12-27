// 방명록: 글자 수 표시, 삭제 확인, 500자 초과 차단
(function () {
  var MAX = 500;

  document.addEventListener('DOMContentLoaded', function () {
    var ta = document.querySelector('.gb-form textarea[name="content"]');
    var counter = document.querySelector('.gb-form .gb-count');
    if (ta && counter) {
      var update = function () {
        var n = ta.value.length;
        counter.textContent = n + '/' + MAX;
        counter.classList.toggle('over', n > MAX);
      };
      ta.addEventListener('input', update);
      update();
    }

    var form = document.querySelector('.gb-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        var v = ta ? ta.value : '';
        if (v.length > MAX) {
          e.preventDefault();
          var err = document.querySelector('.gb-flash');
          if (!err) {
            err = document.createElement('div');
            err.className = 'form-error gb-flash';
            form.parentNode.insertBefore(err, form);
          }
          err.textContent = '내용은 500자 이하로 작성해주세요.';
          if (ta) ta.focus();
        }
      });
    }

    // 현재 홈피 아이디: /hompy/<아이디> 의 pathname 에서
    var m = location.pathname.match(/^\/hompy\/([^/]+)/);
    var hompyUser = m ? decodeURIComponent(m[1]) : '';

    // 삭제: 확인 후 폼 제출
    document.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del');
        if (!confirm('삭제할까요?')) return;
        var f = document.createElement('form');
        f.method = 'post';
        f.action = '/hompy/' + encodeURIComponent(hompyUser) + '/guestbook/delete';
        var inp = document.createElement('input');
        inp.type = 'hidden';
        inp.name = 'id';
        inp.value = id;
        f.appendChild(inp);
        document.body.appendChild(f);
        f.submit();
      });
    });
  });
})();
