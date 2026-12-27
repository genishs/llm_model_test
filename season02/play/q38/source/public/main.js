// 메인 페이지: "내 미니홈피 열기" 링크를 클릭 시 새 창으로 열기.
// 팝업이 막히면(위치가 null) 같은 탭에서 이동한다.
(function () {
  document.addEventListener('click', function (e) {
    const el = e.target.closest('#openMyHompy');
    if (!el) return;
    e.preventDefault();
    const url = el.getAttribute('data-hompy');
    if (!url) return;
    const w = window.open(url, '_blank', 'width=940,height=640');
    if (!w) window.location.href = url;
  });
})();
