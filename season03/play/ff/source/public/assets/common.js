document.addEventListener('click', (event) => {
  const opener = event.target.closest('[data-open-hompy]');
  if (!opener) return;
  event.preventDefault();
  const url = opener.getAttribute('data-open-hompy');
  const features = 'width=900,height=600,menubar=no,toolbar=no,location=no,status=no,resizable=no,scrollbars=yes';
  const opened = window.open(url, 'jjipHompy', features);
  if (!opened) window.location.href = url;
});
