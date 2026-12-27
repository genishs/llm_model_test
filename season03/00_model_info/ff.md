# ff — Qwen3.8-Flash-Next GSQ-RCO (IQ3_XXS, 전문가 전부 유지)

앞선 시즌 참가 · 시즌 1·2

[← 시즌 3 모델 정보](./README.md) · [시즌 3](../README.md) · [시즌 3 실행 환경](../ENVIRONMENT.md)

시즌 3 「짭이월드」 참가 모델입니다. 모델 파일은 앞선 시즌과 같습니다.

## 제원

| 항목 | 내용 |
|---|---|
| 풀네임 | Qwen3.8-Flash-Next GSQ-RCO (IQ3_XXS, 전문가 전부 유지) |
| 만든 곳 | Qwen(원본) / ISTA-DASLab(압축) |
| 파라미터(전체 / 활성) | 125B / 6B (MoE, 전문가 512개) + n-gram 임베딩 51B |
| 라이선스 | 원본 Qwen3.8-Flash-Next 는 **Qwen Community License 1.0** (상업 목적 사용에는 Qwen 의 별도 라이선스가 필요). GGUF 저장소는 Apache-2.0 으로 표기하지만 더 엄격한 쪽(원본)을 따른다 |
| 구조 | MoE. 원본 그대로 전체 125B / 활성 6B (공식 모델 카드: 여기에 n-gram 임베딩 51B, MTP 4B 가 별도로 있다). 전문가 512개를 모두 유지한 압축판. 파일이 통합 메모리보다 커서 일부를 디스크에서 mmap 으로 읽는다. |
| 받은 파일 | Hugging Face `ISTA-DASLab/Qwen3.8-Flash-Next-GSQ-RCO-GGUF` · IQ3_XXS 2조각 합계 75.8GB |

제원은 공개된 모델 카드와 받은 파일 기준입니다.

## 실행 환경 (시즌 3)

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
| 1회 응답 출력 상한 | **32,768 토큰** — 에이전트 설정의 출력 한도와 실행 환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX=32768` 에 같은 값을 넣었습니다 |
| 라운드 시간 제한 | v1 · v2 · v3 라운드당 120분 |
| 하드웨어 · OS | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 / Ubuntu 26.04.1 LTS, Linux 7.0.0-48-generic |

공통 환경은 [시즌 3 실행 환경](../ENVIRONMENT.md)에 있습니다.

## 앞선 시즌과 달라진 점

시즌 2 와 견주면 아래와 같습니다. 까닭은 [시즌 3 안내](../README.md#시즌-2-와-다른-점)에 있습니다.

- 1회 응답 출력 상한: 65,536(다시 한 v3 만 32,768) → **32,768** 토큰
- 대화 앞부분을 요약하기 시작하는 때: 약 3만 3천 토큰(v3 만 약 6만 5천) → **약 6만 5천 토큰**
- 필수 규칙: 요약 뒤에도 보이는 **규칙 파일**로도 모든 라운드에 줍니다(시즌 2 는 v3 만 규칙 파일 추가).
- 서버 띄우는 방법: 멈추지 않게 띄우는 방법을 과제문에 안내합니다(시즌 2 는 v3 에만 안내).
- 명령 도구: 서버를 뒤에서 띄워도 명령이 끝나면 바로 돌아오도록 실행 환경을 고쳤습니다.
- 끝내기 전 필수 확인 절차: v1 부터 모든 라운드에 적용합니다(시즌 2 는 v2·v3 에만).
- OS 커널: Linux 7.0.0-44-generic → Linux 7.0.0-48-generic
- 그대로인 것: 모델 파일 · 엔진 llama.cpp b13004 · 서버 문맥 98,304 토큰 · 생각 모드 · 샘플링 · 투기적 디코딩 · 라운드당 120분

## 앞선 시즌 기록

- 시즌 1: [모델 정보](../../season01/00_model_info/ff.md) · [결과](../../season01/README.md)
- 시즌 2(취소 · 참고 기록): [모델 정보](../../season02/00_model_info/ff.md) · [안내와 기록](../../season02/README.md)

시즌 2 는 취소해 공식 순위가 없습니다.
