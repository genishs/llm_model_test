function bindCounter(areaSelector, viewSelector, max) {
  document.addEventListener('input', (event) => {
    const area = event.target.closest(areaSelector);
    if (!area) return;
    const view = document.querySelector(viewSelector);
    if (view) view.textContent = `${area.value.length}/${max}`;
  });
}

bindCounter('[data-counter]', '[data-counter-view]', 500);
bindCounter('[data-comment-counter]', '[data-comment-view]', 100);

document.addEventListener('click', (event) => {
  const del = event.target.closest('[data-delete-entry], [data-delete-url]');
  if (!del) return;
  event.preventDefault();
  if (!window.confirm('삭제할까요?')) return;
  const action = del.hasAttribute('data-delete-url')
    ? del.getAttribute('data-delete-url')
    : `/guestbook/${encodeURIComponent(del.getAttribute('data-delete-entry'))}/delete`;
  const form = document.createElement('form');
  form.method = 'post';
  form.action = action;
  document.body.appendChild(form);
  form.submit();
});

document.addEventListener('click', (event) => {
  const open = event.target.closest('[data-ilchon-open]');
  if (open) {
    event.preventDefault();
    const corner = open.closest('.ilchon-corner');
    const formWrap = corner && corner.querySelector('.ilchon-form');
    if (formWrap) formWrap.hidden = !formWrap.hidden;
    return;
  }
  const random = event.target.closest('#wave-random');
  if (random) {
    event.preventDefault();
    window.location.href = random.getAttribute('data-wave-url');
  }
});

document.addEventListener('change', (event) => {
  const select = event.target.closest('#wave-select');
  if (!select) return;
  const target = select.value;
  if (target) window.location.href = target;
});
