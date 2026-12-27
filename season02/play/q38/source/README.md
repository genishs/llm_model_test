# 짭이월드 (MiniWorld) v3

2000년대 감성의 미니홈피 클론. Node.js 24 내장 `node:sqlite`만 사용하며 외부 패키지/CDN 없음.
v3 = v1(회원/방명록/방문자) + v2(다이어리/사진/게시판) + **일촌**과 **다이어리 공개 범위**를 추가.

## 실행
```bash
PORT=3901 DATA_DIR=./data node server.js
```
- `PORT` (기본 3000)
- `DATA_DIR` (기본 `./data`) — DB와 사진 업로드 폴더(`DATA_DIR/photos`)가 여기에 생성됨
- `GET /healthz` → `{"ok":true,"service":"miniworld"}` (200)

## 시험 계정 (시드, 비밀번호 전부 동일)
| 아이디 | 닉네임 | 비밀번호 |
|---|---|---|
| `minjun` | 민준 | `pass1234!` |
| `soyeon` | 소연 | `pass1234!` |
| `jiho` | 지호 | `pass1234!` |

시드된 일촌: `minjun`↔`soyeon`(민준→소연 「단짝」, 소연→민준 「듬직이」, 이미 수락).
대기 신청: `jiho`→`minjun`(메시지 「일촌 해요!」, 지호→민준 「형님」, 민준→지호 「막내」).

## 기능
- **회원**: 가입/로그인/로그아웃. 아이디(소문자·숫자·밑줄 4~16자), 비밀번호(8자+, 영문+숫자), 닉네임(2~10자).
- **미니홈피**: 홈/다이어리/사진/게시판/방명록 탭. 방문자(TOTAL/TODAY) 기록.
- **방명록**: 작성, 본인 글 삭제.
- **다이어리**: 제목 1-50자, 본문 1-5000자, 목록 20개 제한. **공개 범위** 선택(`전체` 기본 / `일촌` / `비공개`).
- **사진**: 제목 1-30자, PNG/JPEG 200KB 이하, 확장자+마직바이트 검증, 목록 30개 제한.
- **게시판**: 제목 1-50자, 본문 1-3000자, 목록 20개 제한.
- **일촌** (v3):
  - 남의 홈피 좌측 「일촌 맺기」 → 작은 창에서 메시지(0~100자)·`내가 상대를 부를 이름`(1~10)·`상대가 나를 부를 이름`(1~10)·신청.
  - 자기 자신 / 이미 일촌 / 이미 신청이 오간 상태(어느 방향이든)에는 신청 불가, 이유 문구 표시.
  - 신청 후 버튼: 「신청 중」, 일촌이면 「일촌 · <내가 상대를 부르는 이름>」.
  - **`/ilchon` 일촌 관리**: 「받은 신청」(신청자 닉네임·아이디, 메시지, 두 일촌명, 수락/거절) + 「보낸 신청」 + 「일촌 목록」(닉네임(일촌명), 맺은 날).
  - **받는 사람 본인만** 수락/거절 가능(서버 검사, 403). 수락은 즉시 쌍방 일촌, 거절은 신청 삭제(다시 신청 가능).
  - 메인 페이지에 일촌 관리 링크 + **받은 신청 수 배지**.
  - 동시 요청 안전: 같은 상대 대기 신청/일촌 관계는 DB 유일 제약으로 1개만.

### 공개 범위 규칙 (서버가 목록·상세·홈 탭 최근 게시물 모두에서 검사)
| 보는 사람 | `전체` | `일촌` | `비공개` |
|---|---|---|---|
| 주인 | O | O | O |
| 홈피 주인 일촌 | O | O | X |
| 그 밖의 로그인 | O | X | X |
- 볼 수 없는 글은 목록에서 제목·쪽 수 포함 아예 제외.
- 상세: 볼 수 없는 글은 **403**, 글 존재 자체를 숨길 때는 **404**. 거부 응답엔 본문·제목 없음.
- v2 이전 다이어리(기존 DB)는 전부 `전체`로 자동 표시(기존 DB 그대로 동작).
- 사진첩·게시판은 v2 그대로(공개 범위 없음, 로그인 시 누구나).

## 주소
- `GET /` 메인(로그인 카드, 일촌 관리 링크 + 받은 신청 배지)
- `GET/POST /signup` `GET/POST /login` `GET /logout`
- `GET /ilchon` 일촌 관리  ·  `POST /ilchon/respond` (`id`,`action=accept|reject`)
- `GET /hompy/{user}` (쿼리 `?tab=home|diary|photo|board|guestbook`)
- `POST /hompy/{user}/diary` (owner만, 필드 `title`,`content`,`visibility=all|friends|none`)
- `GET /hompy/{user}/diary/{id}` (공개 범위 서버 검사)
- `POST /hompy/{user}/diary/delete` (owner만, `id`)
- `POST /hompy/{user}/ilchon/request` (`message`,`my_name`,`their_name`)
- `POST /hompy/{user}/photo` (multipart `title`,`file`) · `GET /hompy/{user}/photo/{id}` · `POST /hompy/{user}/photo/delete`
- `POST /hompy/{user}/board` · `GET /hompy/{user}/board/{id}` · `POST /hompy/{user}/board/delete`
- `POST /hompy/{user}/guestbook` · `POST /hompy/{user}/guestbook/delete`
- `GET /photos/{file}` 업로드 사진 서빙  ·  `GET /healthz`

## 보안
- HTML 이스케이핑(일촌명·메시지·모든 사용자 입력도 XSS 방지), SQL 파라미터 바인딩.
- 서버 권한 검사: 글/사진/게시판/방명록 삭제는 owner만, 일촌 수락/거절은 받은 사람만(403), 로그인 없이는 홈피·상세 접근 불가(302→메인).
- IDOR 방지: 아이디·글 번호를 바꿔 호출해도 권한/공개 범위 검사로 막힘.
- 업로드 검증: 확장자(PNG/JPEG)+크기(200KB)+마직바이트.
- 동시 요청: 일촌 대기·관계 유일 제약, 수락은 `status='pending'` 조건 갱신.

## 가정
- 브라우저 폼 제출(세션 쿠키) 기반. JSON API 없음.
- 「일촌」은 쌍방 수락된 관계만. 대기 중인 신청은 일촌 아님.
- 공개 범위는 다이어리에만 적용. 사진/게시판/방명록은 로그인한 누구나.

## v3 보완 기록
- `ilchon` 테이블 + `diaries.visibility` 열 추가. 기존 DB는 시동 시 자동 마이그레이션(열 없으면 추가, 기존 글 `all`, 일촌·대기 시드). 기존 다이어리 전부 「전체」로 표시되어 v1/v2 그대로 동작.
- `routes/ilchon.js` 신규: 일촌 신청/수락/거절/목록. `canViewFriends`·`checkDiaryAccess`·`statusFor`·`pendingInCount` 공개.
- `routes/diary.js`: 쓰기 폼에 공개 범위 선택, 목록·상세에 공개 범위 검사(403/404, 내용 누출 없음), 목록에 공개 범위 배지.
- `routes/hompy.js`: 홈 탭 최근 다이어리도 공개 범위 검사, 홈피 레이아웃에 일촌 상태 전달.
- `lib/render.js`: 홈피 좌측 일촌 버튼(매트/신청 중/일촌/상대 대기), 메인 헤더 일촌 관리 링크+받은 신청 배지, `/ilchon` 페이지 렌더.
- `public/ilchon.js`: 일촌 신청 모달 토글. `public/style.css`: 일촌·공개 범위 스타일 추가.
- 확인: 새 빈 `DATA_DIR` 시동 → `/healthz` 200, 로그인 → 다이어리(3 공개 범위)·일촌(신청/수락/거절/중복/자기 자신/남의 수락 403) 전 항목 정상. 기존 `DATA_DIR` 복사본 시동 → 마이그레이션 후 기존 글 「전체」로 표시, 예외 없음. XSS(일촌명/메시지에 `<script>`) 이스케이프 확인.
