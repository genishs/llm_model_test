// 나가는 응답의 주소 바꾸기.
// 작품은 자기가 사이트의 맨 위(/)에 있다고 알고 /login, /hompy/아이디 같은 주소를 쓴다. 여기서는 …/play/<별칭>/app/ 아래에 있으므로
// 응답을 내보내기 직전에 앞붙임을 더한다. 원본 파일은 그대로 두고, 작품별 예외 없이 아래 규칙만 쓴다.
//   · HTML: href src action formaction poster data background srcset, <meta refresh>, style, on* 스크립트
//   · CSS : url(/…), @import "/…"
//   · JS  : 화면 스크립트의 location 을 앞붙임을 아는 대리 객체(page.js 의 __playLocation)로. 문자열·주석·정규식 안은 건드리지 않는다.
//   · Location 머리말
// fetch·XMLHttpRequest·window.open·form.submit 처럼 실행할 때 정해지는 주소는 page.js 가 맡는다.

// c = { base: '/…/app', origin: 'http://localhost:3000', page: '/…/runtime/page.js' }
export function appUrl(v, c) {
  if (v.startsWith(c.origin) && /^([/?#]|$)/.test(v.slice(c.origin.length))) v = v.slice(c.origin.length) || '/';
  return v[0] === '/' && v[1] !== '/' && v[1] !== '\\' ? c.base + v : v;
}

const URL_ATTR = new Set(['href', 'src', 'action', 'formaction', 'poster', 'data', 'background', 'xlink:href']);
const ATTRS = String.raw`(?:"[^"]*"|'[^']*'|[^'">])*`;
const TAG = new RegExp(String.raw`<!--[\s\S]*?-->|<(script|style|textarea|title)\b(${ATTRS})>([\s\S]*?)(<\/\1\s*>)|<([a-zA-Z][^\s\/>]*)(${ATTRS})>`, 'gi');
const ATTR = /([^\s"'<>/=]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)/g;

function attrs(tag, s, c) {
  const refresh = tag === 'meta' && /http-equiv\s*=\s*["']?refresh/i.test(s);
  return s.replace(ATTR, (all, name, eq, val) => {
    const q = /^["']/.test(val) ? val[0] : '', v = q ? val.slice(1, -1) : val, n = name.toLowerCase();
    let w = v;
    if (URL_ATTR.has(n) && !(tag === 'base')) w = v.replace(/^\s*(\S[\s\S]*)$/, (_, u) => appUrl(u, c));
    else if (n === 'srcset') w = v.replace(/(^|,\s*)(\/[^\s,]*)/g, (_, a, u) => a + appUrl(u, c));
    else if (n === 'style') w = rewriteCss(v, c);
    else if (n.startsWith('on')) w = rewriteJs(v);
    else if (n === 'content' && refresh) w = v.replace(/(url\s*=\s*["']?)(\S+)/i, (_, a, u) => a + appUrl(u, c));
    return w === v ? all : name + eq + q + w + q;
  });
}
export function rewriteHtml(html, c) {
  html = html.replace(TAG, (all, raw, rawAttrs, body, close, tag, a) => {
    if (raw) {
      const t = raw.toLowerCase();
      if (t === 'script') { const type = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(rawAttrs)?.[1] || ''; if (!type || /javascript|module/i.test(type)) body = rewriteJs(body); } else if (t === 'style') body = rewriteCss(body, c);
      return `<${raw}${attrs(t, rawAttrs, c)}>${body}${close}`;
    }
    return tag ? `<${tag}${attrs(tag.toLowerCase(), a, c)}>` : all;
  });
  // page.js 를 다른 스크립트보다 먼저 넣는다
  const tag = `<script src="${c.page}" data-base="${c.base}" data-origin="${c.origin}"></script>`;
  const at = /<head\b[^>]*>/i.exec(html) || /<html\b[^>]*>/i.exec(html) || /<!doctype[^>]*>/i.exec(html);
  return at ? html.slice(0, at.index + at[0].length) + tag + html.slice(at.index + at[0].length) : tag + html;
}
export function rewriteCss(css, c) {
  return css.replace(/(url\(\s*)(["']?)([^"')]+)/gi, (_, a, q, u) => a + q + appUrl(u, c)).replace(/(@import\s+)(["'])([^"']+)/gi, (_, a, q, u) => a + q + appUrl(u, c));
}

// 자바스크립트를 훑어 문자열·주석·정규식·템플릿 글자는 그대로 두고 코드 부분만 바꾼다
// onCode(코드 조각, 앞의 글), onString(따옴표 글자, 바로 앞 코드): esm.js 가 import 문을 다룰 때 쓴다
export function rewriteJs(src, onCode = swap, onString = null) {
  let out = '', code = '', i = 0; const depth = []; // depth: 템플릿 ${ } 안의 중괄호 깊이
  let prev = ''; // 앞의 뜻 있는 글자(정규식인지 나눗셈인지 가리는 데 쓴다)
  const flush = () => { out += onCode(code, out); code = ''; };
  const skip = (n) => { flush(); out += src.slice(i, i + n); i += n; };
  const template = () => { // i 는 ` 다음 또는 } 다음
    let j = i; while (j < src.length && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) j += src[j] === '\\' ? 2 : 1;
    if (src[j] === '`') { skip(j + 1 - i); prev = '`'; } else { skip(j + 2 - i); depth.push(0); prev = '('; }
  };
  while (i < src.length) {
    const ch = src[i], two = src.slice(i, i + 2);
    if (two === '//') { const e = src.indexOf('\n', i); skip((e < 0 ? src.length : e) - i); continue; }
    if (two === '/*') { const e = src.indexOf('*/', i + 2); skip((e < 0 ? src.length : e + 2) - i); continue; }
    if (ch === '"' || ch === "'") { let j = i + 1; while (j < src.length && src[j] !== ch && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1; const v = onString?.(src.slice(i, j + 1), code); if (v == null) skip(j + 1 - i); else { flush(); out += v; i = j + 1; } prev = ch; continue; }
    if (ch === '`') { skip(1); template(); continue; }
    if (ch === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || !prev || /\b(return|typeof|case|in|of|void|delete|throw|do|else)\s*$/.test(code))) {
      let j = i + 1, cls = false; while (j < src.length && src[j] !== '\n' && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      skip(j + 1 - i); prev = '/'; continue;
    }
    if (depth.length) { if (ch === '{') depth[depth.length - 1]++; else if (ch === '}') { if (depth.at(-1) === 0) { depth.pop(); skip(1); template(); continue; } depth[depth.length - 1]--; } }
    code += ch; if (/\S/.test(ch)) prev = ch; i++;
  }
  flush(); return out;
}
// location · window.location 은 바꾸고, obj.location 이나 { location: … } 는 그대로 둔다
const LOC = /(?:(?<![\w$.])(?:window|document|self|globalThis|top|parent)\s*\??\.\s*)?(?<![\w$])location(?![\w$])/g;
function swap(code, before) {
  if (!code.includes('location')) return code;
  return code.replace(LOC, (m, at) => {
    const head = (code.slice(0, at) || before).trimEnd(), next = code.slice(at + m.length).trimStart()[0];
    if (m === 'location' && (head.endsWith('.') || (next === ':' && /[{,]$/.test(head)))) return m;
    return '__playLocation';
  });
}
