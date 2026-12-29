'use strict';

const { Buffer } = require('node:buffer');
const config = require('./config');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!match) return null;
  const boundary = `--${match[1] || match[2]}`.trim();
  const parts = [];
  let start = buffer.indexOf(Buffer.from(boundary));
  if (start < 0) return null;
  while (start >= 0) {
    const bodyStart = start + boundary.length;
    const head = buffer.slice(bodyStart, bodyStart + 2).toString('latin1');
    if (head === '--') break;
    const headerEnd = buffer.indexOf(Buffer.from('\r\n\r\n'), bodyStart);
    if (headerEnd < 0) break;
    const nextBoundary = buffer.indexOf(Buffer.from(`\r\n${boundary}`), headerEnd + 4);
    const endAt = nextBoundary < 0 ? buffer.length : nextBoundary;
    const headers = {};
    for (const line of buffer.slice(bodyStart, headerEnd).toString('utf8').split('\r\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) headers[line.slice(0, idx).toLowerCase().trim()] = line.slice(idx + 1).trim();
    }
    let content = buffer.slice(headerEnd + 4, endAt);
    if (content.length >= 2 && content.slice(-2).toString('latin1') === '\r\n') content = content.slice(0, -2);
    const disposition = headers['content-disposition'] || '';
    const nameMatch = /name="([^"]*)"/i.exec(disposition);
    parts.push({ name: nameMatch ? nameMatch[1] : '', filename: (/filename="([^"]*)"/i.exec(disposition) || [])[1], headers, content });
    start = nextBoundary;
  }
  return parts;
}

function detectImage(buffer) {
  if (buffer.length >= PNG_SIGNATURE.length && buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer.subarray(0, 3).equals(JPEG_SIGNATURE)) return 'image/jpeg';
  return null;
}

function readUpload(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('upload too large'), { code: 'too_large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readUploadFields(req) {
  const contentType = req.headers['content-type'] || '';
  const limit = config.photoMaxBytes + 64 * 1024;
  if (contentType.includes('multipart/form-data')) {
    const raw = await readUpload(req, limit);
    const parts = parseMultipart(raw, contentType);
    if (!parts) return { error: '업로드 형식이 올바르지 않습니다' };
    const fields = {};
    let file = null;
    for (const part of parts) {
      if (!part.name) continue;
      if (part.filename !== undefined || (part.headers['content-type'] || '').startsWith('image/')) {
        if (!file) file = part;
      } else if (fields[part.name] === undefined) {
        fields[part.name] = part.content.toString('utf8');
      }
    }
    return { fields, file };
  }
  const raw = await readUpload(req, config.photoMaxBytes * 2 + 16384);
  let parsed;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    return { error: '업로드 형식이 올바르지 않습니다' };
  }
  if (!parsed || typeof parsed !== 'object') return { error: '업로드 형식이 올바르지 않습니다' };
  const data = typeof parsed.data === 'string' ? parsed.data : '';
  const base64 = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) return { error: '업로드 형식이 올바르지 않습니다' };
  let buffer;
  try {
    buffer = Buffer.from(base64.replace(/\s/g, ''), 'base64');
  } catch {
    return { error: '업로드 형식이 올바르지 않습니다' };
  }
  return { fields: parsed, file: { content: buffer } };
}

module.exports = { readUploadFields, detectImage, config };
