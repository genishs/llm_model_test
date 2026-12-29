const FNS = {};

FNS.atSeoul = function () {
  return new Date(Date.now() + 9 * 60 * 60 * 1000 + (new Date().getTimezoneOffset() * 60000));
};

FNS.dateKey = function (d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "." + m + "." + day;
};

FNS.formatDateTime = function (d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return y + "." + m + "." + day + " " + hh + ":" + mm;
};

const KST_FMT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
});

function kstPartsFrom(ms) {
  try {
    const parts = KST_FMT.formatToParts(new Date(ms));
    const out = {};
    for (const p of parts) {
      if (p.type !== "literal") out[p.type] = p.value;
    }
    if (!out.year || !out.month || !out.day || !out.hour || !out.minute) throw new Error("missing parts");
    return out;
  } catch (e) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return {
      year: String(d.getFullYear()),
      month: pad(d.getMonth() + 1),
      day: pad(d.getDate()),
      hour: pad(d.getHours()),
      minute: pad(d.getMinutes())
    };
  }
}

FNS.kstParts = function (ms) {
  return kstPartsFrom(Number(ms) || Date.now());
};

FNS.kstDateStr = function (ms) {
  const p = kstPartsFrom(Number(ms) || Date.now());
  return p.year + "." + p.month + "." + p.day;
};

FNS.kstDateTimeStr = function (ms) {
  const p = kstPartsFrom(Number(ms) || Date.now());
  return p.year + "." + p.month + "." + p.day + " " + p.hour + ":" + p.minute;
};

FNS.todayKey = function () {
  return FNS.kstDateStr(Date.now());
};

FNS.formatCount = function (n) {
  return Number(n).toLocaleString("ko-KR");
};

FNS.escapeHTML = function (s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

FNS.escapeJSONString = function (s) {
  return String(s == null ? "" : s)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
};

FNS.avatarSVG = function (userId) {
  const h = FNS.hash(String(userId));
  const hairIdx = h % 4;
  const skinIdx = (h >> 2) % 4;
  const shirtIdx = (h >> 4) % FNS.shirtCount();
  const bgIdx = (h >> 7) % FNS.bgCount();

  const skin = FNS.skin[skinIdx];
  const hair = FNS.hair[hairIdx].color;
  const shirt = FNS.shirt[shirtIdx];
  const bg = FNS.bg[bgIdx];

  let hairBack = "", fringe = "";

  if (hairIdx === 1) {
    hairBack = '<path d="M28 46 C24 18 44 10 60 10 C76 10 96 18 92 46 L92 66 L76 60 L76 30 L60 36 L44 30 L44 60 L28 66 Z" fill="' + hair + '"/>';
    fringe = '<path d="M36 30 C44 22 50 20 60 20 C70 20 76 22 84 30 C76 26 68 26 60 28 C52 26 44 26 36 30 Z" fill="' + hair + '"/>';
  } else if (hairIdx === 2) {
    hairBack = '<circle cx="60" cy="40" r="30" fill="' + hair + '"/>';
    fringe = '<path d="M32 34 C38 18 46 14 60 14 C74 14 82 18 88 34 C82 26 74 24 66 24 C58 24 50 24 42 28 C38 30 34 32 32 34 Z" fill="' + hair + '"/>';
  } else if (hairIdx === 3) {
    hairBack = '<path d="M28 50 C22 24 36 14 60 14 C84 14 98 24 92 50 L96 62 L86 56 L86 34 L60 42 L34 34 L34 56 L24 62 Z" fill="' + hair + '"/>';
    fringe = '<path d="M36 32 C42 22 52 20 60 20 C68 20 78 22 84 32 C78 28 68 28 60 30 C52 28 42 28 36 32 Z" fill="' + hair + '"/>';
  } else {
    hairBack = '<path d="M30 46 C30 22 44 14 60 14 C76 14 90 22 90 46 Z" fill="' + hair + '"/>';
    fringe = '<path d="M34 30 C42 22 50 18 60 18 C70 18 78 22 86 30 C80 26 72 26 60 28 C48 26 40 26 34 30 Z" fill="' + hair + '"/>';
  }

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">' +
    '<rect x="0" y="0" width="120" height="120" rx="60" fill="' + bg + '"/>' +
    hairBack +
    '<circle cx="60" cy="58" r="32" fill="' + skin + '"/>' +
    '<path d="M34 52 C40 42 50 40 60 40 C70 40 80 42 86 52 C80 56 70 58 60 58 C50 58 40 56 34 52 Z" fill="' + hair + '" opacity="0.16"/>' +
    fringe +
    '<circle cx="48" cy="60" r="3.2" fill="#2b2118"/>' +
    '<circle cx="72" cy="60" r="3.2" fill="#2b2118"/>' +
    '<path d="M55 70 C58 73 62 73 65 70" stroke="#a34d5e" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    '<circle cx="41" cy="67" r="4" fill="#f0a3a3" opacity="0.55"/>' +
    '<circle cx="79" cy="67" r="4" fill="#f0a3a3" opacity="0.55"/>' +
    '<path d="M24 120 C26 100 40 92 60 92 C80 92 94 100 96 120 Z" fill="' + shirt + '"/>' +
    "</svg>"
  );
};

FNS.shirtCount = function () { return 8; };
FNS.bgCount = function () { return 5; };

FNS.skin = ["#FFD9B8", "#FFD0B0", "#F2C49B", "#D9A87C"];
FNS.hair = [
  { color: "#3B2E2A" },
  { color: "#1B1B1F" },
  { color: "#5A3A22" },
  { color: "#3A4A6B" }
];
FNS.shirt = ["#FF6B6B", "#4ECDC4", "#FFD93D", "#A78BFA", "#6EC6FF", "#FFA3B6", "#8BC34A", "#9C88F5"];
FNS.bg = ["#E3F2FD", "#FFF3E0", "#E0F7FA", "#F3E5F5", "#FBE9E7"];

FNS.hash = function (s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
};

FNS.jsonForScript = function (obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
};

FNS.nickname = function (nick) {
  return String(nick == null ? "" : nick).slice(0, 20);
};

FNS.bio = function (bio) {
  return String(bio == null ? "" : bio).slice(0, 100);
};

module.exports = FNS;
