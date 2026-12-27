document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-popup]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const w = window.open(a.href, 'hompy', 'width=900,height=600,scrollbars=yes,resizable=yes');
      if (!w) window.location.href = a.href;
    });
  });
  document.querySelectorAll('[data-counter]').forEach((ta) => {
    const out = document.getElementById('gb-count');
    const upd = () => { if (out) out.textContent = `${ta.value.length}/500`; };
    ta.addEventListener('input', upd); upd();
  });
  document.querySelectorAll('[data-ilchon-open]').forEach((b) => { b.addEventListener('click', () => { const d = document.getElementById('ilchon-dialog'); if (d && d.showModal) d.showModal(); }); });
  document.querySelectorAll('[data-ilchon-close]').forEach((b) => { b.addEventListener('click', () => { const d = document.getElementById('ilchon-dialog'); if (d) d.close(); }); });
  document.querySelectorAll('form[data-confirm]').forEach((f) => {
    f.addEventListener('submit', (e) => { if (!window.confirm('삭제할까요?')) e.preventDefault(); });
  });
});
