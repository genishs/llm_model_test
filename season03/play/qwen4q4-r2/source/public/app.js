'use strict';

// 짭이월드 클라이언트 스크립트 — 최소한만 (서버 쪽 검증이 항상 우선)

document.addEventListener('DOMContentLoaded', () => {
  // 방명록 글자 수 표시 (0/500)
  const body = document.getElementById('gb-body');
  const counter = document.getElementById('gb-count');
  if (body && counter) {
    const update = () => {
      const n = Array.from(body.value).length;
      counter.textContent = `${n}/500`;
    };
    body.addEventListener('input', update);
    update();
  }

  // 삭제 전 확인
  document.querySelectorAll('form.js-confirm').forEach((form) => {
    form.addEventListener('submit', (e) => {
      const msg = form.getAttribute('data-confirm') || '삭제할까요?';
      if (!window.confirm(msg)) e.preventDefault();
    });
  });

  // 글자 수 표시 — data-counter / data-max 를 단 모든 입력창 (v2 다이어리·게시판·댓글)
  document.querySelectorAll('[data-counter]').forEach((el) => {
    const target = document.getElementById(el.getAttribute('data-counter'));
    if (!target) return;
    const max = Number(el.getAttribute('data-max')) || 0;
    const update = () => {
      const n = Array.from(el.value).length;
      target.textContent = `${n}/${max}`;
    };
    el.addEventListener('input', update);
    update();
  });

  // 내 미니홈피 열기 — 900×600 새 창, 팝업 차단 시 같은 탭에서 이동
  const openBtn = document.getElementById('open-hompy');
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      const url = openBtn.getAttribute('data-url');
      const w = window.open(url, 'jjimbhome', 'width=918,height=660,menubar=no,toolbar=no,location=no,status=no,scrollbars=no');
      if (!w || typeof w.focus !== 'function') window.location.href = url;
      else w.focus();
    });
  }

  // 파도타기 (v3 §E) — 일촌 선택 시 그 홈피로, 랜덤 버튼은 서버가 고른 홈피로
  const padotagiSelect = document.getElementById('padotagi-select');
  if (padotagiSelect) {
    padotagiSelect.addEventListener('change', () => {
      if (padotagiSelect.value) window.location.href = padotagiSelect.value;
    });
  }
  const padotagiRandom = document.getElementById('padotagi-random');
  if (padotagiRandom) {
    padotagiRandom.addEventListener('click', () => {
      window.location.href = padotagiRandom.getAttribute('data-url');
    });
  }

  // 일촌 맺기 폼 열기/닫기 (남의 홈피 좌측 열)
  const ilchonOpen = document.getElementById('ilchon-open');
  const ilchonForm = document.getElementById('ilchon-form');
  if (ilchonOpen && ilchonForm) {
    ilchonOpen.addEventListener('click', () => {
      ilchonForm.hidden = !ilchonForm.hidden;
    });
  }
});