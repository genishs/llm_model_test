# ff — Qwen3.8-Flash-Next GSQ-RCO (IQ3_XXS, 전문가 전부 유지)

앞선 시즌 참가 · 시즌 1

[← 시즌 2 모델 정보](./README.md) · [시즌 2](../README.md) · [실행 환경](../ENVIRONMENT.md) · [시즌 1 의 같은 모델](../../season01/00_model_info/ff.md)

시즌 2 「짭이월드」 참가 모델입니다. 모델과 GGUF 파일은 시즌 1 과 같고, 시즌 2 에서는 엔진 빌드·문맥·출력 상한·시간 제한이 달라졌습니다(아래 「시즌 1 과 달라진 점」).

## 제원

| 항목 | 내용 |
|---|---|
| 풀네임 | Qwen3.8-Flash-Next GSQ-RCO (IQ3_XXS, 전문가 전부 유지) |
| 만든 곳 | Qwen(원본) / ISTA-DASLab(압축) |
| 파라미터(전체 / 활성) | 125B / 6B (MoE, 전문가 512개) + n-gram 임베딩 51B |
| 라이선스 | 원본 Qwen3.8-Flash-Next 는 **Qwen Community License 1.0** (상업 목적 사용에는 Qwen 의 별도 라이선스가 필요). GGUF 저장소는 Apache-2.0 으로 표기하지만 더 엄격한 쪽(원본)을 따른다 |
| 구조 | MoE. 원본 그대로 전체 125B / 활성 6B (공식 모델 카드: 여기에 n-gram 임베딩 51B, MTP 4B 가 별도로 있다). 전문가 512개를 모두 유지한 압축판. 파일이 통합 메모리보다 커서 일부를 디스크에서 mmap 으로 읽는다. |
| 받은 파일 | Hugging Face `ISTA-DASLab/Qwen3.8-Flash-Next-GSQ-RCO-GGUF` · IQ3_XXS 2조각 합계 75.8GB |

제원은 모델 카드와 받은 파일 기준이며 [시즌 1 모델 정보](../../season01/00_model_info/ff.md)와 같습니다. 출처 링크·표준 시험 실측·시즌 1 성적은 그 페이지에 있습니다.

## 실행 환경 (시즌 2)

| 항목 | 내용 |
|---|---|
| 엔진 | llama.cpp **b13004** (Vulkan) |
| 서버 방식 | llama-server router 모드(`--models-max 1`: 모델 한 번에 하나) |
| 대회용 프리셋 섹션 | `[ffx]` — 기본 섹션 `[ff]` 와 같은 모델·인자에 문맥만 바꾼 별도 섹션 |
| 모델 파일 | `Qwen3.8-Flash-Next-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf` · IQ3_XXS · 2조각 합계 75.8GB |
| 서버 문맥(`c`) | 98,304 토큰 |
| 투기적 디코딩 | 없음 |
| 생각 모드 | 끔 — `chat-template-kwargs = {"enable_thinking":false}` |
| 샘플링(서버 프리셋) | `temp = 0.7` · `top-p = 0.8` · `top-k = 20` · `min-p = 0` · `presence-penalty = 1.5` |
| 메모리·캐시 설정 | `load-mode = mmap` · `override-tensor = per_layer_token_embd=CPU` |
| 공통 프리셋 | `n-gpu-layers = 999` · `flash-attn = on` · `jinja = true` · `load-mode = none` (모델 섹션이 같은 키를 쓰면 그 값) |
| 에이전트 | opencode v1.18.35 (`opencode run --auto --pure -m <연결 이름>/ffx`) — 모델 문맥 한도 98,304 토큰 |
| 1회 응답 출력 상한 | **65,536 토큰** — 에이전트 설정의 출력 한도와 함께 실행 환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX=65536` 를 넘겨 실제로 이 값까지 쓰게 했다(이 변수가 없으면 에이전트가 요청을 32,000 토큰으로 자른다). 다시 한 v3 만 32,768 토큰 |
| 라운드 시간 제한 | v1 · v2 · v3 라운드당 120분(조정 1 이후) |
| 라우터 호환 점검 | 통과(2026-12-12) — 문맥 98,304 토큰으로 라우터를 거쳐 적재·응답 확인 · 적재 중 GPU 메모리(GTT) 최대 약 47.5GB |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04.1 LTS, Linux 7.0.0-44-generic |

공통 환경은 [시즌 2 실행 환경](../ENVIRONMENT.md)에 있습니다.

## 시즌 1 과 달라진 점

- 엔진 빌드: llama.cpp b11701 → **b13004**
- 서버 문맥(`c`): 65,536 → **98,304** 토큰
- 에이전트의 모델 문맥 한도: 65,536 → **98,304** 토큰
- 1회 응답 출력 상한: 16,384 → **65,536** 토큰 (다시 한 v3 만 32,768 토큰)
- 시간 제한: 시즌 1 은 시험마다 라운드당 15~60분 → 시즌 2 는 v1 · v2 · v3 라운드당 120분(조정 1 이후)
- 그대로인 것: 모델 파일 · 생각 모드 · 샘플링 · load-mode · override-tensor — 시즌 2 용 프리셋 섹션은 기본 섹션을 그대로 복사하고 문맥만 바꿨다

## 시즌 2 결과

시즌 2 는 취소해 공식 순위가 없습니다. 참고 점수로 만든 [시즌 2 시상대](https://genishs.github.io/llm_model_test/season02/#hall)와 라운드별 기록([시즌 2 안내의 운영 이력](../README.md#운영-이력))이 있습니다. 공식 대회는 같은 모델로 다시 하는 [시즌 3](../../season03/)입니다.
