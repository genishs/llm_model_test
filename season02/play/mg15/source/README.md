# 짭이월드 (미니홈피 오마주, v3)

## 실행
```
node server.js
```
기본 주소 `http://localhost:3000` (포트 3000, 모든 인터페이스)

## 주소
- `/` 메인 (로그인/인사말, 내 미니홈피 열기, 로그아웃, 일촌 관리 링크·받은 신청 수)
- `/signup` 회원가입, `POST /login`, `POST /logout`
- `/hompy/<아이디>?tab=home|profile|diary|photo|guestbook|board` 미니홈피 (로그인 필요)
- `GET /hompy/<아이디>/{diary|photo|board}/<번호>` 글 상세
- `POST /hompy/<아이디>/diary` (날짜·제목·본문·공개 범위 전체/일촌/비공개), `POST /hompy/<아이디>/board`, `POST /hompy/<아이디>/photo` (multipart, 필드 `photo`·`title`)
- `POST /hompy/<아이디>/{diary|photo|board}/<번호>/delete`
- `POST /hompy/<아이디>/guestbook`, `POST /hompy/<아이디>/guestbook/<번호>/delete`
- `GET /ilchon` 일촌 관리 (받은 신청 수락/거절, 보낸 신청, 일촌 목록), `POST /ilchon/<번호>/accept`, `POST /ilchon/<번호>/reject`
- `POST /hompy/<아이디>/ilchon` 일촌 신청 (필드 `message` 0~100자, `name_for_them`·`name_for_me` 각 1~10자; 별칭 `name_for_recipient`/`name_for_requester`도 받음). 남의 홈피 좌측 열 「일촌 맺기」 창에서 신청
- `/healthz` 상태 확인 (200), `/uploads/<파일명>` 사진 파일

## 시험 계정 (비밀번호 모두 `pass1234!`)
`minjun`(민준), `soyeon`(소연), `jiho`(지호). 시드 일촌: minjun↔soyeon(민준→소연 「단짝」, 소연→민준 「듬직이」), 대기 신청 jiho→minjun.

## 환경 변수
- `PORT` (기본 `3000`)
- `DATA_DIR` (기본 `./data`) — 첫 실행에 DB·시드 자동 생성. 사진 파일은 `<DATA_DIR>/uploads/`에 저장

## 기능·가정
- 일촌은 쌍방 수락만 성립. 신청 중·일촌인 상대·자기 자신에게는 신청 거부(사유 문구 표시). 수락/거절은 받은 사람 본인만, 서버 검사. 신청·수락은 트랜잭션+유일 제약으로 동시 요청에도 대기 신청·관계가 하나만 됨.
- 다이어리 공개 범위: 주인은 전부, 일촌은 전체+일촌, 그 밖 로그인 사용자는 전체만. 목록·상세·홈 최근 게시물 모두 서버 검사(목록/홈에서는 볼 수 없는 글 제거, 상세는 403·내용 미노출). 사진첩·게시판은 v2 그대로. 기존 다이어리 글은 「전체」로 표시(열 추가 시 기본값).
- 다이어리·사진첩·게시판은 홈피 주인만 쓰고, 다른 사람은 읽기만 한다(서버도 권한 검사). 사진은 PNG·JPEG만, 200KB 이하, magic bytes 검증, 서버가 파일명 새로 지음.
- 로그인: scrypt+솔트, 상수 시간 비교, 없는 아이디도 더미 해시 계산, 실패 문구·상태 동일, 세션 재발급·서버 폐기, 쿠키 HttpOnly·SameSite=Lax. 같은 아이디 5회 연속 실패 시 5분 잠금(429), 같은 IP 1분 20회 초과 시 429, 상태 변경 요청의 Origin이 다르면 403(CSRF).
- TODAY/TOTAL은 로그인한 비주인 방문자만 하루 1인 1회. 방명록 삭제는 글쓴이·홈피 주인만. 시각은 UTC 저장, 화면은 Asia/Seoul.
- 기존 v1·v2 DB가 있으면 새 테이블·열이 없으면 추가하는 방식으로 보존한다.

## v3 보완 기록
- 앞 라운드 자동 점검은 v1 12/12, v2 11/11 전부 통과(실패·미정 없음)라, v1·v2 동작은 건드리지 않고 v3 기능을 기존 코드에 추가했다. 기존 DB 마이그레이션(다이어리 `visibility` 열 기본값 「전체」, 일촌 테이블, `ilchon_seeded` 플래그로 시드 1회만)을 넣었다.
- 선택 보안 항목(로그인 잠금 429·IP 제한·CSRF Origin 검사)도 구현했다. 남겨둔 것: 별도 사용자 검색 화면(사양상 불필요), 일촌 신청 취소 기능(사양에 없음).
