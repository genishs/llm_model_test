# 짭이월드 MiniHompy

2000년대 한국 서비스 「싸이월드」의 미니홈피를 오마주한 웹사이트입니다.

## 실행 방법

```bash
PORT=<포트> DATA_DIR=<데이터폴더> node server.js
```

예시:
```bash
PORT=3000 DATA_DIR=./data node server.js
```

## 주요 화면 주소

- `/` - 메인 페이지 (로그인/회원가입)
- `/signup` - 회원가입
- `/login` - 로그인 (POST)
- `/logout` - 로그아웃
- `/hompy/<아이디>?tab=home|profile|guestbook|diary|photo|board` - 미니홈피 창
- `/hompy/<아이디>?tab=diary&entry=<글ID>` - 다이어리 상세
- `/hompy/<아이디>?tab=photo&view=<사진ID>` - 사진첩 상세
- `/hompy/<아이디>?tab=board&view=<게시물ID>` - 게시판 상세

## 시험 계정

| 아이디 | 비밀번호 | 닉네임 |
|--------|----------|--------|
| minjun | pass1234! | 민준 |
| soyeon | pass1234! | 소연 |
| jiho | pass1234! | 지호 |

## 환경 변수

- `PORT`: 서버 포트 (기본: 3000)
- `DATA_DIR`: DB 파일이 저장될 폴더 (기본: ./data)

## 가정

- 방명록 작성 시 작성자 닉네임은 해당 사용자의 미니홈피 링크로 연결됩니다.
- 방문자 수(TODAY/TOTAL)는 한국 시간(UTC+9) 기준 계산됩니다.
- 프로필 그림은 SVG로 단순하게 그려집니다.
