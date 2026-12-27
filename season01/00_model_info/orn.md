# orn - Ornith-1.5-35B-A3B

[← 모델 목록](README.md)

## 기본 정보

| 항목 | 내용 |
|---|---|
| 풀네임 | Ornith-1.5-35B-A3B |
| 만든 곳 | ornith-ai |
| 공개일 | 원본 2026-08-18 · GGUF 저장소 2026-08-18 |
| 라이선스 | MIT (모델 카드에 Qwen3.5/Gemma4 기반이라고 적혀 있어 상속 조건은 원 모델 라이선스도 확인) |

## 원본 · GGUF 출처

- GGUF(원본 저장소와 동일 조직): https://huggingface.co/ornith-ai/Ornith-1.5-35B-A3B-GGUF

## 구조

MoE. 전체 35B 중 활성 3B. Qwen3.5/Gemma4 기반 자가개선 강화학습을 거친 추론 모델(기본은 생각 켬). 파일 헤더에 MTP(`nextn`) 층이 있다.

## 양자화 · 파일

| 항목 | 내용 |
|---|---|
| 양자화 | Q6_K |
| 파일 | `Ornith-1.5-35B-Q6_K.gguf` · 29.2GB (29,208,731,392 B) |
| sha256(앞 16자) | `15d4658bbfc9c603` |

## 서버 설정 (router preset)

공통값: `n-gpu-layers = 999`(전부 GPU) · `flash-attn = on` · `jinja = true` · `c = 65536`(문맥 64K) · `load-mode = none`(통째로 메모리에 올림). 모델 섹션이 같은 키를 쓰면 공통값을 덮어쓴다.

- 생각 모드: 끔 (`enable_thinking: false`). 모델 카드의 벤치 점수는 생각을 켠 값이다.
- 샘플링: `temp = 0.6`, `top-p = 0.95`, `top-k = 20` (모델 카드 권장값)
- 투기적 디코딩: `spec-type = draft-mtp` (내장 MTP 층)
- 문맥: 64K(공통값)
- mmproj: 없음

## 실행 환경 (시즌 1)

| 항목 | 내용 |
|---|---|
| 엔진 | llama.cpp **b11701** (Vulkan) |
| 서버 방식 | llama-server router 모드(`--models-max 1`: 모델 한 번에 하나) |
| 모델 파일 | `Ornith-1.5-35B-Q6_K.gguf` · Q6_K |
| 서버 문맥(`c`) | 65,536 토큰 |
| 투기적 디코딩 | `spec-type = draft-mtp` |
| 생각 모드 | 끔 — `chat-template-kwargs = {"enable_thinking":false}` |
| 샘플링(서버 프리셋) | `temp = 0.6` · `top-p = 0.95` · `top-k = 20` |
| 공통 프리셋 | `n-gpu-layers = 999` · `flash-attn = on` · `jinja = true` · `load-mode = none` (모델 섹션이 같은 키를 쓰면 그 값) |
| 에이전트 | opencode v1.18.35 (`opencode run --auto --pure -m <연결 이름>/orn`) — 모델 문맥 한도 65,536 토큰 · **1회 응답 출력 상한 16,384 토큰** |
| 시험 시간 제한 | 01 테트리스: 모델당 1회 최대 60분 · 02 드래곤플라이트: 모델당 라운드당 최대 60분 · 03 디펜스: 모델당 라운드당 15분 |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04 LTS, Linux 7.0.0-38-generic |

자세한 공통 환경은 [시즌 1 실행 환경](../ENVIRONMENT.md)에 있다.

## 표준 시험 실측

2026-10-17, llama.cpp b11701, Strix Halo 서버(GPU, 한 번에 한 모델). 방법은 [README](README.md#읽는-법) 참고.

| 항목 | 내용 |
|---|---|
| 첫 응답(모델 교체 포함) | 23.6초 |
| 생성 속도 | 81.0 t/s |
| 긴 프롬프트 읽기(약 1만 토큰) | 965 t/s |
| GTT | 30.0G |
| 초안 수락률 | MTP 63% |
| 자동 채점 통과 횟수 | 2/2회 |

## 알려진 특성 · 주의점

- 과거 실측: 짧은 시험에서 생성 94 t/s(MTP 87%), 실전 평균 49 t/s(MTP 66%) · 읽기 600~630 t/s.
- 모델 카드의 벤치 점수(Terminal-Bench 2.1 67.8, SWE-bench Verified 79)는 직접 검증하지 않았다.
- 서브에이전트(팀 작업)를 가장 성실히 돌리는 편이다.

## 참가한 테스트

- [01 테트리스 게임 테스트](../01_tetris_game_test/README.md#9-결과--v1) — v1: 6위 / 총점 661.5 — SRS·7-bag·홀드까지 로직은 정교하나 초기 렌더 예외로 화면이 그려지지 않음 · [v2](../01_tetris_game_test/README.md#9-2-결과--v2): 8위 / 총점 446 — 입력 구조는 최상급이나 v1 의 초기 렌더 예외가 남아 터치 UI 가 켜지지 않음 · [v3](../01_tetris_game_test/README.md#9-3-결과--v3): 9위 / 총점 512 — 초기화 예외로 낙하 루프가 없고 줄을 지우면 미정의 함수 호출로 멈춤, 크레딧·카운트다운 상태 로직은 동작
- 테트리스 종합: v1 661.5 → v2 446 → v3 512, 평균 539.8 (종합 8위) — [종합 보기](../01_tetris_game_test/README.md#10-테트리스-종합--v1--v2--v3-완결)
- [02 드래곤플라이트 게임 테스트](../02_dragonflight_game_test/README.md#9-결과--v1) — v1: 3위 / 총점 838 — 4분 24초에 실제로 플레이되는 게임을 완성, 한 번에 한 기씩 등장하고 HP 5 방식 · [v2](../02_dragonflight_game_test/README.md#9-2-결과--v2): 3위 / 총점 868 — 손가락을 정확히 따라가고 회귀 없음, 캔버스가 좌우로 압축되는 v1 코드가 남음 · [v3](../02_dragonflight_game_test/README.md#9-3-결과--v3): 4위 / 총점 774 — 크레딧 게이트가 없고 이어 하기 뒤 체력 0 으로 재개해 곧 재사망
- 드래곤플라이트 종합: v1 838 → v2 868 → v3 774, 평균 826.7 (종합 4위) — [종합 보기](../02_dragonflight_game_test/README.md#10-드래곤플라이트-종합--v1--v2--v3-완결)
- [03 디펜스 게임 테스트](../03_defense_game_test/README.md#9-결과--v1) — v1: 2위 / 총점 823 — 20×20 격자 경로형 타워 디펜스(20웨이브) — 3분 11초에 정상 동작하는 게임을 완성, 업그레이드는 미배선 · [v2](../03_defense_game_test/README.md#9-2-결과--v2): 5위 / 총점 778 — 터치는 되나 390px 에서 지도 왼쪽·HUD 숫자·사이드바가 잘림 · [v3](../03_defense_game_test/README.md#9-3-결과--v3): 2위 / 총점 896 — 보스 4종·2페이즈를 2분 47초에 얹음, 웨이브 0 에도 보스 박스가 켜지는 거짓 표시
- 디펜스 종합: v1 823 → v2 778 → v3 896, 평균 832.3 (종합 2위) — [종합 보기](../03_defense_game_test/README.md#10-03-디펜스-종합--v1--v2--v3-완결)
- 대회 종합: 3개 시험 평균 732.9 (3위) — 테트리스 539.8 · 드래곤플라이트 826.7 · 디펜스 832.3 — [대회 종합 보기](../README.md#대회-종합--3개-시험-평균)
