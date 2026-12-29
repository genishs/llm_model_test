(function () {
  "use strict";

  var dataEl = document.getElementById("hompy-data");
  var data = JSON.parse(dataEl.textContent);
  var user = data.user;
  var ownerId = data.ownerId;

  var TABS = ["home", "profile", "diary", "photo", "guestbook", "board"];
  var PANELS = {
    home: document.getElementById("panel-home"),
    profile: document.getElementById("panel-profile"),
    diary: document.getElementById("panel-diary"),
    photo: document.getElementById("panel-photo"),
    guestbook: document.getElementById("panel-guestbook"),
    board: document.getElementById("panel-board")
  };

  var overlay = document.getElementById("detail-overlay");
  var sheet = document.getElementById("detail-sheet");

  var tabButtons = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  var guestInner = PANELS.guestbook ? PANELS.guestbook.querySelector(".guestbook-inner") : null;
  var gbText = null;
  var gbCount = null;
  var gbError = null;
  var gbForm = null;
  var gbList = null;
  var gbPageNav = null;
  var gbPage = 1;
  var PAGE_SIZE = 10;

  var KST_FMT = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  var KST_DT_FMT = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });

  function postJSON(url, payload) {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.text().then(function (t) {
        var parsed = {};
        try {
          parsed = t ? JSON.parse(t) : {};
        } catch (e) {
          parsed = {};
        }
        parsed.status = r.status;
        return parsed;
      });
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function kstParts(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    var parts = {};
    try {
      var fp = KST_FMT.formatToParts(d);
      for (var i = 0; i < fp.length; i++) {
        if (fp[i].type !== "literal") parts[fp[i].type] = fp[i].value;
      }
    } catch (e) {
      return null;
    }
    return parts;
  }

  function fmtKstDate(iso) {
    var p = kstParts(iso);
    if (!p || !p.year) return String(iso || "");
    return p.year + "." + p.month + "." + p.day;
  }

  function fmtDateTime(iso) {
    var p = kstParts(iso);
    if (!p || !p.year) return String(iso || "");
    return p.year + "." + p.month + "." + p.day + " " + pad2(Number(p.hour)) + ":" + pad2(Number(p.minute));
  }

  function renderGuestbook() {
    if (!guestInner) return;
    var entries = data.entries || [];
    var total = entries.length;
    data.total = total;
    var pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (gbPage > pages) gbPage = pages;
    var start = (gbPage - 1) * PAGE_SIZE;
    var slice = entries.slice(start, start + PAGE_SIZE);

    if (!gbForm) {
      gbForm = document.createElement("form");
      gbForm.className = "gb-form";
      gbForm.innerHTML =
        '<div class="gb-form-row">' +
        '<textarea name="gb-text" id="gb-text" maxlength="500" rows="2" placeholder="새 방명록 글을 작성하세요"></textarea>' +
        '<span class="gb-count" id="gb-count">0/500</span>' +
        "</div>" +
        '<p class="error" id="gb-error"></p>' +
        '<button type="submit" class="btn primary">글 쓰기</button>';
      guestInner.appendChild(gbForm);
      gbText = gbForm.querySelector("textarea");
      gbCount = gbForm.querySelector(".gb-count");
      gbError = gbForm.querySelector(".error");
      gbText.addEventListener("input", function () {
        gbCount.textContent = gbText.value.length + "/500";
      });
      gbForm.addEventListener("submit", function (e) {
        e.preventDefault();
        submitGuestbook();
      });
    }

    if (gbList && gbList.parentNode) {
      gbList.parentNode.removeChild(gbList);
      gbList = null;
    }
    if (gbPageNav && gbPageNav.parentNode) {
      gbPageNav.parentNode.removeChild(gbPageNav);
      gbPageNav = null;
    }

    if (!total) {
      gbList = document.createElement("div");
      gbList.className = "gb-list";
      var empty = document.createElement("div");
      empty.className = "gb-empty";
      empty.textContent = "새 글이 없습니다";
      gbList.appendChild(empty);
      guestInner.appendChild(gbList);
      return;
    }

    gbList = document.createElement("div");
    gbList.className = "gb-list";
    slice.forEach(function (e) {
      var canDelete = e.authorId === user.id || e.authorId === ownerId;
      var delBtn = canDelete
        ? '<button type="button" class="gb-del" data-del="' + e.id + '">삭제</button>'
        : "";
      var item = document.createElement("div");
      item.className = "gb-item";
      item.innerHTML =
        '<div class="gb-head">' +
        '<span class="gb-num">글 ' + e.number + "</span>" +
        '<span class="gb-author">' + escapeHtml(e.authorNickname) + "</span>" +
        "</div>" +
        '<div class="gb-content">' + escapeHtml(e.content) + "</div>" +
        '<div class="gb-head"><span class="gb-date">' + escapeHtml(fmtDateTime(e.createdAt)) + "</span>" + delBtn + "</div>";
      gbList.appendChild(item);
    });
    guestInner.appendChild(gbList);
    makeNav(pages);
  }

  function makeNav(pages) {
    if (!gbPageNav) {
      gbPageNav = document.createElement("div");
      gbPageNav.className = "gb-page";
      guestInner.appendChild(gbPageNav);
    }
    while (gbPageNav.firstChild) gbPageNav.removeChild(gbPageNav.firstChild);
    for (var p = 1; p <= pages; p++) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = String(p);
      (function (n) {
        b.addEventListener("click", function () {
          gbPage = n;
          renderGuestbook();
        });
      })(p);
      gbPageNav.appendChild(b);
    }
    var span = document.createElement("span");
    span.className = "gb-current";
    span.textContent = gbPage + " / " + pages;
    gbPageNav.appendChild(span);
  }

  function submitGuestbook() {
    if (!gbForm || !gbText) return;
    var content = gbText.value;
    if (content.trim().length === 0) {
      gbError.textContent = "빈칸은 쓸 수 없어요.";
      return;
    }
    if (content.length > 500) {
      gbError.textContent = "글은 500자 이하로 입력해 주세요.";
      return;
    }
    gbError.textContent = "";
    var btn = gbForm.querySelector("button[type=submit]");
    if (btn) btn.disabled = true;
    postJSON("/api/guestbook", { homeId: ownerId, content: content })
      .then(function (r) {
        if (r.ok !== true) throw r;
        data.entries.unshift({
          id: r.id,
          authorId: user.id,
          authorNickname: user.nickname,
          content: content,
          createdAt: new Date().toISOString(),
          number: r.number || 1
        });
        data.total = data.entries.length;
        gbPage = 1;
        gbText.value = "";
        gbCount.textContent = "0/500";
        renderGuestbook();
      })
      .catch(function (r) {
        gbError.textContent = (r && r.error) || "서버에 글쓰기가 실패했어요.";
      })
      .then(function () {
        var b = gbForm.querySelector("button[type=submit]");
        if (b) b.disabled = false;
      });
  }

  function updateGuestbookCard() {
    var card = document.querySelector('[data-card-tab="guestbook"]');
    if (!card || !data.entries.length) return;
    var textEl = card.querySelector(".card-text");
    if (textEl) textEl.textContent = data.entries[0].content.split("\n").slice(0, 3).join("\n");
    var dateEl = card.querySelector(".card-date");
    if (dateEl) dateEl.textContent = fmtDateTime(data.entries[0].createdAt);
  }

  function removeGuestbookEntry(id) {
    data.entries = data.entries.filter(function (e) {
      return String(e.id) !== String(id);
    });
    data.total = data.entries.length;
    gbPage = 1;
    renderGuestbook();
    updateGuestbookCard();
  }

  function switchTab(key) {
    if (TABS.indexOf(key) === -1) key = "home";
    tabButtons.forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === key);
    });
    Object.keys(PANELS).forEach(function (k) {
      if (PANELS[k]) PANELS[k].classList.toggle("active", k === key);
    });
    if (location.search !== "?tab=" + key) {
      history.replaceState(null, "", "?tab=" + key);
    }
  }

  tabButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchTab(btn.getAttribute("data-tab"));
    });
  });
  document.querySelectorAll("[data-card-tab]").forEach(function (card) {
    card.addEventListener("click", function () {
      switchTab(card.getAttribute("data-card-tab"));
    });
  });

  function findPhoto(id) {
    var list = data.photos || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  function findBoard(id) {
    var list = data.boardList || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  function renderDiaryList() {
    var list = document.getElementById("diary-list");
    if (!list) return;
    var items = data.diaryList || [];
    if (!items.length) {
      list.innerHTML = '<div class="list-empty">새 글이 없습니다</div>';
      return;
    }
    list.innerHTML = items
      .map(function (d) {
        var del = data.canWrite
          ? '<button type="button" class="gb-del" data-del="diary:' + d.id + '">삭제</button>'
          : "";
        return (
          '<article class="diary-item" data-diary-id="' + d.id + '">' +
          '<div class="diary-head">' +
          '<button type="button" class="diary-title" data-open="diary:' + d.id + '">' + escapeHtml(d.title) + "</button>" +
          del +
          "</div>" +
          '<div class="diary-body" hidden><p class="diary-meta">' + escapeHtml(fmtDateTime(d.createdAt)) + "</p>" +
          '<p class="diary-text">' + escapeHtml(d.body) + "</p></div>" +
          "</article>"
        );
      })
      .join("");
  }

  function renderBoardList() {
    var list = document.getElementById("board-list");
    if (!list) return;
    var items = data.boardList || [];
    if (!items.length) {
      list.innerHTML = '<div class="list-empty">새 글이 없습니다</div>';
      return;
    }
    list.innerHTML = items
      .map(function (b) {
        var del = data.canWrite
          ? '<button type="button" class="gb-del" data-del="board:' + b.id + '">삭제</button>'
          : "";
        return (
          '<article class="board-item" data-board-id="' + b.id + '">' +
          '<div class="board-head">' +
          '<button type="button" class="board-title" data-open="board:' + b.id + '">' + escapeHtml(b.title) + "</button>" +
          del +
          "</div>" +
          '<p class="board-date">' + escapeHtml(fmtDateTime(b.createdAt)) + "</p>" +
          "</article>"
        );
      })
      .join("");
  }

  function renderPhotoGrid() {
    var grid = document.getElementById("photo-grid");
    if (!grid) return;
    var photos = data.photos || [];
    if (!photos.length) {
      grid.innerHTML = '<div class="list-empty">새 글이 없습니다</div>';
      return;
    }
    grid.innerHTML = photos
      .map(function (p) {
        var meta =
          '<span class="photo-title">' + escapeHtml(p.title) + "</span>" +
          '<span class="photo-date">' + escapeHtml(fmtDateTime(p.createdAt)) + "</span>" +
          '<span class="photo-count">[' + p.commentCount + "]" + "</span>" +
          (data.canWrite
            ? '<button type="button" class="gb-del" data-del="photo:' + p.id + '">삭제</button>'
            : "");
        return (
          '<figure class="photo-item" data-open="photo:' + p.id + '" data-photo-id="' + p.id + '">' +
          '<img src="' + escapeHtml(p.fileUrl) + '" alt="' + escapeHtml(p.title) + '" loading="lazy">' +
          '<figcaption>' + meta + "</figcaption>" +
          "</figure>"
        );
      })
      .join("");
  }

  function openSheet(html) {
    sheet.innerHTML = html;
    overlay.hidden = false;
    document.body.classList.add("sheet-open");
  }

  function closeSheet() {
    overlay.hidden = true;
    sheet.innerHTML = "";
    document.body.classList.remove("sheet-open");
  }

  function closeUp() {
    var a = sheet.querySelector("[data-close]");
    if (a) a.focus();
  }

  function openPhotoModal(id) {
    var p = findPhoto(id);
    if (!p) return;
    var canDelete = !!data.canWrite;
    var comments = (p.comments || [])
      .map(function (c) {
        var canCDelete = c.authorId === user.id || (data.canWrite && c.authorId === ownerId);
        var del = canCDelete
          ? '<button type="button" class="pc-del" data-cdel="' + c.id + '">삭제</button>'
          : "";
        return (
          '<div class="pc-item">' +
          '<span class="pc-author"><a href="/hompy/' + encodeURIComponent(c.authorLoginId) + '" target="_blank">' + escapeHtml(c.authorNickname) + "</a></span>" +
          '<span class="pc-content">' + escapeHtml(c.content) + "</span>" +
          '<span class="pc-date">' + escapeHtml(fmtDateTime(c.createdAt)) + "</span>" +
          del +
          "</div>"
        );
      })
      .join("");
    openSheet(
      '<div class="sheet-inner">' +
      '<button type="button" class="sheet-close" data-close>×</button>' +
      '<img class="sheet-photo" src="' + escapeHtml(p.fileUrl) + '" alt="' + escapeHtml(p.title) + '">' +
      '<h3>' + escapeHtml(p.title) + "</h3>" +
      '<p class="sheet-meta">' + escapeHtml(fmtDateTime(p.createdAt)) + "</p>" +
      '<div class="pc-list">' + (comments || '<div class="pc-empty">코멘트가 없습니다</div>') + "</div>" +
      '<form class="pc-form" data-cform="' + p.id + '">' +
      '<input type="text" maxlength="100" placeholder="코멘트를 입력하세요" required>' +
      '<button type="submit" class="btn primary">코멘트</button>' +
      "</form>" +
      (canDelete
        ? '<button type="button" class="btn danger" data-del="photo:' + p.id + '">사진 삭제</button>'
        : "") +
      "</div>"
    );
  }

  function openBoardModal(id) {
    var b = findBoard(id);
    if (!b) return;
    openSheet(
      '<div class="sheet-inner">' +
      '<button type="button" class="sheet-close" data-close>×</button>' +
      '<h3>' + escapeHtml(b.title) + "</h3>" +
      '<p class="sheet-meta">' + escapeHtml(fmtDateTime(b.createdAt)) + "</p>" +
      '<div class="board-text">' + escapeHtml(b.body) + "</div>" +
      (data.canWrite
        ? '<button type="button" class="btn danger" data-del="board:' + b.id + '">삭제</button>'
        : "") +
      "</div>"
    );
  }

  function updatePhotoBadge(id) {
    var p = findPhoto(id);
    if (!p) return;
    var fig = document.querySelector('.photo-item[data-photo-id="' + id + '"]');
    if (fig) {
      var badge = fig.querySelector(".photo-count");
      if (badge) badge.textContent = "[" + p.commentCount + "]";
    }
  }

  function renderPhotoComments(p) {
    var listEl = sheet.querySelector(".pc-list");
    if (!listEl) return;
    var comments = p.comments || [];
    if (!comments.length) {
      listEl.innerHTML = '<div class="pc-empty">코멘트가 없습니다</div>';
      return;
    }
    listEl.innerHTML = comments
      .map(function (c) {
        var canCDelete = c.authorId === user.id || (data.canWrite && c.authorId === ownerId);
        var del = canCDelete
          ? '<button type="button" class="pc-del" data-cdel="' + c.id + '">삭제</button>'
          : "";
        return (
          '<div class="pc-item">' +
          '<span class="pc-author"><a href="/hompy/' + encodeURIComponent(c.authorLoginId) + '" target="_blank">' + escapeHtml(c.authorNickname) + "</a></span>" +
          '<span class="pc-content">' + escapeHtml(c.content) + "</span>" +
          '<span class="pc-date">' + escapeHtml(fmtDateTime(c.createdAt)) + "</span>" +
          del +
          "</div>"
        );
      })
      .join("");
  }

  function handleOpen(btn) {
    var open = btn.getAttribute("data-open");
    var m = /^(diary|board|photo)(?::(\d+))?$/.exec(open);
    if (!m) return;
    var kind = m[1];
    var id = m[2] ? Number(m[2]) : null;
    if (kind === "diary" && id) {
      switchTab("diary");
      var item = document.querySelector('.diary-item[data-diary-id="' + id + '"]');
      if (item) {
        var body = item.querySelector(".diary-body");
        if (body) body.hidden = !body.hidden;
      }
      return;
    }
    if (kind === "diary") {
      switchTab("diary");
      return;
    }
    if (kind === "board") {
      switchTab("board");
      if (id) openBoardModal(id);
      return;
    }
    if (kind === "photo") {
      switchTab("photo");
      if (id) openPhotoModal(id);
      return;
    }
  }

  function handleDel(del) {
    var open = del.getAttribute("data-del");
    if (/^\d+$/.test(open)) {
      if (!window.confirm("이 방명록 글을 삭제할까요?")) return;
      var gid = Number(open);
      fetch("/api/guestbook/" + encodeURIComponent(gid), { method: "DELETE" })
        .then(function (r) {
          if (!r.ok) throw new Error("bad");
          removeGuestbookEntry(gid);
        })
        .catch(function () {
          if (gbError) gbError.textContent = "삭제할 권한이 없어요.";
        });
      return;
    }
    var m = /^(diary|board|photo):(\d+)$/.exec(open);
    if (!m) return;
    var kind = m[1];
    var id = Number(m[2]);
    if (!window.confirm(kind === "photo" ? "사진과 코멘트를 삭제할까요?" : "이 글을 삭제할까요?")) return;
    fetch("/api/" + kind + "/" + id, { method: "DELETE" })
      .then(function (r) {
        if (!r.ok) {
          var err = new Error(r.status === 404 ? "존재하지 않는 글이에요." : "삭제할 권한이 없어요.");
          err.error = r.status === 404 ? "존재하지 않는 글이에요." : "삭제할 권한이 없어요.";
          throw err;
        }
        location.reload();
      })
      .catch(function () {
        var errEl = document.getElementById(kind + "-error");
        if (errEl) errEl.textContent = "삭제에 실패했어요.";
      });
  }

  document.addEventListener("click", function (e) {
    var cdel = e.target.closest("[data-cdel]");
    if (!cdel) return;
    var cid = cdel.getAttribute("data-cdel");
    var form = sheet.querySelector("[data-cform]");
    var pId = (form && form.getAttribute("data-cform")) || cdel.getAttribute("data-cform");
    fetch("/api/photo/" + pId + "/comments/" + cid, { method: "DELETE" })
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        var p = findPhoto(pId);
        if (p) {
          p.comments = p.comments.filter(function (c) {
            return String(c.id) !== String(cid);
          });
          p.commentCount = p.comments.length;
        }
        renderPhotoComments(p || { comments: [] });
        updatePhotoBadge(pId);
      })
      .catch(function () {});
  });

  document.addEventListener("click", function (e) {
    var del = e.target.closest("[data-del]");
    if (del) {
      e.preventDefault();
      handleDel(del);
      return;
    }
    var open = e.target.closest("[data-open]");
    if (open) {
      e.preventDefault();
      handleOpen(open);
    }
  });
  sheet.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeSheet();
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !overlay.hidden) closeSheet();
  });
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) closeSheet();
  });

  sheet.addEventListener("submit", function (e) {
    var form = e.target.closest("[data-cform]");
    if (!form) return;
    e.preventDefault();
    var pId = form.getAttribute("data-cform");
    var input = form.querySelector("input");
    var content = input.value;
    if (!content || content.trim().length === 0) return;
    if (content.length > 100) {
      input.focus();
      return;
    }
    postJSON("/api/photo/" + pId + "/comments", { content: content })
      .then(function (r) {
        if (r.ok !== true) throw new Error("bad");
        var p = findPhoto(pId);
        if (!p) return;
        p.comments.push({
          id: r.id,
          authorId: user.id,
          authorLoginId: data.user.loginId,
          authorNickname: user.nickname,
          content: content,
          createdAt: new Date().toISOString()
        });
        p.commentCount = p.comments.length;
        renderPhotoComments(p);
        updatePhotoBadge(pId);
      })
      .catch(function () {});
    input.value = "";
  });

  function submitDiary() {
    var form = document.getElementById("diary-form");
    if (!form) return;
    var dateEl = document.getElementById("diary-date");
    var titleEl = document.getElementById("diary-title");
    var bodyEl = document.getElementById("diary-body");
    var errEl = document.getElementById("diary-error");
    var title = titleEl.value;
    var body = bodyEl.value;
    if (!title) {
      errEl.textContent = "제목을 입력해 주세요.";
      return;
    }
    if (!body) {
      errEl.textContent = "본문을 입력해 주세요.";
      return;
    }
    postJSON("/api/diary", {
      homeId: ownerId,
      date: dateEl.value || "",
      title: title,
      body: body
    })
      .then(function (r) {
        if (r.ok !== true) throw r;
        location.reload();
      })
      .catch(function (r) {
        errEl.textContent = (r && r.error) || "서버에 글쓰기가 실패했어요.";
      });
  }

  function submitBoard() {
    var form = document.getElementById("board-form");
    if (!form) return;
    var titleEl = document.getElementById("board-title");
    var bodyEl = document.getElementById("board-body");
    var errEl = document.getElementById("board-error");
    var title = titleEl.value;
    var body = bodyEl.value;
    if (!title) {
      errEl.textContent = "제목을 입력해 주세요.";
      return;
    }
    if (!body) {
      errEl.textContent = "본문을 입력해 주세요.";
      return;
    }
    postJSON("/api/board", { homeId: ownerId, title: title, body: body })
      .then(function (r) {
        if (r.ok !== true) throw r;
        location.reload();
      })
      .catch(function (r) {
        errEl.textContent = (r && r.error) || "서버에 글쓰기가 실패했어요.";
      });
  }

  function submitPhoto() {
    var form = document.getElementById("photo-form");
    if (!form) return;
    var titleEl = document.getElementById("photo-title");
    var fileEl = document.getElementById("photo-file");
    var errEl = document.getElementById("photo-error");
    var title = titleEl.value;
    if (!title) {
      errEl.textContent = "제목은 1자 이상 입력해 주세요.";
      return;
    }
    if (!fileEl.files || !fileEl.files.length) {
      errEl.textContent = "사진 파일을 선택해 주세요.";
      return;
    }
    var file = fileEl.files[0];
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = String(reader.result);
      var b64 = dataUrl.replace(/^data:[^;]+;base64,/, "");
      postJSON("/api/photo", { homeId: ownerId, title: title, data: b64 })
        .then(function (r) {
          if (r.ok !== true) throw r;
          location.reload();
        })
        .catch(function (r) {
          errEl.textContent = (r && r.error) || "서버에 사진을 올릴 수 없어요.";
        });
    };
    reader.readAsDataURL(file);
  }

  function init() {
    renderDiaryList();
    renderPhotoGrid();
    renderBoardList();
    renderGuestbook();
    var m = /[?&]tab=([a-zA-Z]+)/.exec(location.search);
    switchTab(m ? m[1] : "home");
  }

  document.getElementById("diary-form") &&
    document.getElementById("diary-form").addEventListener("submit", function (e) {
      e.preventDefault();
      submitDiary();
    });
  document.getElementById("board-form") &&
    document.getElementById("board-form").addEventListener("submit", function (e) {
      e.preventDefault();
      submitBoard();
    });
  document.getElementById("photo-form") &&
    document.getElementById("photo-form").addEventListener("submit", function (e) {
      e.preventDefault();
      submitPhoto();
    });

  init();
})();
