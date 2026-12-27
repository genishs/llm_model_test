# 짭이월드 (minihompy)

Node.js + 내장 `node:sqlite` 로만 구성한 미니홈피 사이트입니다. 외부 패키지, CDN, 인터넷 연결 없이 순수 Node.js 표준 라이브러리만 사용합니다.

## 실행

```bash
node server.js
```

환경 변수:

- `PORT`: 서버 포트 (기본값 3000)
- `DATA_DIR`: 데이터 디렉터리 (데이터베이스 파일 저장 위치)

## 기술 스택

- Node.js v24.x 내장 `node:http`, `node:sqlite`, `node:crypto`, `node:fs`, `node:url`
- 외부 의존성 없음

## 디렉터리 구조

```
server.js            HTTP 라우팅 · 인증 · API
lib/
  account.js         계정/미니홈피 정보 로딩
  auth.js            세션 인증 (HMAC-SHA256, 쿠키)
  config.js          설정 (최대 글자 수, 이미지 크기 등)
  content.js         다이어리 / 사진첩 / 게시판 CRUD
  db.js              데이터베이스 초기화 · 스키마
  render.js          템플릿 렌더링
  upload.js          이미지 검증
  util.js            유틸리티 (이스케이프, 날짜 포맷 등)
```

## 기능

### v1
- 미니홈피 개설 및 닉네임/프로필 수정
- 닉네임 중복 검사 및 글자 수 제한
- 비밀번호 인증 (세션, 쿠키)
- 미니홈피 방문자 카운터 (세션 중복 방문 제거)
- 방명록 작성 및 본인 글 삭제
- 방문자 기록 (최대 200건)

### v2
- 홈 탭: 다이어리 · 사진첩 · 게시판 · 방명록 최신 게시물 2×2 그리드
- 다이어리: 글 작성 / 상세 보기 / 본인 글 삭제, 날짜 지정
- 사진첩: 이미지 업로드(PNG/JPEG) / 상세 보기 / 본인 글 삭제
- 게시판: 글 작성 / 상세 보기 / 본인 글 삭제
- 보안 최소 기준: 비밀번호 4자리 이상, 닉네임 2~12자, 세션 만료, 입력 이스케이프

## API

### 인증
- `GET /api/me` — 로그인 여부 및 자기소개 확인 (JSON)
- `POST /api/logout` — 로그아웃 (JSON)

### 방명록
- `POST /api/guestbook` — 글 작성 `{ hompy_id, content }` (JSON)
- `POST /api/guestbook/delete` — 본인 글 삭제 `{ hompy_id, id }` (JSON)

### v2 콘텐츠
- `POST /api/diary` — `{ hompy_id, title, body, date }` → `{ ok, id }` (JSON)
- `POST /api/diary/delete` — `{ hompy_id, id }` → `{ ok }` (JSON)
- `POST /api/photo` — `{ hompy_id, title, data }` (base64) → `{ ok, id }` (JSON)
- `POST /api/photo/delete` — `{ hompy_id, id }` → `{ ok }` (JSON)
- `POST /api/board` — `{ hompy_id, title, body }` → `{ ok, id }` (JSON)
- `POST /api/board/delete` — `{ hompy_id, id }` → `{ ok }` (JSON)
- `GET /api/photo/file?hompy_id=<id>&f=<id>` — 사진 파일 제공

모든 콘텐츠 API 는 작성자(미니홈피 소유자) 또는 방명록 작성자 본인만 접근할 수 있습니다.

## 스키마

- `users` — 미니홈피 계정 (`id`, `nickname`, `password_hash`, `profile`, `visitors`, `created_at`)
- `guestbook` — 방명록 (`hompy_id`, `id`, `content`, `author_id`, `created_at`)
- `diary` — 다이어리 (`hompy_id`, `id`, `title`, `body`, `post_date`, `created_at`)
- `photos` — 사진 (`hompy_id`, `id`, `title`, `filename`, `content_type`, `created_at`)
- `board` — 게시판 (`hompy_id`, `id`, `title`, `body`, `created_at`)
- `session` — 세션 (HMAC 서명)

## 보안

- 비밀번호 해시는 SHA-256 + HMAC
- 세션 쿠키는 HMAC-SHA256으로 서명하며 만료 시간을 검증
- 모든 사용자 입력은 HTML 이스케이프 처리
- 인증되지 않은 접근 및 본인 문서 외 접근을 거부

## 제한 사항

- 파일 업로드는 PNG/JPEG 만 허용하며 용량 제한이 있습니다 (`config.js`)
- 글자 수는 `config.js`에서 관리합니다
