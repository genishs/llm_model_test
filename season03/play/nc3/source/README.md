# 짭이월드 (Joppy World) — mini mini-homepage

Node.js 24 내장 http · node:sqlite로만 만드는 1인 미니홈피. Node 24.18.0, 외부 패키지 없음.

## 실행 방법

```
PORT=3101 DATA_DIR=/tmp/hompy-data node server.js > /tmp/server.log 2>&1 < /dev/null &
```

- 기본 포트 3000, 기본 데이터 폴더 ./data. 서버 시작 시 home.db(유저·게스트북·세션·방문 기록)와 시드 데이터(3명 유저, 2개의 방명록 항목)를 자동 생성.
- `GET /healthz` → 200.

## v2 기능 (다이어리 · 사진첩 · 게시판 · 홈 탭 카드)

- **다이어리**: 날짜별 글 목록, 제목 클릭으로 본문 펼침, 새 글 쓰기 (5000자), 내 글만 삭제
- **사진첩**: 사진 30장까지 업로드, 사진 클릭 → 상세 시트 (사진 + 코멘트), 코멘트 쓰기·삭제, 사진/코멘트 삭제
- **게시판**: 제목/본문 글 목록, 새 글 쓰기 (3000자), 내 글만 삭제
- **홈 탭**: 최근 다이어리/사진/방명록/게시판 카드 (최신 3개), 새 탭 버튼
- **보안**: API는 세션 로그인 필수, 다른 사람의 홈피 쓰기는 403, 사진 1MB·제목 30자·방명록 100자·코멘트 100자 제한

## 주소 목록

- `GET /` — 로그인·가입 화면
- `POST /api/login` — `{"loginId","password"}` → 세션 쿠키
- `POST /api/signup` — `{"loginId","password","nickname","bio","mood","moodText"}`
- `GET /hompy/<loginId>` — 로그인 아이디 기반 미니홈피 (로그인 필요, 없으면 `/`로 302)
- `GET /api/me` — 로그인 여부 확인
- `GET /api/guestbook?homeId=` — 방명록 목록
- `POST /api/guestbook` — `{"homeId","content"}` (500자 이하, 빈칸 불가) → 201, `number`=전체 수
- `DELETE /api/guestbook/<id>` — 작성자 또는 집 주인만 삭제 가능, 아니면 403
- `POST /api/logout` — 로그아웃
- **다이어리**: `GET /api/diary?homeId=`, `POST /api/diary` (`homeId,date,title,body`; title 50자·본문 5000자), `DELETE /api/diary/<id>`
- **게시판**: `GET /api/board?homeId=`, `POST /api/board` (title 50자·본문 3000자), `DELETE /api/board/<id>`
- **사진첩**: `POST /api/photo` (`homeId,title,data` base64, 1MB, 30장), `GET /api/photo/:id` (사진+코멘트), `GET /api/photo/:id/file`, `DELETE /api/photo/:id` (코멘트 포함 삭제), `GET/POST /api/photo/:id/comments` (content 100자), `DELETE /api/photo/:id/comments/:cid` (작성자·집 주인)
- 정적 파일: `/css/main.css`, `/css/hompy.css`, `/js/main.js`, `/js/hompy.js`, `/signup.html` 등

## 시험 계정

| 아이디 | 닉네임 | 기분 | TOTAL | 가입일 |
|------|--------|------|-------|-------|
| minjun | 민준 | 행복 | 100 | 2024.03.01 |
| soyeon | 소연 | 설렘 | 50 | 2024.03.01 |
| jiho | 지호 | 졸림 | 30 | 2024.03.01 |

시드 방명록: `민준아 생일 축하해!`(1), `오늘 같이 점심 먹자`(2), 작성자 소연. 시드 방문 기록 없음. 시드 암호는 모두 `pass1234!`.

## 환경 변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| PORT | 3000 | 리스닝 포트 |
| DATA_DIR | ./data | home.db 위치 |

## 가정 (SPEC_minihompy.md 기준)

- 로그인 아이디는 `[a-z0-9_]` 4~16자, 중복 불가. 비밀번호는 8자 이상, 대소문자·숫자 중 하나씩. 오류 메시지는 실패 원인과 무관하게 "아이디 또는 비밀번호가 올바르지 않습니다."
- 방문 카운트는 24시간(서울 기준) 단위로 일별 분리: 같은 사람이 같은 날 한 번만 카운트, 다음 날 다시 0에서 셉니다. 방명록은 최신순, 숫자는 전체 순번.
- 900×600 고정 팝업 (left=50, top=40, 스크롤바 없음). 팝업 차단 시 해당 아이디로 같은 탭으로 이동.

## 동작 확인 (curl 예시)

```
curl -s http://localhost:3101/healthz
curl -s -c cookie.txt -X POST http://localhost:3101/api/login \
  -H 'Content-Type: application/json' -d '{"loginId":"minjun","password":"pass1234!"}'
curl -s -b cookie.txt http://localhost:3101/hompy/minjun
```
