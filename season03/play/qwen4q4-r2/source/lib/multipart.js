'use strict';

// multipart/form-data 본문을 직접 해석한다. 외부 패키지 대신 최소한만 구현한다.
// 반환: { fields: {이름: 문자열}, files: [{ name, filename, type, data: Buffer }] }
// 경계선을 못 찾으면 null.

const DOUBLE_CRLF = Buffer.from('\r\n\r\n');
const CR = 0x0d;
const LF = 0x0a;
const DASH = 0x2d;

function boundaryFromContentType(contentType) {
  const m = /;\s*boundary=(?:"([^"]+)"|([^";]+))/i.exec(String(contentType || ''));
  if (!m) return null;
  const raw = String(m[1] || m[2] || '').trim();
  return raw.length > 0 ? raw : null;
}

// content-disposition 의 quoted-in 속성만 읽는다(name= 가 filename= 에 걸리지 않게 속성 단위로 분리).
function parseAttrs(value) {
  const out = Object.create(null);
  const re = /([A-Za-z0-9!#$%&'*+.^_`|~-]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(value)) !== null) out[m[1].toLowerCase()] = m[2];
  return out;
}

function parseHeaders(text) {
  const out = Object.create(null);
  for (const line of String(text).split('\r\n')) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    out[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  }
  return out;
}

function parseMultipart(body, contentType) {
  if (!Buffer.isBuffer(body)) return null;
  const boundary = boundaryFromContentType(contentType);
  if (!boundary) return null;

  const delim = Buffer.from(`--${boundary}`);
  const fields = Object.create(null);
  const files = [];
  let pos = 0;

  for (;;) {
    const start = body.indexOf(delim, pos);
    if (start === -1) break;

    let p = start + delim.length;
    if (body[p] === DASH && body[p + 1] === DASH) break; // 종료 줄(--boundary--)
    if (body[p] === CR && body[p + 1] === LF) p += 2;

    const headerEnd = body.indexOf(DOUBLE_CRLF, p);
    if (headerEnd === -1) break;

    const headers = parseHeaders(body.subarray(p, headerEnd).toString('utf8'));
    const dataStart = headerEnd + DOUBLE_CRLF.length;
    const next = body.indexOf(delim, dataStart);
    let dataEnd = body.length;
    if (next !== -1) {
      dataEnd = Math.max(dataStart, next - 2); // 파트 끝의 CRLF 제외
    }

    const data = body.subarray(dataStart, dataEnd);
    const disposition = parseAttrs(headers['content-disposition'] || '');
    const name = typeof disposition.name === 'string' ? disposition.name : '';
    const filename = typeof disposition.filename === 'string' ? disposition.filename : null;

    if (filename !== null && filename.length > 0) {
      files.push({
        name,
        filename,
        type: headers['content-type'] || 'application/octet-stream',
        data,
      });
    } else if (name) {
      fields[name] = data.toString('utf8');
    }

    if (next === -1) break;
    pos = next;
  }

  return { fields, files };
}

module.exports = { parseMultipart, boundaryFromContentType };