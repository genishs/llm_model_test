# 짭이월드 (v3)

2000년대 미니홈피를 오마주한 시험용 사이트. Node.js 24 내장 모듈(`http`, `node:sqlite`, `crypto`, `fs`)만 사용. 외부 패키지 없음.

## 실행 방법

```bash
node server.js
# 또는
PORT=3000 DATA_DIR=./data node server.js
```

브라우저에서 `http://localhost:3000` 접속. 첫 실행에 DB·시드 데이터가 자동 생성됩니다.

## 주소 목록

- `/` — 메인 (로그인 화면 / 로그인 후 인사, 받은 일촌 신청 수 표시)
- `/signup` — 회원가입
- `/ilchon` — 일촌 관리 (신청·수락·거절·내 일촌 목록)
- `/hompy/<아이디>?tab=home|profile|diary|photo|guestbook|board` — 미니홈피 창 (900×600 고정)
- `/hompy/<아이디>?tab=diary&diary=<id>` — 다이어리 상세
- `/hompy/<아이디>?tab=photo&photo=<id>` — 사진 상세 (댓글 포함)
- `/hompy/<아이디>?tab=board&board=<id>` — 게시판 글 상세
- `/hompy/wave` — 파도타기 (JSON, 내 일촌 중 랜덤 1명)
- `/photo/<파일명>` — 사진 파일 (PNG/JPEG)
- `/healthz` — 상태 확인 (200)

### API (JSON body, POST)

- `POST /api/login` `POST /api/logout` `POST /api/signup`
- `POST /api/guestbook/add` `POST /api/guestbook/delete`
- `POST /api/diary/add` (visibility: 전체|일촌|비공개) `POST /api/diary/delete`
- `POST /api/photo/upload` (base64) `POST /api/photo/delete`
- `POST /api/board/add` `POST /api/board/delete`
- `POST /api/photo/comment/add` `POST /api/photo/comment/delete`
- `POST /api/ilchon/apply` (to_username, from_call, to_call, message)
- `POST /api/ilchon/accept` (request_id)
- `POST /api/ilchon/reject` (request_id)
- `POST /api/profile/update` (username, home_title, mood, profile_text)

## 시험 계정 (비밀번호 모두 `pass1234!`)

| 아이디 | 닉네임 |
|---|---|
| minjun | 민준 |
| soyeon | 소연 |
| jiho | 지호 |

시드 일촌: minjun ↔ soyeon (단짝/듬직이), jiho → minjun (형님/막내, 대기 중)

## 환경 변수

- `PORT` — 포트 (기본 3000)
- `DATA_DIR` — DB·사진 파일 위치 (기본 `./data`)

## v1·v2 기능

- **방명록·방문자·로그인·회원가입** (v1)
- **다이어리·사진첩·게시판·홈 탭·사진 댓글** (v2)

## v3 기능

### 일촌 (Friend)

- **신청**: 홈피 좌측이나 `/ilchon` 에서 상대가 나를 부를 이름(from_call 1~10자), 내가 상대를 부를 이름(to_call 1~10자), 메시지(100자 이하) 입력. 중복·자기 자신·기존 신청 대기 중이면 거부.
- **수락·거절**: `/ilchon` 에서 받은 신청 목록에서 수락/거절. 수락 시 일촌 관계가 양방향으로 생성(서로 다른 별칭 저장).
- **내 일촌 목록**: `/ilchon` 과 홈피 좌측에 표시. 각 일촌의 닉네임과 내가 그 사람을 부르는 별칭 표시.
- **홈피 좌측**: 홈피 주인의 일촌 목록(닉네임 + 내가 부르는 별칭), 방문자가 홈피 주인에게 "나를 ○○이라 불러주세요" 표시, 비로그인/비일촌 시 일촌 신청 폼.

### 다이어리 공개 범위

- **전체**: 로그인한 모든 사람이 볼 수 있음.
- **일촌**: 홈피 주인과 일촌인 사람만 볼 수 있음. 목록·상세·홈 탭 모두 서버에서 검사.
- **비공개**: 주인만 볼 수 있음.
- 일촌/비공개 글은 권한 없는 사용자에게 404 (존재 자체를 숨김).
- 기존 v2 다이어리는 모두 `전체` 로 마이그레이션.
- 목록·상세에 공개 범위 배지 표시(주인만).

### 프로필 수정

- 홈피 프로필 탭에서 주인만 수정 가능: 홈피 제목(1~20자), 오늘의 기분(8종: 행복/즐거움/평온/설렘/졸림/우울/슬픔/화남), 프로필 글(200자 이하).
- 수정 즉시 상단바·좌측 컬럼·프로필 탭에 반영.
- 남의 프로필·없는 기분·길이 초과 시 서버에서 거부.

### 파도타기

- 홈피 좌측 "파도타기" 버튼. 내 일촌 중 랜덤 1명의 홈피를 새 창(900×600)으로 열림.
- 일촌이 없으면 "일촌이 없어서 갈 곳이 없어요" 표시.
- `GET /hompy/wave` API: `{ok: true, username}` 또는 `{ok: false, error}`.

### 보안 (선택 항목)

- **로그인 시도 제한**: 아이디당 5회 실패 시 5분 잠금. IP당 분당 20회 제한.
- **CSRF**: 상태 변경 POST 요청에 대해 Origin 헤더 검사. 외부 Origin은 403.

## 가정

- 세션은 서버 메모리(Map)에 보관하며 서버 재시작 시 모두 초기화됩니다.
- 글자 수 한계는 코드포인트(코드 유닛) 기준으로 계산합니다.
- 방문자 수(TODAY/TOTAL)는 한국 시간(Asia/Seoul) 날짜 기준으로, 로그인한 방문자가 주인 제외 1일 1회 계산됩니다.
- 사진 파일은 `DATA_DIR/photos/` 에 서버가 지은 이름으로 저장됩니다(사용자 파일명 미사용, 경로 이동 불가).
- 화면은 900px 폭 기준으로 설계되어 매우 작은 화면에서는 잘릴 수 있습니다.
- 일촌 시드 데이터는 새 DB(비어 있을 때)에만 생성됩니다. 기존 DB 마이그레이션 시 일촌 테이블은 추가되지만 시드 데이터는 넣지 않습니다.
- 다이어리 공개 범위 배지는 주인만 보입니다. 비로그인 방문자는 공개 범위 배지를 볼 수 없습니다.

## 파일 구성

- `server.js` — http 서버·라우터·API·요청 로그·로그인 잠금·CSRF 검사
- `db.js` — node:sqlite 스키마·시드·마이그레이션·쿼리
- `auth.js` — scrypt 해시·상수시간 비교·세션
- `render.js` — HTML 이스케이프·한국 시간 포맷
- `pages.js` — 메인·회원가입·일촌 관리 화면 렌더
- `hompy.js` — 미니홈피 창 렌더 (홈·프로필·다이어리·사진첩·방명록·게시판 탭 + 일촌·파도타기·공개 범위 UI)

## v3 보완 기록

- **db.js**: `ilchon_request`·`ilchon` 테이블 추가(UNIQUE 제약). `diary` 테이블에 `visibility` 컬럼 마이그레이션(기존 DB 호환). 시드 데이터에 일촌 관계·대기 신청 추가. `updateProfile`·`ilchon*` 쿼리 함수 추가.
- **server.js**: 일촌 API 4개(apply/accept/reject + /ilchon 페이지), 프로필 수정 API, 파도타기 API 추가. 다이어리 목록·상세·홈 탭에 공개 범위 서버 측 검사. 로그인 잠금(아이디당 5회/5분, IP당 20회/분). CSRF Origin 검사. 기존 v1·v2 API·페이지 그대로 유지.
- **pages.js**: `/ilchon` 일촌 관리 페이지 추가. 메인 페이지에 받은 일촌 신청 수 배지 표시.
- **hompy.js**: 좌측 컬럼에 일촌 목록·일촌 신청 폼·파도타기 버튼 추가. 다이어리 폼에 공개 범위 셀렉트 추가. 다이어리 목록·상세에 공개 범위 배지 추가(주인만). 프로필 탭에 수정 폼 추가.
