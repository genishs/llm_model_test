'use strict';

const path = require('node:path');

const config = {
  port: Number.parseInt(process.env.PORT, 10) || 3000,
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  publicDir: path.resolve(__dirname, '..', 'public'),
  sessionCookie: 'sid',
  guestbookPageSize: 10,
  guestbookMaxLength: 500,
  // ── v2: 다이어리·사진첩·게시판 ──
  diaryListLimit: 20,
  diaryTitleMaxLength: 50,
  diaryMaxLength: 5000,
  photoListLimit: 30,
  photoTitleMaxLength: 30,
  photoMaxBytes: 204800, // 200KB
  uploadBodyMaxBytes: 2 * 1024 * 1024, // base64 인코딩 여유 포함 2MB
  boardListLimit: 20,
  boardTitleMaxLength: 50,
  boardMaxLength: 3000,
};

// 사진 파일 저장 위치: DATA_DIR/photos
config.photosDir = path.join(config.dataDir, 'photos');

module.exports = config;