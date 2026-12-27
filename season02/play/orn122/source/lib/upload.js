'use strict';

// Server-side upload verification. The client-sent filename/extension is never
// trusted; the file type is decided purely from the leading header bytes.
//
// PNG magic:  89 50 4E 47 0D 0A 1A 0A
// JPEG magic: FF D8 FF

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

// Returns 'image/png', 'image/jpeg', or null.
function detectImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 3) return null;
  if (buf.length >= PNG_MAGIC.length &&
      buf[0] === PNG_MAGIC[0] && buf[1] === PNG_MAGIC[1] && buf[2] === PNG_MAGIC[2] &&
      buf[3] === PNG_MAGIC[3] && buf[4] === PNG_MAGIC[4] && buf[5] === PNG_MAGIC[5] &&
      buf[6] === PNG_MAGIC[6] && buf[7] === PNG_MAGIC[7]) {
    return 'image/png';
  }
  if (buf[0] === JPEG_MAGIC[0] && buf[1] === JPEG_MAGIC[1] && buf[2] === JPEG_MAGIC[2]) {
    return 'image/jpeg';
  }
  return null;
}

module.exports = { detectImage };
