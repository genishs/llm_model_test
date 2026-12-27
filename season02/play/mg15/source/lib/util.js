function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtNum(n) { return Number(n || 0).toLocaleString('en-US'); }
function kstParts(date) {
  const d = new Date(date);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const o = {}; for (const p of parts) o[p.type] = p.value;
  return o;
}
function fmtDate(date) { const p = kstParts(date); return `${p.year}.${p.month}.${p.day}`; }
function fmtDateTime(date) { const p = kstParts(date); return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`; }
function todayKST() { const p = kstParts(new Date()); return `${p.year}-${p.month}-${p.day}`; }
function parseForm(raw) {
  const out = {};
  for (const [k, v] of new URLSearchParams(raw)) out[k] = v;
  return out;
}
function readBody(req, limit = 102400) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function readBodyBuffer(req, limit = 1048576) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function parseMultipart(buf, boundary) {
  const fields = {}; let file = null;
  if (!boundary) return { fields, file };
  const delim = Buffer.from('--' + boundary);
  let start = buf.indexOf(delim);
  if (start < 0) return { fields, file };
  start += delim.length;
  while (start < buf.length) {
    if (buf[start] === 45 && buf[start + 1] === 45) break;
    if (buf[start] === 13 && buf[start + 1] === 10) start += 2;
    const next = buf.indexOf(delim, start);
    if (next < 0) break;
    let part = buf.subarray(start, next);
    if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) part = part.subarray(0, part.length - 2);
    const sep = part.indexOf('\r\n\r\n');
    if (sep >= 0) {
      const head = part.subarray(0, sep).toString('utf8');
      const data = part.subarray(sep + 4);
      const disp = head.split('\r\n').find((l) => /^content-disposition:/i.test(l)) || '';
      const nameM = disp.match(/name="([^"]*)"/);
      const fileM = disp.match(/filename="([^"]*)"/);
      if (nameM) {
        if (fileM) { if (fileM[1]) file = { filename: fileM[1], data: Buffer.from(data) }; }
        else fields[nameM[1]] = data.toString('utf8');
      }
    }
    start = next + delim.length;
  }
  return { fields, file };
}
function redirect(res, loc) { res.writeHead(302, { Location: loc }); res.end(); }
function send(res, status, body, type = 'text/html; charset=utf-8') {
  const buf = Buffer.from(body, 'utf8');
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': buf.length, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; frame-ancestors 'self'" });
  res.end(buf);
}
module.exports = { esc, fmtNum, fmtDate, fmtDateTime, todayKST, parseForm, readBody, readBodyBuffer, parseMultipart, redirect, send };
