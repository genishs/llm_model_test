document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-open-hompy]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const popup = window.open(link.href, 'miniWorldHompy', 'popup=yes,width=900,height=600,resizable=yes,scrollbars=no');
      if (!popup) window.location.assign(link.href);
      else popup.focus();
    });
  });

  document.querySelectorAll('textarea[maxlength]').forEach((textarea) => {
    const counter = textarea.closest('form')?.querySelector('[data-char-count]');
    if (!counter) return;
    const updateCount = () => {
      counter.textContent = `${Array.from(textarea.value).length}/${textarea.maxLength}`;
    };
    textarea.addEventListener('input', updateCount);
    updateCount();
  });

  document.querySelectorAll('[data-wave-select]').forEach((select) => {
    select.addEventListener('change', () => {
      if (select.value) window.location.assign(select.value);
      select.value = '';
    });
  });

  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
  });
});
