function postJSON(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }).then((r) => r.json().catch(() => ({})));
}

function doLogout() {
  fetch("/api/logout", { method: "POST" }).catch(function () {});
  location.href = "/";
}

async function doLogin() {
  const nick = document.getElementById("login-nick").value.trim();
  const pass = document.getElementById("login-pass").value;
  const err = document.getElementById("login-error");
  err.textContent = "";
  try {
    const data = await postJSON("/api/login", { loginId: nick, password: pass });
    if (!data.user) {
      err.textContent = data.error || "로그인이 실패했어요.";
      return;
    }
    location.href = "/";
  } catch (e) {
    err.textContent = "서버와 연결할 수 없어요.";
  }
}

async function doSignup() {
  const pw = document.getElementById("password").value;
  const pw2 = document.getElementById("password2").value;
  if (pw !== pw2) {
    document.getElementById("signup-error").textContent = "비밀번호가 일치하지 않아요.";
    return;
  }
  try {
    const data = await postJSON("/api/signup", {
      loginId: document.getElementById("login-id").value,
      nickname: document.getElementById("nickname").value,
      password: pw,
      bio: document.getElementById("bio").value,
      mood: document.getElementById("mood").value,
      moodText: document.getElementById("moodText").value
    });
    if (!data.user) {
      document.getElementById("signup-error").textContent = data.error || "가입에 실패했어요.";
      return;
    }
    location.href = "/";
  } catch (e) {
    document.getElementById("signup-error").textContent = "서버와 연결할 수 없어요.";
  }
}

function openHompy() {
  const btn = document.getElementById("open-hompy");
  let id = btn ? btn.getAttribute("data-id") : null;
  if (!id) {
    const m = location.pathname.match(/^\/hompy\/([a-z0-9_]+)$/);
    if (m) id = m[1];
  }
  if (!id) return;
  const w = window.open(
    "/hompy/" + id,
    "_blank",
    "width=900,height=600,left=50,top=40,scrollbars=no"
  );
  if (!w) location.href = "/hompy/" + id;
}

document.addEventListener("DOMContentLoaded", function () {
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      doLogin();
    });
  }
  const signForm = document.getElementById("signup-form");
  if (signForm) {
    signForm.addEventListener("submit", function (e) {
      e.preventDefault();
      doSignup();
    });
  }
  const openBtn = document.getElementById("open-hompy");
  if (openBtn) openBtn.addEventListener("click", openHompy);
  document.addEventListener("click", function (e) {
    if (e.target.closest("#logout-btn")) {
      e.preventDefault();
      doLogout();
    }
  });
});
