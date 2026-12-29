document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-open-hompy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.openHompy;
      const win = window.open(url, 'hompy', 'width=900,height=600,noopener');
      if (!win) window.location.href = url;
    });
  });
  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      if (!window.confirm(form.dataset.confirm)) e.preventDefault();
    });
  });
  document.querySelectorAll('[data-counter]').forEach((ta) => {
    const max = ta.dataset.max || '500';
    const counter = (ta.closest('form') || document).querySelector('[data-count]');
    const update = () => { if (counter) counter.textContent = `${[...ta.value].length}/${max}`; };
    ta.addEventListener('input', update); update();
  });
});
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-wave-select]').forEach((sel) => {
    sel.addEventListener('change', () => { if (sel.value) window.location.href = sel.value; });
  });
});
