'use strict';

const path = require('node:path');

const config = {
  port: Number(process.env.PORT) || 3000,
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  host: process.env.HOST || '0.0.0.0',
  cookieName: 'jjip_session',
  sessionTtlMs: 1000 * 60 * 60 * 24 * 14,
  scryptKeylen: 64,
  guestbookMaxLength: 500,
  guestbookPageSize: 10,
  diaryTitleMaxLength: 50,
  diaryBodyMaxLength: 5000,
  diaryListSize: 20,
  boardTitleMaxLength: 50,
  boardBodyMaxLength: 3000,
  boardListSize: 20,
  photoTitleMaxLength: 30,
  photoListSize: 30,
  photoMaxBytes: 204800,
  photoCommentMaxLength: 100,
  homeRecentSize: 3,
  hompyTitleMaxLength: 20,
  profileTextMaxLength: 200,
  ilchonNameMaxLength: 10,
  ilchonMessageMaxLength: 100,
  moods: ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'],
  loginMaxFailures: 5,
  loginLockMs: 1000 * 60 * 5,
  loginIpWindowMs: 1000 * 60,
  loginIpMaxAttempts: 20,
};

config.dbFile = path.join(config.dataDir, 'jjip.db');
config.photosDir = path.join(config.dataDir, 'photos');

module.exports = config;
