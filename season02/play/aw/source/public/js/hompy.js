function loadGuestbook(hompyId, page) {
  fetch(`/api/guestbook/${hompyId}?page=${page || 1}`)
    .then(res => res.json())
    .then(data => {
      const container = document.getElementById('guestbook-entries');
      if (container) {
        container.innerHTML = '';
        if (data.entries && data.entries.length > 0) {
          data.entries.forEach(entry => {
            const div = document.createElement('div');
            div.className = 'guestbook-entry';
            div.innerHTML = `
              <div class="entry-header">
                <span class="author">${entry.author_nickname}</span>
                <span class="date">${entry.created_at}</span>
                ${entry.is_author || entry.is_owner ? `<button class="btn-delete" data-entry-id="${entry.id}">삭제</button>` : ''}
              </div>
              <div class="entry-content">${entry.content}</div>
            `;
            container.appendChild(div);
          });
        } else {
          container.innerHTML = '<p>방명록이 없습니다.</p>';
        }
        
        const pagination = document.getElementById('guestbook-pagination');
        if (pagination) {
          pagination.innerHTML = '';
          if (data.totalPages > 1) {
            for (let i = 1; i <= data.totalPages; i++) {
              const btn = document.createElement('button');
              btn.className = 'btn-page ' + (i === data.page ? 'active' : '');
              btn.textContent = i;
              btn.onclick = () => loadGuestbook(hompyId, i);
              pagination.appendChild(btn);
            }
          }
        }
      }
    });
}

function postGuestbook(hompyId) {
  const contentInput = document.getElementById('guestbook-content');
  const content = contentInput ? contentInput.value.trim() : '';
  
  if (!content) {
    alert('방명록 내용을 입력하세요.');
    return;
  }
  if (content.length > 500) {
    alert('방명록은 500자를 넘을 수 없습니다.');
    return;
  }
  
  fetch(`/api/guestbook/${hompyId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: content })
  })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        contentInput.value = '';
        loadGuestbook(hompyId);
      } else {
        alert(data.error || '방명록 등록 중 오류가 발생했습니다.');
      }
    });
}

function deleteGuestbookEntry(hompyId, entryId) {
  if (!confirm('방명록을 삭제하시겠습니까?')) {
    return;
  }
  
  fetch(`/api/guestbook/${hompyId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entry_id: entryId })
  })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        loadGuestbook(hompyId);
      } else {
        alert(data.error || '방명록 삭제 중 오류가 발생했습니다.');
      }
    });
}

function switchTab(tab) {
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(t => t.classList.remove('active'));
  const activeTab = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
  if (activeTab) activeTab.classList.add('active');
  
  const contentArea = document.getElementById('tab-content');
  if (contentArea) {
    contentArea.innerHTML = '<p>로딩 중...</p>';
  }
  
  if (tab === 'guestbook') {
    const hompyId = document.getElementById('hompy-id').value;
    loadGuestbook(hompyId);
  } else {
    if (contentArea) {
      contentArea.innerHTML = `<p>${tab} 탭은 준비 중입니다.</p>`;
    }
  }
}

document.addEventListener('DOMContentLoaded', function() {
  const deleteButtons = document.querySelectorAll('.btn-delete');
  deleteButtons.forEach(btn => {
    btn.onclick = function() {
      const hompyId = document.getElementById('hompy-id').value;
      const entryId = this.getAttribute('data-entry-id');
      deleteGuestbookEntry(hompyId, entryId);
    };
  });
  
  const guestbookForm = document.getElementById('guestbook-form');
  if (guestbookForm) {
    guestbookForm.onsubmit = function(e) {
      e.preventDefault();
      const hompyId = document.getElementById('hompy-id').value;
      postGuestbook(hompyId);
    };
  }
});
