# 시즌 2 — 모델 정보

[← 시즌 2 안내](../README.md) · [실행 환경](../ENVIRONMENT.md) · [시즌 1 모델 정보](../../season01/00_model_info/README.md)

시즌 2 「짭이월드」 참가 모델 14종 모두의 제원과 서버 설정입니다. 11종은 시즌 1 에 참가한 모델과 **같은 모델·같은 GGUF 파일**이고, `nmc` · `mg15` · `nc3` 는 시즌 2 에서 처음 참가합니다(`nmc` 12-13, `mg15`·`nc3` 12-26 합류). 시즌 2 에서는 엔진 빌드(llama.cpp b13004)·문맥(98,304 토큰)·1회 응답 출력 상한(65,536 토큰)·시간 제한(라운드당 120분)이 달라졌습니다. 시즌 2 는 취소해 공식 순위가 없고, 참고 점수로 만든 [시상대](https://genishs.github.io/llm_model_test/season02/#hall)가 있습니다. [시즌 3](../../season03/)은 같은 모델과 같은 파일로 다시 합니다. 설정에서 달라진 점은 [시즌 3 모델 정보](../../season03/00_model_info/README.md)의 모델별 페이지에 있습니다.

## 참가 모델

| 약어 | 참가 | 풀네임 | 만든 곳 | 파라미터(전체 / 활성) | 양자화 · 파일 | 생각 모드 | 투기적 디코딩 | 샘플링(서버 프리셋) |
|---|---|---|---|---|---|---|---|---|
| [`qwen4q4`](./qwen4q4.md) | 앞선 시즌 참가 · 시즌 1 | Qwen4-35B-A3B (Q4_K_M) | Alibaba Qwen (2026-12) | 35B / 3B (MoE) + n-그램 임베딩 20B | Q4_K_M · 3조각 합계 32.9GB + mmproj 0.6GB | 지정 없음(모델 기본) | 없음 | 지정 없음 |
| [`ff`](./ff.md) | 앞선 시즌 참가 · 시즌 1 | Qwen3.8-Flash-Next GSQ-RCO (IQ3_XXS, 전문가 전부 유지) | Qwen(원본) / ISTA-DASLab(압축) | 125B / 6B (MoE, 전문가 512개) + n-gram 임베딩 51B | IQ3_XXS · 2조각 합계 75.8GB | 끔 | 없음 | temp 0.7 / top-p 0.8 / top-k 20 / min-p 0 / presence-penalty 1.5 |
| [`g31`](./g31.md) | 앞선 시즌 참가 · 시즌 1 | Gemma 4 31B it | Google (2026-03) | 31B / 31B (dense) | Q8_0 · 32.6GB + mmproj 1.2GB + MTP 초안 0.5GB | 지정 없음(모델 기본) | MTP | 지정 없음 |
| [`q38`](./q38.md) | 앞선 시즌 참가 · 시즌 1 | Qwen3.8-27B | Qwen (GGUF 변환: unsloth) | 27B / 27B (dense) | UD-Q6_K · 22.0GB | 끔 | MTP | 지정 없음 |
| [`orn`](./orn.md) | 앞선 시즌 참가 · 시즌 1 | Ornith-1.5-35B-A3B | ornith-ai (2026-08) | 35B / 3B (MoE) | Q6_K · 29.2GB | 끔 | MTP | temp 0.6 / top-p 0.95 / top-k 20 |
| [`mcv`](./mcv.md) | 앞선 시즌 참가 · 시즌 1 | MiniCPM-V 4.7 35B-A3B | OpenBMB (2026-10) | 35B / 3B (MoE) | Q6_K · 28.5GB + mmproj 1.1GB + DSpark 초안 0.4GB | 끔 | DSpark 초안 | temp 0.7 / top-p 0.95 / top-k 100 / min-p 0 |
| [`nmc`](./nmc.md) | 시즌 2 첫 참가 | North Mini Code 1.0 (Q8_0) | Cohere (Cohere Labs) | 30B / 3B (MoE) | Q8_0 · 32.4GB | 지정 없음(모델 기본) | 없음 | temp 1.0 / top-p 0.95 |
| [`mg15`](./mg15.md) | 시즌 2 첫 참가 | Muse Glimmer 1.5 30B (INT4-Q4_K) | Meta | 약 30B (dense) | INT4-Q4_K · 15.7GB | 지정 없음(모델 기본) | DFlash-2 초안 | temp 1.0 / top-p 0.95 / top-k 64 |
| [`nc3`](./nc3.md) | 시즌 2 첫 참가 | Nemotron-Labs Cascade-3-30B-A3B (Q8_0) | NVIDIA | 30B / 3B (MoE) | Q8_0 · 33.6GB | 지정 없음(모델 기본) | 없음 | temp 1.0 / top-p 0.95 / top-k 0 |
| [`aw`](./aw.md) | 앞선 시즌 참가 · 시즌 1 | Qwen-AgentWorld-35B-A3B | Alibaba Qwen (2026-06) | 35B / 3B (MoE) | UD-Q6_K · 29.3GB | 지정 없음(모델 기본) | 없음 | 지정 없음 |
| [`cn`](./cn.md) | 앞선 시즌 참가 · 시즌 1 | Qwen3-Coder-Next 80B-A3B | Alibaba Qwen (2026-01) | 80B / 3B (MoE) | Q4_K_M · 48.7GB | 지정 없음(모델 기본) | 없음 | 지정 없음 |
| [`g26`](./g26.md) | 앞선 시즌 참가 · 시즌 1 | Gemma 4 26B-A4B it | Google (2026-03) | 26B / 4B (MoE) | Q4_0 (QAT) · 14.4GB + mmproj 1.2GB | 지정 없음(모델 기본) | 없음 | 지정 없음 |
| [`mg`](./mg.md) | 앞선 시즌 참가 · 시즌 1 | Muse Glimmer 30B | Meta (2026-08) | 30B / 30B (dense) | KQuant-Dynamic Q4_K_XL · 19.7GB + DFlash 초안 1.6GB | 강도 low(에이전트 요청) | DFlash 초안 | 지정 없음 |
| [`orn122`](./orn122.md) | 앞선 시즌 참가 · 시즌 1 | Ornith-1.5-122B | ornith-ai (2026-10) | 125B (MoE, 활성 수는 모델 카드에 없음) | UD-IQ3_XXS · 49.5GB | 지정 없음(모델 기본) | 없음 | temp 1.0 / top-p 0.95 |

- 생각 모드 「끔」 은 서버 프리셋에서 `enable_thinking: false` 로 끈 것이고, 「지정 없음」 은 모델 기본 동작입니다.
- 서버는 llama.cpp router 모드로 모델을 한 번에 하나만 올립니다(`--models-max 1`). 에이전트는 opencode v1.18.35 이고, 출력 상한이 실제로 65,536 토큰이 되도록 환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX` 를 함께 넘깁니다([실행 환경](../ENVIRONMENT.md)의 메모).
- 모델별 페이지에는 제원, 시즌 2 실행 환경 표, 시즌 1 과 달라진 점이 있습니다. 시즌 1 성적은 [시즌 1 모델 정보](../../season01/00_model_info/README.md)에 있습니다. 출처 링크와 표준 시험 실측은 10월에 참가한 모델의 페이지에 있습니다.
- `aw`·`cn`·`g26`·`mg`·`orn122` 5종은 처음 명단에는 없었고, 뒤이어 들어와 v1 을 치른 시즌 1 모델입니다(진행 현황은 [시즌 2 안내](../README.md#운영-이력)).
