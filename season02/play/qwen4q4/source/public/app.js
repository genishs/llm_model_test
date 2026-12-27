'use strict';

// 짭이월드 클라이언트 스크립트:
// - "내 미니홈피 열기" 팝업
// - 글자수 카운터(data-counter-form, data-max)
// - 삭제 확인(data-confirm)
// - 일촌 신청 모달(data-ilchon-open/close)

document.addEventListener('click', (event) => {
  const openBtn = event.target.closest('[data-open-hompy]');
  if (openBtn) {
    event.preventDefault();
    const url = openBtn.getAttribute('data-open-hompy');
    window.open(url, 'jjabworld_hompy', 'width=940,height=680,menubar=no,toolbar=no,location=no');
    return;
  }

  const ilchonOpen = event.target.closest('[data-ilchon-open]');
  if (ilchonOpen) {
    event.preventDefault();
    const modal = document.querySelector('[data-ilchon-modal]');
    if (modal) {
      modal.hidden = false;
      const first = modal.querySelector('input, textarea, button');
      if (first) first.focus();
    }
    return;
  }

  const ilchonClose = event.target.closest('[data-ilchon-close]');
  if (ilchonClose) {
    event.preventDefault();
    const modal = document.querySelector('[data-ilchon-modal]');
    if (modal) modal.hidden = true;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const modal = document.querySelector('[data-ilchon-modal]');
  if (modal && !modal.hidden) modal.hidden = true;
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.matches('form[data-confirm]')) {
    const message = form.getAttribute('data-confirm');
    if (!window.confirm(message)) {
      event.preventDefault();
    }
  }
});

document.addEventListener('input', (event) => {
  const textarea = event.target;
  if (!textarea.matches('textarea[name="content"]')) return;
  const form = textarea.closest('form[data-counter-form]');
  if (!form) return;
  const counter = form.querySelector('[data-counter]');
  if (!counter) return;
  const max = Number.parseInt(form.getAttribute('data-max'), 10) || 500;
  counter.textContent = `${textarea.value.length}/${max}`;
});