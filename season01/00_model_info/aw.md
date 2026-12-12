# aw - Qwen-AgentWorld-35B-A3B

[← 모델 목록](README.md)

## 기본 정보

| 항목 | 내용 |
|---|---|
| 풀네임 | Qwen-AgentWorld-35B-A3B |
| 만든 곳 | Qwen (GGUF 변환: unsloth) |
| 공개일 | 원본 2026-06-22 · GGUF 저장소 2026-06-24 |
| 라이선스 | Apache-2.0 |

## 원본 · GGUF 출처

- 원본: https://huggingface.co/Qwen/Qwen-AgentWorld-35B-A3B
- GGUF: https://huggingface.co/unsloth/Qwen-AgentWorld-35B-A3B-GGUF

## 구조

MoE. 전체 35B 중 활성 3B. **세계 모델(environment simulator)** - 도구·환경의 반응을 흉내 내는 시뮬레이터이며 코딩 에이전트가 아니다.

## 양자화 · 파일

| 항목 | 내용 |
|---|---|
| 양자화 | UD-Q6_K |
| 파일 | `Qwen-AgentWorld-35B-A3B-UD-Q6_K.gguf` · 29.3GB (29,308,321,024 B) |
| sha256(앞 16자) | `cce7ec62095093b9` |

## 서버 설정 (router preset)

공통값: `n-gpu-layers = 999`(전부 GPU) · `flash-attn = on` · `jinja = true` · `c = 65536`(문맥 64K) · `load-mode = none`(통째로 메모리에 올림). 모델 섹션이 같은 키를 쓰면 공통값을 덮어쓴다.

- 생각 모드: 서버 설정 없음(시험에서 생각이 켜진 채 동작, 약 7.2천 자)
- 샘플링: 모델 기본값
- 투기적 디코딩: 없음
- 문맥: 64K(공통값)
- mmproj: 없음

## 실행 환경 (시즌 1)

| 항목 | 내용 |
|---|---|
| 엔진 | llama.cpp **b11701** (Vulkan) |
| 서버 방식 | llama-server router 모드(`--models-max 1`: 모델 한 번에 하나) |
| 모델 파일 | `Qwen-AgentWorld-35B-A3B-UD-Q6_K.gguf` · UD-Q6_K |
| 서버 문맥(`c`) | 65,536 토큰 |
| 투기적 디코딩 | 없음 |
| 생각 모드 | 서버에서 따로 지정하지 않음(모델 기본 동작) |
| 샘플링(서버 프리셋) | 프리셋에 지정 없음(서버·모델 기본값) |
| 공통 프리셋 | `n-gpu-layers = 999` · `flash-attn = on` · `jinja = true` · `load-mode = none` (모델 섹션이 같은 키를 쓰면 그 값) |
| 에이전트 | opencode v1.18.35 (`opencode run --auto --pure -m halo/aw`) — 모델 문맥 한도 65,536 토큰 · **1회 응답 출력 상한 16,384 토큰** |
| 시험 시간 제한 | 01 테트리스: 모델당 1회 최대 60분 · 02 드래곤플라이트: 모델당 라운드당 최대 60분 · 03 디펜스: 모델당 라운드당 15분 |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04 LTS, Linux 7.0.0-38-generic |

자세한 공통 환경은 [시즌 1 실행 환경](../ENVIRONMENT.md)에 있다.

## 표준 시험 실측

2026-10-17, llama.cpp b11701, Strix Halo 서버(GPU, 한 번에 한 모델). 방법은 [README](README.md#읽는-법) 참고.

| 항목 | 내용 |
|---|---|
| 첫 응답(모델 교체 포함) | 63.9초 |
| 생성 속도 | 55.5 t/s |
| 긴 프롬프트 읽기(약 1만 토큰) | 1046 t/s |
| GTT | 28.9G |
| 초안 수락률 | - (없음) |
| 자동 채점 통과 횟수 | 2/2회 |

## 알려진 특성 · 주의점

- 용도가 달라 코딩 에이전트 비교 대상이 아니다. 대회 결과를 읽을 때 「코딩용으로 만들어지지 않은 모델」임을 감안한다.
- 비교·참고용으로만 router 에 둔다.

## 참가한 테스트

- [01 테트리스 게임 테스트](../01_tetris_game_test/README.md#9-결과--v1) — v1: 3위 / 총점 756.5 — 규칙은 가장 정확하나 시간 비교 오류로 자동 낙하가 없음 · [v2](../01_tetris_game_test/README.md#9-2-결과--v2): 2위 / 총점 816 — 버튼·길게 누르기는 동작, v1 의 자동 낙하 없음은 그대로, 터치 일시정지 없음 · [v3](../01_tetris_game_test/README.md#9-3-결과--v3): 5위 / 총점 640 — 컨티뉴가 보드를 비우지 않아 즉시 다시 게임 오버, v2 부터의 중력 없음도 그대로
- 테트리스 종합: v1 756.5 → v2 816 → v3 640, 평균 737.5 (종합 3위) — [종합 보기](../01_tetris_game_test/README.md#10-테트리스-종합--v1--v2--v3-완결)
- [02 드래곤플라이트 게임 테스트](../02_dragonflight_game_test/README.md#9-결과--v1) — v1: 공동 12위 / 총점 0 — 제작 실패 — 7분 17초 동안 생성했지만(요청 2회, 생성 토큰 21,474개) 파일을 만들지 못함 · [v2](../02_dragonflight_game_test/README.md#9-2-결과--v2): 7위 / 총점 756 — v1 빈 폴더에서 처음 게임을 만듦 — 사격·코인·보스가 없는 장애물 회피 게임, 터치는 만점 · [v3](../02_dragonflight_game_test/README.md#9-3-결과--v3): 5위 / 총점 756 — 컨티뉴가 장애물을 비우지 않아 즉시 재사망, 스테이지 HUD 숫자가 안 바뀜
- 드래곤플라이트 종합: v1 0 → v2 756 → v3 756, 평균 504 (종합 8위) — [종합 보기](../02_dragonflight_game_test/README.md#10-드래곤플라이트-종합--v1--v2--v3-완결)
- [03 디펜스 게임 테스트](../03_defense_game_test/README.md#9-결과--v1) — v1: 4위 / 총점 733 — 슈팅형 베이스 디펜스(마우스로 기지 이동, 자동 사격) — 정상 동작, 경제·배치 없음 · [v2](../03_defense_game_test/README.md#9-2-결과--v2): 3위 / 총점 835 — 터치 이동·재시작 정상(196/200), 회귀 없음 · [v3](../03_defense_game_test/README.md#9-3-결과--v3): 3위 / 총점 843 — 정상 플레이로 4·8 보스에 도달, 보스는 좌우 왕복뿐이고 명중이 드묾
- 디펜스 종합: v1 733 → v2 835 → v3 843, 평균 803.7 (종합 3위) — [종합 보기](../03_defense_game_test/README.md#10-03-디펜스-종합--v1--v2--v3-완결)
- 대회 종합: 3개 시험 평균 681.7 (5위) — 테트리스 737.5 · 드래곤플라이트 504 · 디펜스 803.7 — [대회 종합 보기](../README.md#대회-종합--3개-시험-평균)
