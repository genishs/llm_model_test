// 다이어리·사진첩·게시판: 글자 수 표시, 삭제 확인
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    // 글자 수 카운터
    var pairs = [
      { ta: '.diary-form textarea[name="content"]', counter: '.diary-form .diary-count', max: 5000 },
      { ta: '.board-form textarea[name="content"]', counter: '.board-form .board-count', max: 3000 }
    ];
    pairs.forEach(function (p) {
      var ta = document.querySelector(p.ta);
      var counter = document.querySelector(p.counter);
      if (ta && counter) {
        var update = function () {
          var n = ta.value.length;
          counter.textContent = n + '/' + p.max;
          counter.classList.toggle('over', n > p.max);
        };
        ta.addEventListener('input', update);
        update();
      }
    });

    // 삭제: 확인 후 폼 제출
    var m = location.pathname.match(/^\/hompy\/([^/]+)/);
    var hompyUser = m ? decodeURIComponent(m[1]) : '';

    function bindDelete(selector, actionPath) {
      document.querySelectorAll(selector).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute(selector.slice(1).replace('[data-', 'data-').replace(']', ''));
          // data-속성 값 추출
          var attrs = btn.attributes;
          var delId = null;
          for (var i = 0; i < attrs.length; i++) {
            if (attrs[i].name.indexOf('data-') === 0 && attrs[i].name.endsWith('-del')) {
              delId = attrs[i].value;
              break;
            }
          }
          if (!delId) return;
          if (!confirm('삭제할까요?')) return;
          var f = document.createElement('form');
          f.method = 'post';
          f.action = actionPath;
          var inp = document.createElement('input');
          inp.type = 'hidden';
          inp.name = 'id';
          inp.value = delId;
          f.appendChild(inp);
          document.body.appendChild(f);
          f.submit();
        });
      });
    }

    bindDelete('[data-diary-del]', '/hompy/' + encodeURIComponent(hompyUser) + '/diary/delete');
    bindDelete('[data-board-del]', '/hompy/' + encodeURIComponent(hompyUser) + '/board/delete');
    bindDelete('[data-photo-del]', '/hompy/' + encodeURIComponent(hompyUser) + '/photo/delete');
  });
})();
