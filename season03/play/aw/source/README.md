# 짭이월드 미니홈피 (v3)

## 실행 방법
```
PORT=<포트> DATA_DIR=<폴더> node server.js > /tmp/server.log 2>&1 < /dev/null & echo PID=$!
```

## 주소 목록
- `/` - 메인 페이지 (로그인 전: 로그인 폼, 로그인 후: 대시보드)
- `/signup` - 회원가입
- `/login` - 로그인
- `/logout` - 로그아웃
- `/hompy/<아이디>?tab=home|profile|diary|photo|guestbook|board|ilchon` - 미니홈피 창
- `/hompy/<아이디>?tab=diary&id=<id>` - 다이어리 상세
- `/hompy/<아이디>?tab=photo&id=<id>` - 사진첩 상세
- `/hompy/<아이디>?tab=board&id=<id>` - 게시판 상세
- `/diary/write/<아이디>` - 다이어리 쓰기 (POST)
- `/diary/<id>/delete` - 다이어리 삭제 (POST)
- `/photo/upload/<아이디>` - 사진 업로드 (POST, multipart)
- `/photo/<id>/image` - 사진 이미지 조회 (GET)
- `/photo/<id>/delete` - 사진 삭제 (POST)
- `/photo-comment/write/<photoId>` - 사진 댓글 쓰기 (POST)
- `/photo-comment/<id>/delete` - 사진 댓글 삭제 (POST)
- `/board/write/<아이디>` - 게시판 쓰기 (POST)
- `/board/<id>/delete` - 게시판 삭제 (POST)
- `/ilchon/apply/<대상아이디>` - 일촌 신청 (POST)
- `/ilchon/list/<아이디>` - 일촌 목록 조회 (GET)
- `/ilchon/<id>/accept` - 일촌 신청 수락 (POST)
- `/ilchon/<id>/reject` - 일촌 신청 거절 (POST)
- `/profile/edit/<아이디>` - 프로필 수정 (POST)
- `/wave/random/<아이디>` - 파도타기 랜덤 이동 (GET)

## 시험 계정
- 아이디: `minjun`, `soyeon`, `jiho`
- 비밀번호: 모두 `pass1234!`
- 일촌 시드 데이터:
  - `minjun` ↔ `soyeon` (민준이 소연을 「단짝」, 소연이 민준을 「듬직이」)
  - 대기 신청: `jiho` → `minjun` (메시지 「일촌 해요!」, 지호→민준 「형님」, 민준→지호 「막내」)

## 환경 변수
- `PORT`: 서버 포트 (기본: 3000)
- `DATA_DIR`: DB 폴더 경로 (기본: `./data`)

## 가정
- 모든 화면 문구는 한국어입니다.
- 이모지는 사용하지 않고 아이콘은 SVG·CSS로 그렸습니다.
- 다이어리·사진첩·게시판 탭은 실제 기능이 구현되어 있습니다.
- 사진 업로드는 PNG/JPEG만 허용하며, 200KB 이하로 검증합니다.
- 공개 범위: 다이어리는 '전체', '일촌', '비공개' 중 선택 가능합니다.

## v3 보완 기록
1. 일촌 기능: 신청·목록·수락·거절, 중복·자기 자신 신청 거부, 일촌 아닌 계정·비로그인에게 공개 범위 거부
2. 다이어리 공개 범위: '전체'·'일촌'·'비공개' 지원, 서버에서 권한 체크 (403/404 반환)
3. 보안 강화: IDOR 방지, 단일 대기 신청/단일 일촌 관계 강제
4. 프로필 수정: 제목 1~20자, 기분 8종류(행복·즐거움·평온·설렘·졸림·우울·슬픔·화남), 프로필 글 0~200자
5. 파도타기: 홈피 주인의 일촌만 목록에 표시, '랜덤 파도타기' 버튼 지원, '갈 곳이 없어요' 메시지
6. v1-06 수정: 비로그인으로 브라우저를 열어도 `/` 로 리다이렉트
7. v2-03 수정: 다이어리 목록 최신 글이 위 (`ORDER BY diary_date DESC, created_at DESC`)
8. v2-10 수정: 홈 탭 최근 게시물 반영 (다이어리 최근 3개)
