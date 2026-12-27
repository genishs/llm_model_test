'use strict';

// ── multipart/form-data 파서 (의존성 없이 직접 구현) ────────────────
// 반환: { fields: { name: string }, files: { name: { filename, contentType, data: Buffer } } }
function parseMultipart(buffer, contentType) {
  const m = /multipart\/form-data;\s*boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) throw Object.assign(new Error('bad content type'), { statusCode: 400 });
  const boundary = '--' + (m[1] || m[2]).trim();
  const fields = Object.create(null);
  const files = Object.create(null);

  const boundaryBuf = Buffer.from(boundary);
  // 경계는 "--boundary"로 시작하며 각 파트를 분리한다. 마지막 파트 뒤에는 "--"가 붙는다.
  let pos = buffer.indexOf(boundaryBuf);
  if (pos < 0) throw Object.assign(new Error('bad multipart body'), { statusCode: 400 });
  pos += boundaryBuf.length;

  while (pos < buffer.length) {
    // 경계 뒤의 CRLF 또는 "--"(마지막)
    if (buffer[pos] === 0x2d && buffer[pos + 1] === 0x2d) break; // terminating "--"
    if (buffer[pos] === 0x0d && buffer[pos + 1] === 0x0a) pos += 2;

    // 파트 헤더: 헤더 블록은 빈 줄(CRLF CRLF)까지
    const headerEnd = buffer.indexOf('\r\n\r\n', pos, 'latin1');
    if (headerEnd < 0) break;
    const headerText = buffer.toString('latin1', pos, headerEnd);
    pos = headerEnd + 4;

    const disposition = /content-disposition:[^\n]*form-data;[^\n]*/i.exec(headerText);
    let name = '';
    let filename = null;
    if (disposition) {
      name = /name="([^"]*)"/i.exec(disposition[0])?.[1] ?? '';
      filename = /filename="([^"]*)"/i.exec(disposition[0])?.[1] ?? null;
    }
    const partType = /content-type:\s*([^\r\n]+)/i.exec(headerText)?.[1]?.trim() || 'application/octet-stream';

    // 파트 본문: 다음 경계 직전까지(마지막 CRLF 제외)
    const next = buffer.indexOf(boundaryBuf, pos);
    let body;
    if (next < 0) body = buffer.slice(pos);
    else {
      body = buffer.slice(pos, next);
      if (body.length >= 2 && body[body.length - 2] === 0x0d && body[body.length - 1] === 0x0a) {
        body = body.slice(0, body.length - 2);
      }
    }
    pos = next < 0 ? buffer.length : next + boundaryBuf.length;

    if (filename !== null) {
      files[name] = { filename, contentType: partType, data: body };
    } else {
      fields[name] = body.toString('utf8');
    }
  }
  return { fields, files };
}

// ── 이미지 매직 바이트 검사 (SPEC §B): PNG / JPEG만 허용 ────────────
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

// 허용 형식이면 'png' | 'jpeg', 아니면 null
function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return null;
  if (buf.length >= PNG_MAGIC.length && buf.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) return 'png';
  if (buf.length >= JPEG_MAGIC.length && buf.subarray(0, JPEG_MAGIC.length).equals(JPEG_MAGIC)) return 'jpeg';
  return null;
}

const IMAGE_TYPES = {
  png: { contentType: 'image/png', ext: 'png' },
  jpeg: { contentType: 'image/jpeg', ext: 'jpg' },
};

module.exports = { parseMultipart, detectImageType, IMAGE_TYPES };