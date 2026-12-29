const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { initDB, closeDB } = require("./src/db");
const F = require("./src/format");
const A = require("./src/auth");
const P = require("./src/photo");
const { countVisit } = require("./src/visitors");

const PORT = clampPort(Number(process.env.PORT) || 3000);
const DATA_DIR = process.env.DATA_DIR || "./data";
const PUBLIC_DIR = path.join(__dirname, "public");

const INDEX_TPL = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
const SIGNUP_TPL = fs.readFileSync(path.join(PUBLIC_DIR, "signup.html"), "utf8");
const HOMPY_TPL = fs.readFileSync(path.join(PUBLIC_DIR, "hompy.html"), "utf8");

function clampPort(p) {
  if (!Number.isFinite(p)) return 3000;
  return Math.max(1, Math.min(65535, Math.floor(p)));
}

function sendText(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type || "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function sendJSON(res, status, obj) {
  sendText(res, status, JSON.stringify(obj), "application/json; charset=utf-8");
}

function readBody(req, maxSize) {
  const limit = typeof maxSize === "number" && maxSize > 0 ? maxSize : 65536;
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error("payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      if (!buf.length) return resolve({});
      try {
        resolve(JSON.parse(buf.toString("utf8")));
      } catch (e) {
        reject(Object.assign(new Error("invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function setSessionCookie(res, token) {
  const maxAge = Math.floor(A.SESSION_TTL_MS / 1000);
  res.setHeader("Set-Cookie", A.SESSION_COOKIE + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + maxAge);
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", A.SESSION_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function publicUser(row) {
  return {
    id: row.id,
    loginId: row.login_id,
    nickname: row.nickname,
    bio: row.bio,
    mood: row.mood,
    moodText: row.mood_text,
    joinedAt: new Date(row.joined_at).toISOString()
  };
}

function sessionUser(db, req) {
  const cookies = A.parseCookies(req);
  const token = cookies[A.SESSION_COOKIE];
  if (!token) return null;
  const sess = A.getSession(db, token);
  if (!sess) return null;
  return A.getUserById(db, sess.user_id);
}

function wrap(res, req) {
  const t0 = process.hrtime.bigint();
  let status = 200;
  const orig = res.writeHead.bind(res);
  res.writeHead = (...args) => {
    status = args[0];
    return orig(...args);
  };
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const line = "[" + new Date().toISOString() + "] " + req.method + " " + req.url + " " + status + " " + Math.round(ms) + "ms";
    process.stdout.write(line + "\n");
  });
}

function renderRail(owner) {
  const avatar = F.avatarSVG(owner.id);
  return (
    '<div class="rail">' +
    '<div class="rail-avatar">' + avatar + "</div>" +
    '<div class="rail-name">' + F.escapeHTML(owner.nickname) + "</div>" +
    '<div class="rail-mood">TODAY IS 기분 <b>' + F.escapeHTML(owner.mood) + "</b>" +
    (owner.mood_text ? "<span>" + F.escapeHTML(owner.mood_text) + "</span>" : "") +
    "</div>" +
    '<div class="rail-text">' + F.escapeHTML(owner.bio) + "</div>" +
    '<div class="rail-bottom">' +
    '<button type="button" class="btn small" id="logout-btn">로그아웃</button>' +
    '<a class="btn small" href="/">홈으로</a>' +
    "</div>" +
    "</div>"
  );
}

function renderCounts(ownerRow) {
  const today = ownerRow ? ownerRow.today_count : 0;
  const total = ownerRow ? ownerRow.total_count : 0;
  return (
    '<div class="topbar-inner">' +
    '<span class="count-pair"><span class="count-label">TODAY <b id="today-count">' + F.formatCount(today) + "</b></span>" +
    '<span class="count-label">TOTAL <b id="total-count">' + F.formatCount(total) + "</b></span></span>" +
    '<span class="topbar-title">' + F.escapeHTML((ownerRow ? ownerRow.nickname : "") + "님의 미니홈피") + "</span>" +
    "</div>"
  );
}

function serveIndex(res, db, req) {
  const user = sessionUser(db, req);
  let panel;
  if (user) {
    panel =
      '<div class="auth-welcome"><b>' + F.escapeHTML(user.nickname) + "님의 미니홈피</b><br>" +
      '<button type="button" class="btn primary" id="open-hompy" data-id="' + user.id + '">내 미니홈피 열기</button> ' +
      '<button type="button" class="btn" id="logout-btn">로그아웃</button>' +
      '<span class="hint">' + F.formatDateTime(new Date()) + "</span></div>";
  } else {
    panel =
      '<div class="auth-box">' +
      '<h2>짭이월드 미니홈피</h2>' +
      '<p class="hint">미니홈피에 들어갑니다.</p>' +
      '<form id="login-form">' +
      '<label>아이디<input id="login-nick" autocomplete="username" required></label>' +
      '<label>비밀번호<input id="login-pass" type="password" autocomplete="current-password" required></label>' +
      '<button type="submit" class="btn primary">로그인</button>' +
      '<p class="error" id="login-error"></p>' +
      "</form>" +
      '<p class="hint small">계정이 없으면 <a href="/signup">회원가입</a>을 먼저 해 주세요.</p>' +
      "</div>";
  }
  sendText(res, 200, INDEX_TPL.replace("__AUTH_PANEL__", panel), "text/html; charset=utf-8");
}

function serveSignup(res) {
  sendText(res, 200, SIGNUP_TPL, "text/html; charset=utf-8");
}

function publicPhoto(row) {
  return {
    id: row.id,
    homeId: row.home_id,
    title: row.title,
    mime: row.mime,
    size: row.size,
    createdAt: new Date(row.created_at).toISOString(),
    fileUrl: "/api/photo/" + row.id + "/file"
  };
}

function commentRowWithAuthor(db, c) {
  return {
    id: c.id,
    authorId: c.author_id,
    authorLoginId: c.login_id,
    authorNickname: c.author_nickname,
    content: c.content,
    createdAt: new Date(c.created_at).toISOString()
  };
}

function photoWithComments(db, row) {
  const comments = db
    .prepare(
      "SELECT c.id, c.author_id, u.login_id, u.nickname AS author_nickname, c.content, c.created_at " +
      "FROM comment c JOIN users u ON u.id = c.author_id WHERE c.photo_id = ? ORDER BY c.id ASC"
    )
    .all(row.id)
    .map(commentRowWithAuthor);
  return Object.assign(publicPhoto(row), { comments: comments, commentCount: comments.length });
}

function normalizeDateInput(value) {
  if (typeof value !== "string") return F.todayKey();
  const t = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t.replace(/-/g, ".");
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(t)) return t;
  return F.todayKey();
}

function cardBlock(kind, label, items) {
  let list = "";
  if (!items || !items.length) {
    list = '<div class="card-text">새 글이 없습니다</div>';
  } else {
    items.slice(0, 3).forEach(function (it) {
      list +=
        '<button type="button" class="latest-link" data-open="' + kind + '">' +
        '<span class="latest-title">' + F.escapeHTML(it.title || "") + "</span>" +
        '<span class="latest-date">' + F.escapeHTML(it.date || "") + "</span>" +
        "</button>";
    });
  }
  return (
    '<div class="card" data-card-tab="' + kind + '">' +
    '<div class="card-title">' + label + "</div>" +
    '<div class="card-list">' + list + "</div>" +
    "</div>"
  );
}

function renderDiaryFormHtml() {
  return (
    '<form class="daily-form" id="diary-form">' +
    '<h4>새 다이어리 쓰기</h4>' +
    '<div class="form-row">' +
    '<label class="field">날짜 <input type="date" id="diary-date" value="' + F.escapeHTML(F.todayKey()) + '" required></label>' +
    '<label class="field">제목 <input type="text" id="diary-title" maxlength="50" required></label>' +
    "</div>" +
    '<label class="field">본문 <textarea id="diary-body" maxlength="5000" rows="4" required></textarea></label>' +
    '<p class="error" id="diary-error"></p>' +
    '<div class="form-actions"><button type="submit" class="btn primary">쓰기</button></div>' +
    "</form>"
  );
}

function renderPhotoFormHtml() {
  return (
    '<form class="upload-form" id="photo-form">' +
    '<h4>새 사진 올리기</h4>' +
    '<label class="field">제목 <input type="text" id="photo-title" maxlength="30" required></label>' +
    '<label class="field">사진 파일 <input type="file" id="photo-file" accept="image/png,image/jpeg" required></label>' +
    '<p class="error" id="photo-error"></p>' +
    '<div class="form-actions"><button type="submit" class="btn primary">올리기</button></div>' +
    "</form>"
  );
}

function renderBoardFormHtml() {
  return (
    '<form class="board-form" id="board-form">' +
    '<h4>새 게시판 글 쓰기</h4>' +
    '<label class="field">제목 <input type="text" id="board-title" maxlength="50" required></label>' +
    '<label class="field">본문 <textarea id="board-body" maxlength="3000" rows="4" required></textarea></label>' +
    '<p class="error" id="board-error"></p>' +
    '<div class="form-actions"><button type="submit" class="btn primary">쓰기</button></div>' +
    "</form>"
  );
}

function renderPanels(data) {
  const canWrite = !!data.canWrite;
  const diaryCard = cardBlock("diary", "다이어리", data.latest.diary || []);
  const photoCard = cardBlock("photo", "사진첩", data.latest.photo || []);
  const boardCard = cardBlock("board", "게시판", data.latest.board || []);
  const guestbookCard = data.entries && data.entries.length
    ? (
      '<div class="card" data-card-tab="guestbook">' +
      '<div class="card-title">방명록</div>' +
      '<div class="card-text">' + F.escapeHTML(String(data.entries[0].content).split("\n").slice(0, 3).join("\n")) + "</div>" +
      '<div class="card-date">' + F.formatDateTime(new Date(data.entries[0].createdAt)) + "</div>" +
      "</div>"
    )
    : (
      '<div class="card" data-card-tab="guestbook">' +
      '<div class="card-title">방명록</div>' +
      '<div class="card-text">새 글이 없습니다</div>' +
      "</div>"
    );
  return (
    '<div class="panels">' +
    '<section id="panel-home" class="panel active">' +
    '<div class="cards">' + diaryCard + photoCard + boardCard + guestbookCard + "</div>" +
    "</section>" +
    '<section id="panel-profile" class="panel">' +
    '<div class="panel-inner">' +
    '<h3>' + F.escapeHTML(data.owner.nickname) + "님의 프로필</h3>" +
    '<div class="panel-avatar">' + F.avatarSVG(data.owner.id) + "</div>" +
    '<p class="profile-text">' + F.escapeHTML(data.owner.bio) + "</p>" +
    '<p class="hint">아이디: <b>' + F.escapeHTML(data.owner.loginId) + "</b></p>" +
    '<p class="hint">가입일: ' + F.formatDateTime(new Date(data.owner.joinedAt)) + "</p>" +
    '<p class="hint">기분: <b>' + F.escapeHTML(data.owner.mood) + "</b>" +
    (data.owner.moodText ? " · " + F.escapeHTML(data.owner.moodText) : "") +
    "</p>" +
    "</div>" +
    "</section>" +
    '<section id="panel-diary" class="panel">' +
    '<div class="panel-inner">' +
    '<h3>다이어리</h3>' +
    (canWrite ? renderDiaryFormHtml() : '<p class="hint">다른 사람의 홈피에는 쓸 수 없어요.</p>') +
    '<div id="diary-list"></div>' +
    "</div>" +
    "</section>" +
    '<section id="panel-photo" class="panel">' +
    '<div class="panel-inner">' +
    '<h3>사진첩</h3>' +
    (canWrite ? renderPhotoFormHtml() : '<p class="hint">다른 사람의 홈피에는 쓸 수 있어요.</p>') +
    '<div id="photo-grid"></div>' +
    "</div>" +
    "</section>" +
    '<section id="panel-guestbook" class="panel">' +
    '<div class="panel-inner guestbook-inner" id="guestbook-panel"></div>' +
    "</section>" +
    '<section id="panel-board" class="panel">' +
    '<div class="panel-inner">' +
    '<h3>게시판</h3>' +
    (canWrite ? renderBoardFormHtml() : '<p class="hint">다른 사람의 홈피에는 쓸 수 있어요.</p>') +
    '<div id="board-list"></div>' +
    "</div>" +
    "</section>" +
    "</div>"
  );
}

function serveHompy(res, db, req, pathname, query) {
  const m = pathname.match(/^\/hompy\/([a-z0-9_]+)$/);
  if (!m) {
    sendText(res, 404, "존재하지 않는 미니홈피예요.");
    return;
  }
  const loginId = m[1];
  const self = sessionUser(db, req);
  if (!self) {
    res.writeHead(302, { Location: "/" });
    res.end();
    return;
  }
  const owner = A.findUserByLoginId(db, loginId);
  if (!owner) {
    sendText(res, 404, "존재하지 않는 미니홈피예요.");
    return;
  }
  const count = countVisit(db, owner.id, self.id);
  const ownerRow = A.getUserById(db, owner.id);
  const entries = db
    .prepare(
      "SELECT g.id, g.author_id, g.content, g.created_at, u.nickname AS author_nickname " +
      "FROM guestbook g JOIN users u ON u.id = g.author_id WHERE g.home_id = ? ORDER BY g.id DESC"
    )
    .all(owner.id);
  const total = entries.length;
  const entryList = entries.map((e, i) => ({
    id: e.id,
    authorId: e.author_id,
    authorNickname: e.author_nickname,
    content: e.content,
    createdAt: new Date(e.created_at).toISOString(),
    number: total - i
  }));
  const diaryRows = db
    .prepare(
      "SELECT id, home_id, date, title, body, created_at FROM diary WHERE home_id = ? ORDER BY date DESC, id DESC LIMIT 20"
    )
    .all(owner.id);
  const boardRows = db
    .prepare(
      "SELECT id, home_id, title, body, created_at FROM board WHERE home_id = ? ORDER BY id DESC LIMIT 20"
    )
    .all(owner.id);
  const photoRaw = db
    .prepare(
      "SELECT id, home_id, title, mime, data, size, created_at FROM photo WHERE home_id = ? ORDER BY id DESC LIMIT 30"
    )
    .all(owner.id);
  const photos = photoRaw.map((r) => photoWithComments(db, r));
  const data = {
    user: publicUser(self),
    ownerId: ownerRow.id,
    owner: publicUser(ownerRow),
    entries: entryList,
    total,
    today: count.today,
    totalCount: ownerRow.total_count,
    tab: query.get("tab") || "home",
    todayStr: F.todayKey(),
    canWrite: Number(self.id) === Number(ownerRow.id),
    diaryList: diaryRows.map((r) => ({
      id: r.id,
      date: r.date,
      title: r.title,
      body: r.body,
      createdAt: new Date(r.created_at).toISOString()
    })),
    boardList: boardRows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      createdAt: new Date(r.created_at).toISOString()
    })),
    photos: photos,
    latest: {
      diary: diaryRows.slice(0, 3).map((r) => ({ id: r.id, title: r.title, date: r.date })),
      photo: photos.slice(0, 3).map((r) => ({
        id: r.id,
        title: r.title,
        date: F.kstDateStr(Date.parse(r.createdAt)),
        commentCount: r.commentCount
      })),
      board: boardRows.slice(0, 3).map((r) => ({
        id: r.id,
        title: r.title,
        date: F.kstDateStr(Date.parse(r.createdAt))
      }))
    }
  };
  const html =
    HOMPY_TPL
      .replace("__RAIL__", renderRail(ownerRow))
      .replace("__COUNTS__", renderCounts(ownerRow))
      .replace("__TITLE__", F.escapeHTML(owner.nickname + "님의 미니홈피"))
      .replace("__PANELS__", renderPanels(data))
      .replace("__DATA__", F.jsonForScript(data));
  sendText(res, 200, html, "text/html; charset=utf-8");
}

function serveStatic(res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname.replace(/^\/+/, ""));
  } catch (e) {
    sendText(res, 404, "Not found");
    return;
  }
  if (rel === "" || rel === "favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  const allowed = /\.(css|js|svg|png|jpg|jpeg|gif|webp|ico|json|txt)$/;
  if (!allowed.test(rel)) {
    sendText(res, 404, "Not found");
    return;
  }
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    sendText(res, 404, "Not found");
    return;
  }
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      sendText(res, 404, "Not found");
      return;
    }
    const ext = path.extname(rel).slice(1);
    const type = {
      css: "text/css; charset=utf-8",
      js: "text/javascript; charset=utf-8",
      svg: "image/svg+xml",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      gif: "image/gif",
      webp: "image/webp",
      ico: "image/x-icon",
      json: "application/json; charset=utf-8",
      txt: "text/plain; charset=utf-8"
    }[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  wrap(res, req);
  const u = new URL(req.url, "http://localhost");
  const pathname = u.pathname;
  const query = u.searchParams;

  const handle = async () => {
    if (req.method === "GET" && pathname === "/healthz") {
      return sendJSON(res, 200, { ok: true, time: new Date().toISOString() });
    }
    if (req.method === "GET" && pathname === "/") {
      return serveIndex(res, db, req);
    }
    if (req.method === "GET" && pathname === "/signup") {
      return serveSignup(res);
    }
    if (req.method === "GET" && /^\/hompy\/[a-z0-9_]+$/.test(pathname)) {
      return serveHompy(res, db, req, pathname, query);
    }
    if ((pathname.startsWith("/css/") || pathname.startsWith("/js/")) && req.method === "GET") {
      return serveStatic(res, pathname);
    }
    if (req.method === "GET" && pathname === "/api/me") {
      const user = sessionUser(db, req);
      return sendJSON(res, 200, { loggedIn: !!user, user: user ? publicUser(user) : null });
    }
    if (pathname === "/api/login" && req.method === "POST") {
      const body = await readBody(req);
      const result = A.login(db, body.loginId, body.password);
      if (!result.ok) return sendJSON(res, 401, { error: result.error });
      const row = A.getUserById(db, result.userId);
      const session = A.createSession(db, row.id, A.newSessionToken());
      setSessionCookie(res, session.token);
      return sendJSON(res, 200, { ok: true, user: publicUser(row) });
    }
    if (pathname === "/api/logout" && req.method === "POST") {
      const cookies = A.parseCookies(req);
      A.destroySession(db, cookies[A.SESSION_COOKIE]);
      clearSessionCookie(res);
      return sendJSON(res, 200, { ok: true });
    }
    if (pathname === "/api/signup" && req.method === "POST") {
      const body = await readBody(req);
      const result = A.signup(db, body);
      if (!result.ok) return sendJSON(res, 400, { error: result.error });
      const row = A.getUserById(db, result.userId);
      const session = A.createSession(db, row.id, A.newSessionToken());
      setSessionCookie(res, session.token);
      return sendJSON(res, 200, { ok: true, user: publicUser(row) });
    }
    if (pathname === "/api/guestbook" && req.method === "POST") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const body = await readBody(req);
      const homeId = Number(body.homeId);
      const content = typeof body.content === "string" ? body.content : "";
      if (!Number.isInteger(homeId) || homeId < 1) return sendJSON(res, 400, { error: "잘못된 주소예요." });
      if (content.length > 500) return sendJSON(res, 400, { error: "글은 500자 이하로 입력해 주세요." });
      if (content.trim().length === 0) return sendJSON(res, 400, { error: "빈칸은 쓸 수 없어요." });
      const info = db
        .prepare("INSERT INTO guestbook (home_id, author_id, content, created_at) VALUES (?, ?, ?, ?)")
        .run(homeId, user.id, content, Date.now());
      const id = Number(info.lastInsertRowid);
      const total = db.prepare("SELECT COUNT(*) AS c FROM guestbook WHERE home_id = ?").get(homeId).c;
      return sendJSON(res, 201, { ok: true, id, number: total, total });
    }
    if (pathname === "/api/guestbook" && req.method === "GET") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const homeId = Number(query.get("homeId"));
      if (!Number.isInteger(homeId) || homeId < 1) return sendJSON(res, 400, { error: "잘못된 주소예요." });
      const entries = db
        .prepare(
          "SELECT g.id, g.author_id, g.content, g.created_at, u.nickname AS author_nickname " +
          "FROM guestbook g JOIN users u ON u.id = g.author_id WHERE g.home_id = ? ORDER BY g.id DESC"
        )
        .all(homeId);
      const entryList = entries.map((e, i) => ({
        id: e.id,
        authorId: e.author_id,
        authorNickname: e.author_nickname,
        content: e.content,
        createdAt: new Date(e.created_at).toISOString(),
        number: entries.length - i
      }));
      return sendJSON(res, 200, { entries: entryList, total: entryList.length });
    }
    const delMatch = pathname.match(/^\/api\/guestbook\/(\d+)$/);
    if (delMatch && req.method === "DELETE") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const entryId = Number(delMatch[1]);
      const entry = db
        .prepare("SELECT id, home_id, author_id, content, created_at FROM guestbook WHERE id = ?")
        .get(entryId);
      if (!entry) return sendJSON(res, 404, { error: "글을 찾을 수 없어요." });
      if (entry.author_id !== user.id && entry.home_id !== user.id) {
        return sendJSON(res, 403, { error: "삭제할 권한이 없어요." });
      }
      db.prepare("DELETE FROM guestbook WHERE id = ?").run(entryId);
      return sendJSON(res, 200, { ok: true });
    }
    if (pathname === "/api/diary" && req.method === "GET") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      let homeId = Number(query.get("homeId"));
      if (!Number.isInteger(homeId) || homeId < 1) homeId = user.id;
      if (homeId !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      const rows = db
        .prepare(
          "SELECT id, home_id, date, title, body, created_at FROM diary WHERE home_id = ? ORDER BY date DESC, id DESC LIMIT 20"
        )
        .all(homeId);
      return sendJSON(res, 200, {
        diary: rows.map((r) => ({
          id: r.id,
          date: r.date,
          title: r.title,
          body: r.body,
          createdAt: new Date(r.created_at).toISOString()
        }))
      });
    }
    if (pathname === "/api/diary" && req.method === "POST") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const body = await readBody(req);
      const homeId = Number(body.homeId);
      if (!Number.isInteger(homeId) || homeId < 1) return sendJSON(res, 400, { error: "잘못된 주소예요." });
      if (homeId !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      const title = typeof body.title === "string" ? body.title : "";
      const bodyText = typeof body.body === "string" ? body.body : "";
      if (!title) return sendJSON(res, 400, { error: "제목을 입력해 주세요." });
      if (title.length > 50) return sendJSON(res, 400, { error: "제목은 50자 이하로 입력해 주세요." });
      if (!bodyText) return sendJSON(res, 400, { error: "본문을 입력해 주세요." });
      if (bodyText.length > 5000) return sendJSON(res, 400, { error: "본문은 5,000자 이하로 입력해 주세요." });
      const date = normalizeDateInput(body.date);
      const info = db
        .prepare("INSERT INTO diary (home_id, date, title, body, created_at) VALUES (?, ?, ?, ?, ?)")
        .run(homeId, date, title, bodyText, Date.now());
      return sendJSON(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
    }
    const delDiaryMatch = pathname.match(/^\/api\/diary\/(\d+)$/);
    if (delDiaryMatch && req.method === "DELETE") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const id = Number(delDiaryMatch[1]);
      const row = db.prepare("SELECT id, home_id FROM diary WHERE id = ?").get(id);
      if (!row) return sendJSON(res, 404, { error: "글을 찾을 수 없어요." });
      if (row.home_id !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      db.prepare("DELETE FROM diary WHERE id = ?").run(id);
      return sendJSON(res, 200, { ok: true });
    }
    if (pathname === "/api/board" && req.method === "GET") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      let homeId = Number(query.get("homeId"));
      if (!Number.isInteger(homeId) || homeId < 1) homeId = user.id;
      if (homeId !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      const rows = db
        .prepare("SELECT id, home_id, title, body, created_at FROM board WHERE home_id = ? ORDER BY id DESC LIMIT 20")
        .all(homeId);
      return sendJSON(res, 200, {
        board: rows.map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          createdAt: new Date(r.created_at).toISOString()
        }))
      });
    }
    if (pathname === "/api/board" && req.method === "POST") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const body = await readBody(req);
      const homeId = Number(body.homeId);
      if (!Number.isInteger(homeId) || homeId < 1) return sendJSON(res, 400, { error: "잘못된 주소예요." });
      if (homeId !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      const title = typeof body.title === "string" ? body.title : "";
      const bodyText = typeof body.body === "string" ? body.body : "";
      if (!title) return sendJSON(res, 400, { error: "제목을 입력해 주세요." });
      if (title.length > 50) return sendJSON(res, 400, { error: "제목은 50자 이하로 입력해 주세요." });
      if (!bodyText) return sendJSON(res, 400, { error: "본문을 입력해 주세요." });
      if (bodyText.length > 3000) return sendJSON(res, 400, { error: "본문은 3,000자 이하로 입력해 주세요." });
      const info = db
        .prepare("INSERT INTO board (home_id, title, body, created_at) VALUES (?, ?, ?, ?)")
        .run(homeId, title, bodyText, Date.now());
      return sendJSON(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
    }
    const delBoardMatch = pathname.match(/^\/api\/board\/(\d+)$/);
    if (delBoardMatch && req.method === "DELETE") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const id = Number(delBoardMatch[1]);
      const row = db.prepare("SELECT id, home_id FROM board WHERE id = ?").get(id);
      if (!row) return sendJSON(res, 404, { error: "글을 찾을 수 없어요." });
      if (row.home_id !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      db.prepare("DELETE FROM board WHERE id = ?").run(id);
      return sendJSON(res, 200, { ok: true });
    }
    if (pathname === "/api/photo" && req.method === "POST") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const body = await readBody(req, 1048576);
      const homeId = Number(body.homeId);
      if (!Number.isInteger(homeId) || homeId < 1) return sendJSON(res, 400, { error: "잘못된 주소예요." });
      if (homeId !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      const title = typeof body.title === "string" ? body.title : "";
      if (!title) return sendJSON(res, 400, { error: "제목은 1자 이상 입력해 주세요." });
      if (title.length > 30) return sendJSON(res, 400, { error: "제목은 30자 이하로 입력해 주세요." });
      const raw = body.data;
      if (typeof raw !== "string") return sendJSON(res, 400, { error: "사진 파일을 선택해 주세요." });
      const buf = P.decodeBase64(raw);
      if (!buf.length) return sendJSON(res, 400, { error: "사진 파일을 선택해 주세요." });
      const chk = P.checkPhotoBytes(buf);
      if (!chk.ok) return sendJSON(res, 400, { error: chk.error });
      const count = db.prepare("SELECT COUNT(*) AS c FROM photo WHERE home_id = ?").get(user.id).c;
      if (count >= P.MAX_PHOTOS) return sendJSON(res, 400, { error: "사진첩은 30장까지입니다." });
      const info = db
        .prepare("INSERT INTO photo (home_id, title, mime, data, size, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(user.id, title, chk.mime, Buffer.from(buf), chk.size, Date.now());
      return sendJSON(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
    }
    const photoFileMatch = pathname.match(/^\/api\/photo\/(\d+)\/file$/);
    if (photoFileMatch && req.method === "GET") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const id = Number(photoFileMatch[1]);
      const row = db.prepare("SELECT id, mime, data, size FROM photo WHERE id = ?").get(id);
      if (!row) return sendJSON(res, 404, { error: "사진을 찾을 수 없어요." });
      res.writeHead(200, {
        "Content-Type": row.mime,
        "Content-Length": row.size,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      res.end(Buffer.from(row.data));
      return;
    }
    const photoGetMatch = pathname.match(/^\/api\/photo\/(\d+)$/);
    if (photoGetMatch && req.method === "GET") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const id = Number(photoGetMatch[1]);
      const row = db
        .prepare("SELECT id, home_id, title, mime, data, size, created_at FROM photo WHERE id = ?")
        .get(id);
      if (!row) return sendJSON(res, 404, { error: "사진을 찾을 수 없어요." });
      return sendJSON(res, 200, { photo: photoWithComments(db, row) });
    }
    const photoDelMatch = pathname.match(/^\/api\/photo\/(\d+)$/);
    if (photoDelMatch && req.method === "DELETE") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const id = Number(photoDelMatch[1]);
      const row = db.prepare("SELECT id, home_id FROM photo WHERE id = ?").get(id);
      if (!row) return sendJSON(res, 404, { error: "사진을 찾을 수 없어요." });
      if (row.home_id !== user.id) return sendJSON(res, 403, { error: "다른 사람의 홈피에는 쓸 수 있어요." });
      db.prepare("DELETE FROM comment WHERE photo_id = ?").run(id);
      db.prepare("DELETE FROM photo WHERE id = ?").run(id);
      return sendJSON(res, 200, { ok: true });
    }
    const commentMatch = pathname.match(/^\/api\/photo\/(\d+)\/comments$/);
    if (commentMatch && (req.method === "GET" || req.method === "POST")) {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const photoId = Number(commentMatch[1]);
      const existing = db.prepare("SELECT id FROM photo WHERE id = ?").get(photoId);
      if (!existing) return sendJSON(res, 404, { error: "사진을 찾을 수 없어요." });
      if (req.method === "GET") {
        const comments = db
          .prepare(
            "SELECT c.id, c.author_id, u.login_id, u.nickname AS author_nickname, c.content, c.created_at " +
            "FROM comment c JOIN users u ON u.id = c.author_id WHERE c.photo_id = ? ORDER BY c.id ASC"
          )
          .all(photoId);
        return sendJSON(res, 200, { comments: comments.map(commentRowWithAuthor) });
      }
      const body = await readBody(req);
      const content = typeof body.content === "string" ? body.content : "";
      if (!content || content.trim().length === 0) return sendJSON(res, 400, { error: "빈칸은 쓸 수 없어요." });
      if (content.length > 100) return sendJSON(res, 400, { error: "100자 이하로 입력해 주세요." });
      const info = db
        .prepare("INSERT INTO comment (photo_id, author_id, content, created_at) VALUES (?, ?, ?, ?)")
        .run(photoId, user.id, content, Date.now());
      return sendJSON(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
    }
    const commentDelMatch = pathname.match(/^\/api\/photo\/(\d+)\/comments\/(\d+)$/);
    if (commentDelMatch && req.method === "DELETE") {
      const user = sessionUser(db, req);
      if (!user) return sendJSON(res, 401, { error: "로그인이 필요해요." });
      const cid = Number(commentDelMatch[2]);
      const c = db
        .prepare(
          "SELECT c.id, c.photo_id, c.author_id, p.home_id AS photo_home_id FROM comment c JOIN photo p ON p.id = c.photo_id WHERE c.id = ?"
        )
        .get(cid);
      if (!c) return sendJSON(res, 404, { error: "코멘트를 찾을 수 없어요." });
      if (c.author_id !== user.id && c.photo_home_id !== user.id) {
        return sendJSON(res, 403, { error: "삭제할 권한이 없어요." });
      }
      db.prepare("DELETE FROM comment WHERE id = ?").run(cid);
      return sendJSON(res, 200, { ok: true });
    }
    return sendText(res, 404, "Not found");
  };

  handle().catch((err) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    try {
      sendText(res, status, status === 500 ? "Internal Server Error" : "Request error");
    } catch (e) {
      try { res.destroy(); } catch (e2) { /* ignore */ }
    }
  });
});

let db;
const { db: dbHandle } = initDB(DATA_DIR);
db = dbHandle;

const httpServer = server;
httpServer.listen(PORT, "0.0.0.0", () => {
  console.log("짭이월드 started: http://localhost:" + PORT + " (DATA_DIR=" + DATA_DIR + ")");
});

process.on("SIGTERM", () => {
  closeDB(db);
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
});

module.exports = { server: httpServer, db };
