# 짭이월드 (Jjabee World)

2000년대 미니홈피를 오마주한 웹사이트입니다.

## 실행 방법
```bash
PORT=3000 DATA_DIR=./data node server.js
```

## 주요 주소
- 메인: `http://localhost:3000/`
- 회원가입: `http://localhost:3000/signup`
- 미니홈피: `http://localhost:3000/hompy/<아이디>`
- 미니홈피 탭: `?tab=home|profile|diary|photo|guestbook|board`
- 사진 상세: `?tab=photo&photo_id=<ID>`

## 시험 계정
- 아이디: `minjun`, `soyeon`, `jiho`
- 비밀번호: `pass1234!`

## 환경 변수
- `PORT`: 서버 포트 (기본값: 3000)
- `DATA_DIR`: DB 파일 저장 경로 (기본값: ./data)

## 가정한 내용
- 모든 시각은 서버의 로컬 시각(한국 시간 가정)을 기준으로 처리합니다.
- 방문자 수의 TODAY는 서버 실행 환경의 날짜(YYYY-MM-DD)를 기준으로 계산합니다.
- 프로필 그림은 SVG/CSS를 이용한 기본 패턴 이미지로 대체하였습니다.
