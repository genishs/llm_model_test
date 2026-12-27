# mcv — MiniCPM-V 4.7 35B-A3B

앞선 시즌 참가 · 시즌 1

[← 시즌 2 모델 정보](./README.md) · [시즌 2](../README.md) · [실행 환경](../ENVIRONMENT.md) · [시즌 1 의 같은 모델](../../season01/00_model_info/mcv.md)

시즌 2 「짭이월드」 참가 모델입니다. 모델과 GGUF 파일은 시즌 1 과 같고, 시즌 2 에서는 엔진 빌드·문맥·출력 상한·시간 제한이 달라졌습니다(아래 「시즌 1 과 달라진 점」).

## 제원

| 항목 | 내용 |
|---|---|
| 풀네임 | MiniCPM-V 4.7 35B-A3B |
| 만든 곳 | OpenBMB (2026-10) |
| 파라미터(전체 / 활성) | 35B / 3B (MoE) |
| 라이선스 | Apache-2.0 (초안 모델 DSpark 도 Apache-2.0) |
| 구조 | MoE. 전체 35B 중 활성 3B. 시리즈 첫 MoE 이며 이미지·영상 이해에 특화된 비전 모델이다. DSpark 초안 모델로 투기적 디코딩. |
| 받은 파일 | Hugging Face `openbmb/MiniCPM-V-4.7-35B-A3B-gguf` · Q6_K 28.5GB + mmproj 1.1GB + DSpark 초안 0.42GB |

제원은 모델 카드와 받은 파일 기준이며 [시즌 1 모델 정보](../../season01/00_model_info/mcv.md)와 같습니다. 출처 링크·표준 시험 실측·시즌 1 성적은 그 페이지에 있습니다.

## 실행 환경 (시즌 2)

| 항목 | 내용 |
|---|---|
| 엔진 | llama.cpp **b13004** (Vulkan) |
| 서버 방식 | llama-server router 모드(`--models-max 1`: 모델 한 번에 하나) |
| 대회용 프리셋 섹션 | `[mcvx]` — 기본 섹션 `[mcv]` 와 같은 모델·인자에 문맥만 바꾼 별도 섹션 |
| 모델 파일 | `MiniCPM-V-4_7-35B-A3B-Q6_K.gguf` · Q6_K · 28.5GB + mmproj 1.1GB + DSpark 초안 0.4GB |
| 서버 문맥(`c`) | 98,304 토큰 |
| 비전 투영(mmproj) | `mmproj-model-f16.gguf` |
| 투기적 디코딩 | 초안 모델 `dspark-MiniCPM-V-4_7-35B-A3B-Q8_0.gguf` · `spec-type = draft-dspark` |
| 생각 모드 | 끔 — `chat-template-kwargs = {"enable_thinking":false}` |
| 샘플링(서버 프리셋) | `temp = 0.7` · `top-p = 0.95` · `top-k = 100` · `min-p = 0` |
| 공통 프리셋 | `n-gpu-layers = 999` · `flash-attn = on` · `jinja = true` · `load-mode = none` (모델 섹션이 같은 키를 쓰면 그 값) |
| 에이전트 | opencode v1.18.35 (`opencode run --auto --pure -m <연결 이름>/mcvx`) — 모델 문맥 한도 98,304 토큰 |
| 1회 응답 출력 상한 | **65,536 토큰** — 에이전트 설정의 출력 한도와 함께 실행 환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX=65536` 를 넘겨 실제로 이 값까지 쓰게 했다(이 변수가 없으면 에이전트가 요청을 32,000 토큰으로 자른다) |
| 라운드 시간 제한 | v1 · v2 · v3 라운드당 120분(조정 1 이후) |
| 라우터 호환 점검 | 통과(2026-12-12) — 문맥 98,304 토큰으로 라우터를 거쳐 적재·응답 확인 · 적재 중 GPU 메모리(GTT) 최대 약 32.2GB |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04.1 LTS, Linux 7.0.0-44-generic |

공통 환경은 [시즌 2 실행 환경](../ENVIRONMENT.md)에 있습니다.

## 시즌 1 과 달라진 점

- 엔진 빌드: llama.cpp b11701 → **b13004**
- 서버 문맥(`c`): 65,536 → **98,304** 토큰
- 에이전트의 모델 문맥 한도: 65,536 → **98,304** 토큰
- 1회 응답 출력 상한: 16,384 → **65,536** 토큰
- 시간 제한: 시즌 1 은 시험마다 라운드당 15~60분 → 시즌 2 는 v1 · v2 · v3 라운드당 120분(조정 1 이후)
- 그대로인 것: 모델 파일 · 비전 투영 · 초안 모델 · 투기적 디코딩 · 생각 모드 · 샘플링 — 시즌 2 용 프리셋 섹션은 기본 섹션을 그대로 복사하고 문맥만 바꿨다

## 시즌 2 결과

시즌 2 는 취소해 공식 순위가 없습니다. 참고 점수로 만든 [시즌 2 시상대](https://genishs.github.io/llm_model_test/season02/#hall)와 라운드별 기록([시즌 2 안내의 운영 이력](../README.md#운영-이력))이 있습니다. 공식 대회는 같은 모델로 다시 하는 [시즌 3](../../season03/)입니다.
