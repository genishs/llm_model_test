# mcv — MiniCPM-V 4.7 35B-A3B

앞선 시즌 참가 · 시즌 1·2

[← 시즌 3 모델 정보](./README.md) · [시즌 3](../README.md) · [시즌 3 실행 환경](../ENVIRONMENT.md)

시즌 3 「짭이월드」 참가 모델입니다. 모델 파일은 앞선 시즌과 같습니다.

## 제원

| 항목 | 내용 |
|---|---|
| 풀네임 | MiniCPM-V 4.7 35B-A3B |
| 만든 곳 | OpenBMB (2026-10) |
| 파라미터(전체 / 활성) | 35B / 3B (MoE) |
| 라이선스 | Apache-2.0 (초안 모델 DSpark 도 Apache-2.0) |
| 구조 | MoE. 전체 35B 중 활성 3B. 시리즈 첫 MoE 이며 이미지·영상 이해에 특화된 비전 모델이다. DSpark 초안 모델로 투기적 디코딩. |
| 받은 파일 | Hugging Face `openbmb/MiniCPM-V-4.7-35B-A3B-gguf` · Q6_K 28.5GB + mmproj 1.1GB + DSpark 초안 0.42GB |

제원은 공개된 모델 카드와 받은 파일 기준입니다.

## 실행 환경 (시즌 3)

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
| 1회 응답 출력 상한 | **32,768 토큰** — 에이전트 설정의 출력 한도와 실행 환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX=32768` 에 같은 값을 넣었습니다 |
| 라운드 시간 제한 | v1 · v2 · v3 라운드당 120분 |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04.1 LTS, Linux 7.0.0-48-generic |

공통 환경은 [시즌 3 실행 환경](../ENVIRONMENT.md)에 있습니다.

## 앞선 시즌과 달라진 점

시즌 2 와 견주면 아래와 같습니다. 까닭은 [시즌 3 안내](../README.md#시즌-2-와-다른-점)에 있습니다.

- 1회 응답 출력 상한: 65,536 → **32,768** 토큰
- 대화 앞부분을 요약하기 시작하는 때: 약 3만 3천 토큰 → **약 6만 5천 토큰**
- 필수 규칙: 요약 뒤에도 보이는 **규칙 파일**로도 모든 라운드에 줍니다(시즌 2 는 과제문에만 있었음).
- 서버 띄우는 방법: 멈추지 않게 띄우는 방법을 과제문에 안내합니다(시즌 2 는 v3 에만 안내).
- 명령 도구: 서버를 뒤에서 띄워도 명령이 끝나면 바로 돌아오도록 실행 환경을 고쳤습니다.
- 끝내기 전 필수 확인 절차: v1 부터 모든 라운드에 적용합니다(시즌 2 는 v2·v3 에만).
- OS 커널: Linux 7.0.0-44-generic → Linux 7.0.0-48-generic
- 그대로인 것: 모델 파일 · 엔진 llama.cpp b13004 · 서버 문맥 98,304 토큰 · 생각 모드 · 샘플링 · 투기적 디코딩 · 라운드당 120분

## 앞선 시즌 기록

- 시즌 1: [모델 정보](../../season01/00_model_info/mcv.md) · [결과](../../season01/README.md)
- 시즌 2(취소 · 참고 기록): [모델 정보](../../season02/00_model_info/mcv.md) · [안내와 기록](../../season02/README.md)

시즌 2 는 취소해 공식 순위가 없습니다.
