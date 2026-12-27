# nlt — NVIDIA Nemotron 3.5 Lightning 30B-A3B

[← 모델 정보](./README.md) · [시즌 1](../README.md) · [실행 환경](../ENVIRONMENT.md)

시즌 1 **12월 1차** 참가 모델입니다(2026-12-04 ~ 05). 10월 대회와 같은 지시문·에이전트·시간 제한·루브릭으로 3개 시험 9라운드를 치렀고, 엔진만 llama.cpp **b12950** 로 달랐습니다.

## 제원

| 항목 | 내용 |
|---|---|
| 풀네임 | NVIDIA Nemotron 3.5 Lightning 30B-A3B |
| 만든 곳 | NVIDIA (2026-08) |
| 파라미터 | 30B / 3B (하이브리드 Mamba MoE) |
| 라이선스 | OpenMDW-1.1 |
| 특징 | 문맥 최대 1M · MTP 초안으로 투기적 디코딩 |
| 받은 파일 | Hugging Face `ggml-org/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF` · Q8_0 31.3GiB + MTP 초안 2.0GiB |

제원은 모델 카드와 받은 파일 기준입니다. 표준 시험(코드 두 함수·긴 프롬프트)은 이 모델에는 하지 않았습니다.

## 실행 환경 (시즌 1)

| 항목 | 내용 |
|---|---|
| 엔진 | llama.cpp **b12950** (Vulkan) — 12월 추가 참가 모델은 10월 대회(b11701)와 다른 빌드로 실행했다([실행 환경](../ENVIRONMENT.md)의 「12월 추가 참가」) |
| 서버 방식 | llama-server router 모드(`--models-max 1`: 모델 한 번에 하나) |
| 모델 파일 | `NVIDIA-Nemotron-3.5-Lightning-30B-A3B-Q8_0.gguf` · Q8_0 |
| 서버 문맥(`c`) | 65,536 토큰 |
| 투기적 디코딩 | 초안 모델 `mtp-NVIDIA-Nemotron-3.5-Lightning-30B-A3B-Q8_0.gguf` · `spec-type = draft-mtp` |
| 생각 모드 | 서버에서 따로 지정하지 않음(모델 기본 동작) |
| 샘플링(서버 프리셋) | `temp = 1.0` · `top-p = 0.95` |
| 메모리·캐시 설정 | `cache-ram = 0` · `ctx-checkpoints = 8` |
| 공통 프리셋 | `n-gpu-layers = 999` · `flash-attn = on` · `jinja = true` · `load-mode = none` (모델 섹션이 같은 키를 쓰면 그 값) |
| 에이전트 | opencode v1.18.35 (`opencode run --auto --pure -m <연결 이름>/nlt`) — 모델 문맥 한도 65,536 토큰 · **1회 응답 출력 상한 16,384 토큰** |
| 시험 시간 제한 | 01 테트리스: 모델당 1회 최대 60분 · 02 드래곤플라이트: 모델당 라운드당 최대 60분 · 03 디펜스: 모델당 라운드당 15분 |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04 LTS, Linux 7.0.0-38-generic |

자세한 공통 환경은 [시즌 1 실행 환경](../ENVIRONMENT.md)에 있다.

## 참가한 테스트

| 시험 | v1 | v2 | v3 | 3라운드 평균 (22종 중 순위) |
|---|---:|---:|---:|---:|
| [테트리스](../01_tetris_game_test/) | 481.5 | 422 | 49 | **317.5** (14위) |
| [드래곤플라이트](../02_dragonflight_game_test/) | 582 | 574 | 335 | **497** (13위) |
| [디펜스](../03_defense_game_test/) | 416 | 222 | 191 | **276.3** (18위) |

**대회 종합(3시험 평균): 363.6 — 22종 중 17위** · [시즌 1 종합 순위](../README.md#시즌-1-공식-결과--22종)
