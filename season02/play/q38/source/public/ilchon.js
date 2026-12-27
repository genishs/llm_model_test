// 일촌 맺기 모달 열기/닫기
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('icAddBtn');
    var modal = document.getElementById('icModal');
    var closeBtn = document.getElementById('icModalClose');
    var cancelBtn = document.getElementById('icModalCancel');
    if (!btn || !modal) return;
    btn.addEventListener('click', function () { modal.hidden = false; });
    if (closeBtn) closeBtn.addEventListener('click', function () { modal.hidden = true; });
    if (cancelBtn) cancelBtn.addEventListener('click', function () { modal.hidden = true; });
    modal.addEventListener('click', function (e) {
      if (e.target === modal) modal.hidden = true;
    });
  });
})();
