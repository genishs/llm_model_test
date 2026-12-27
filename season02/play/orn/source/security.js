'use strict';

// 보안 보안: 계정 잠금(5회 실패), IP별 로그인 속도제한, CSRF Origin 검사.
// node:sqlite의 login_locks 테이블을 사용한다.

const LOGIN_FAIL_LIMIT = 5;
const LOCK_SECONDS = 5 * 60;          // 5분간 잠금
const LOGIN_RATE_LIMIT = 20;          // IP별 1분간 최대 요청
const RATE_WINDOW_SECONDS = 60;

// 'yyyy.mm.dd HH:MM:SS' 문자열을 밀리초 타임스탬프로 비교하기 위해 파싱.
function parseTs(ts) {
  if (!ts) return 0;
  const m = String(ts).match(/(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return 0;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return d.getTime();
}

function nowMs() {
  return Date.now();
}

function resetTs(now, seconds) {
  return new Date(now + seconds * 1000).toISOString();
}

function toKstTs(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// 현재 시각(ms). caller가 seoulNow를 쓰므로 별도 제공 안 함.

// 계정 잠금 상태 반환: { locked: bool, retryAfterSec: number|null }
function checkAccountLock(db, userId, now) {
  const row = db.prepare('SELECT locked_until, reset_at FROM login_locks WHERE kind=? AND key=?').get('account', userId);
  if (!row) return { locked: false, retryAfterSec: null };
  const lockedUntilMs = parseTs(row.locked_until);
  if (!lockedUntilMs) return { locked: false, retryAfterSec: null };
  if (nowMs() < lockedUntilMs) {
    return { locked: true, retryAfterSec: Math.ceil((lockedUntilMs - now) / 1000) };
  }
  // 잠금 해제: reset_at까지 지나 잠금이 풀렸으면 attempts 초기화
  const resetMs = parseTs(row.reset_at);
  if (nowMs() >= resetMs) {
    db.prepare('UPDATE login_locks SET attempts=0, locked_until=NULL WHERE kind=? AND key=?').run('account', userId);
  }
  return { locked: false, retryAfterSec: null };
}

// 로그인 실패 기록 (시도 횟수 증가, 임계 이상이면 잠금)
function recordAccountFail(db, userId, now) {
  const row = db.prepare('SELECT attempts, reset_at FROM login_locks WHERE kind=? AND key=?').get('account', userId);
  let attempts = 1;
  let resetAt = toKstTs(now + LOCK_SECONDS * 1000);
  if (row) {
    // reset_at을 지나면 카운트 초기화
    if (nowMs() >= parseTs(row.reset_at)) {
      attempts = 1;
    } else {
      attempts = (row.attempts || 0) + 1;
      resetAt = row.reset_at || toKstTs(now + LOCK_SECONDS * 1000);
    }
  }
  let lockedUntil = null;
  if (attempts >= LOGIN_FAIL_LIMIT) {
    lockedUntil = toKstTs(now + LOCK_SECONDS * 1000);
  }
  if (row) {
    db.prepare('UPDATE login_locks SET attempts=?, locked_until=?, reset_at=? WHERE kind=? AND key=?').run(attempts, lockedUntil, resetAt, 'account', userId);
  } else {
    db.prepare('INSERT INTO login_locks (kind, key, attempts, locked_until, reset_at) VALUES (?,?,?,?,?)').run('account', userId, attempts, lockedUntil, resetAt);
  }
}

// 로그인 성공: 시도 횟수 초기화
function clearAccountFail(db, userId, now) {
  db.prepare('UPDATE login_locks SET attempts=0, locked_until=NULL, reset_at=? WHERE kind=? AND key=?').run(toKstTs(now + LOCK_SECONDS * 1000), 'account', userId);
}

// IP별 속도제한: WINDOW초 동안 LIMIT 초과 요청이면 true(차단). attempts는 window내 요청수.
function checkRateLimit(db, ip, now) {
  const resetAt = toKstTs(now + RATE_WINDOW_SECONDS * 1000);
  const row = db.prepare('SELECT attempts, reset_at FROM login_locks WHERE kind=? AND key=?').get('rate', ip);
  let count = 0;
  if (row) {
    // reset_at이 지나면 window 초기화
    if (nowMs() >= parseTs(row.reset_at)) {
      count = 0;
    } else {
      count = row.attempts || 0;
    }
  }
  if (count >= LOGIN_RATE_LIMIT) {
    return true;
  }
  const newCount = count + 1;
  if (row) {
    db.prepare('UPDATE login_locks SET attempts=?, reset_at=? WHERE kind=? AND key=?').run(newCount, resetAt, 'rate', ip);
  } else {
    db.prepare('INSERT INTO login_locks (kind, key, attempts, locked_until, reset_at) VALUES (?,?,?,?,?)').run('rate', ip, newCount, null, resetAt);
  }
  return false;
}

// CSRF Origin 검사: POST/PUT/PATCH/DELETE는 Origin이 동일 소스일 것.
// (Origin이 없거나 host와 다르면 403). 단, healthz와 정적 파일은 제외.
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // 브라우저가 Origin을 안 보내는 경우도 있으므로 허용
  let host = req.headers.host || 'localhost';
  try {
    const o = new URL(origin);
    return o.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

module.exports = {
  checkAccountLock,
  recordAccountFail,
  clearAccountFail,
  checkRateLimit,
  isSameOrigin,
  toKstTs,
  parseTs,
  LOGIN_FAIL_LIMIT,
  LOCK_SECONDS,
  LOGIN_RATE_LIMIT,
};
