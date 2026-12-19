# 시즌 2 — 실행 환경

시즌 2 의 실행 환경입니다(2026-12-12 시작). 시즌 1 의 환경은 [시즌 1 실행 환경](../season01/ENVIRONMENT.md)에 있습니다.

| 항목 | 시즌 2 | 시즌 1 |
|---|---|---|
| 서버 | 시즌 1 과 같은 서버 — AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) · 64GB 통합 메모리 | 같음 |
| OS | Ubuntu 26.04.1 LTS, Linux 7.0.0-44-generic | Ubuntu 26.04 LTS |
| 엔진 | llama.cpp **b13004** (Vulkan), router 모드(`--models-max 1`: 모델 한 번에 하나) | b11701 (`mel` 만 b11539, 12월 추가 참가는 b12950·b13004) |
| 에이전트 | opencode **v1.18.35** (`opencode run --auto --pure -m halo/<약어>x`), 샌드박스(bubblewrap) 안에서 실행, 웹 가져오기 도구(webfetch) 막음, 에이전트 프로세스 메모리 상한 16GB | opencode v1.18.35 |
| 1회 응답 출력 상한 | **65,536 토큰** — 설정의 출력 한도와 함께 환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX` 를 넘겨 실제로 적용(아래 메모) | 16,384 토큰 |
| 문맥 한도 | **98,304 토큰** — 모든 참가 모델 같음. 모델마다 문맥만 바꾼 대회용 프리셋 섹션(`[<약어>x]`)을 따로 둔다 | 65,536 토큰(Qwen2.5 계열 32,768) |
| 라운드별 시간 | v1 · v2 · v3 각 **120분**(조정 1 이후. 처음 계획은 v3 90분) | 01·02 라운드당 60분 이하, 03 15분 |
| 실행 환경(과제 쪽) | Node.js 24, 내장 `node:sqlite`, 외부 패키지 금지 | 브라우저에서 여는 `index.html` |
| 채점 | 마지막 라운드 뒤 최종 결과물 한 번 + 남은 시간 보너스([시즌 2 안내](./README.md)) | 라운드마다 |

## 참가 모델별 설정

서버 프리셋 기준입니다. 시즌 1 에도 참가한 모델은 모델과 GGUF 파일, 생각 모드·샘플링·투기적 디코딩 값이 시즌 1 과 같고 문맥만 바뀌었습니다. 시즌 2 에서 처음 참가한 `nmc` 모델은 모델 카드 권장 샘플링을 씁니다. 모델별 자세한 값은 [모델 정보](./00_model_info/README.md)에 있습니다.

| 모델 | 엔진 | GGUF 파일 | 양자화 | 문맥 | 가속·특수 설정 | 샘플링 |
|---|---|---|---|---:|---|---|
| [`qwen4q4`](./00_model_info/qwen4q4.md) | b13004 | `Qwen4-35B-A3B-Q4_K_M-00001-of-00003.gguf` | Q4_K_M | 98,304 | mmproj | 지정 없음 |
| [`ff`](./00_model_info/ff.md) | b13004 | `Qwen3.8-Flash-Next-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf` | IQ3_XXS | 98,304 | 생각 끔 · load-mode mmap · 큰 텐서 CPU 배치 | temp 0.7 / top-p 0.8 / top-k 20 / min-p 0 / presence-penalty 1.5 |
| [`g31`](./00_model_info/g31.md) | b13004 | `gemma-4-31B-it-Q8_0.gguf` | Q8_0 | 98,304 | MTP · mmproj | 지정 없음 |
| [`q38`](./00_model_info/q38.md) | b13004 | `Qwen3.8-27B-UD-Q6_K.gguf` | UD-Q6_K | 98,304 | MTP · 생각 끔 | 지정 없음 |
| [`orn`](./00_model_info/orn.md) | b13004 | `Ornith-1.5-35B-Q6_K.gguf` | Q6_K | 98,304 | MTP · 생각 끔 | temp 0.6 / top-p 0.95 / top-k 20 |
| [`mcv`](./00_model_info/mcv.md) | b13004 | `MiniCPM-V-4_7-35B-A3B-Q6_K.gguf` | Q6_K | 98,304 | DSpark 초안 · mmproj · 생각 끔 | temp 0.7 / top-p 0.95 / top-k 100 / min-p 0 |
| [`nmc`](./00_model_info/nmc.md) | b13004 | `North-Mini-Code-1.0-Q8_0.gguf` | Q8_0 | 98,304 | - | temp 1.0 / top-p 0.95 |

## 메모

- **라우터 호환 점검**: 엔진을 시즌 1 보다 새 빌드(b13004)로 올렸기 때문에, 참가 후보마다 이 빌드에서 문맥 98,304 토큰으로 라우터를 거쳐 적재·응답되는지 먼저 확인했습니다. 11종이 통과했고, 2026-12-13 에 `nmc` 모델이 따로 통과해 모두 12종이 되었습니다. 그중 7종이 참가하고 5종([`aw`](../season01/00_model_info/aw.md) Qwen-AgentWorld-35B-A3B · [`cn`](../season01/00_model_info/cn.md) Qwen3-Coder-Next 80B-A3B · [`g26`](../season01/00_model_info/g26.md) Gemma 4 26B-A4B it · [`mg`](../season01/00_model_info/mg.md) Muse Glimmer 30B · [`orn122`](../season01/00_model_info/orn122.md) Ornith-1.5-122B)은 처음 명단 밖이며, 그중 `aw`·`g26` 은 v1 을 마쳤고 나머지 3종(`mg`·`cn`·`orn122`)은 12-19 에 이어서 v1 을 마쳤습니다.
- **출력 상한 64k 가 실제로 걸리게 한 수정**: 에이전트(opencode)는 요청의 출력 토큰을 「설정의 모델 출력 한도」와 「환경 변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX`(없으면 32,000)」 중 작은 값으로 정합니다. 샌드박스가 환경 변수를 비우고 실행하므로 이 변수를 명시해 넘겨야 설정한 65,536 토큰이 실제 상한이 됩니다. 시작 전에 고쳤고, 32,000 토큰을 넘는 1회 출력으로 확인했습니다.
- **메모리 압력 감시 예외**: 큰 모델을 올리는 중 운영체제의 메모리 압력 감시(systemd-oomd)가 라우터를 종료한 일이 있어, 라우터를 감시 대상에서 뺐습니다.
- 출력 상한이 4배로 커진 만큼 한 번에 쓰는 파일이 길어질 수 있어, 과제문은 모듈로 나눠 여러 번에 걸쳐 쓰라고 안내합니다.

[← 시즌 2 안내](./README.md)
