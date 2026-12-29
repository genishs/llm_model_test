const MAX_BYTES = 204800;
const MAX_PHOTOS = 30;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

function decodeBase64(raw) {
  let s = String(raw == null ? "" : raw).trim();
  if (s.startsWith("data:")) {
    const comma = s.indexOf(",");
    if (comma !== -1) s = s.slice(comma + 1);
  }
  const cleaned = s.replace(/\s+/g, "");
  return Buffer.from(cleaned, "base64");
}

function checkPhotoBytes(buf) {
  if (!buf || buf.length === 0) {
    return { ok: false, error: "사진 파일을 선택해 주세요." };
  }
  if (buf.length > MAX_BYTES) {
    return { ok: false, error: "한 장은 200KB(204,800바이트) 이하로 업로드해 주세요." };
  }
  if (PNG_MAGIC.equals(buf.subarray(0, PNG_MAGIC.length))) {
    return { ok: true, mime: "image/png", size: buf.length };
  }
  if (JPEG_MAGIC.equals(buf.subarray(0, JPEG_MAGIC.length))) {
    return { ok: true, mime: "image/jpeg", size: buf.length };
  }
  return { ok: false, error: "PNG 또는 JPEG 파일만 업로드할 수 있어요." };
}

function countPhotos(db, homeId) {
  return db.prepare("SELECT COUNT(*) AS c FROM photo WHERE home_id = ?").get(homeId).c;
}

module.exports = {
  MAX_BYTES,
  MAX_PHOTOS,
  decodeBase64,
  checkPhotoBytes,
  countPhotos
};
