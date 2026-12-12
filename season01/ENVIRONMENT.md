# 시즌 1 — 실행 환경

[← 시즌 1](./README.md) · [모델 정보](./00_model_info/README.md) · [시즌 2 계획](../season02/ENVIRONMENT.md)

시즌 1(게임 3종)의 모델 실행 환경을 한곳에 모은 문서입니다. 모델별 설정은 아래 표와 각 [모델 정보](./00_model_info/README.md) 파일의 「실행 환경」 절에 있습니다.

## 서버

| 항목 | 내용 |
|---|---|
| CPU · GPU | AMD Ryzen AI MAX+ 392 (Strix Halo, 12코어 24스레드) · Radeon 8060S(gfx1151, 내장) |
| 메모리 | 64GB 통합 메모리 |
| OS · 커널 | Ubuntu 26.04 LTS · Linux 7.0.0-38-generic (대회가 돌던 2026-10-17~18 부팅 기록으로 확인한 값) |
| 모델 실행 기간 | 2026-10-17 ~ 18 (3개 시험 9라운드를 이어서 실행. 채점·분석은 그 뒤 12월까지 이어짐) |

## 엔진 · 서버

- **엔진**: llama.cpp **b11701**(Vulkan 백엔드). 모델 15종 가운데 `mel` 만 **b11539** 로 실행했다. b11701 에서는 llama.cpp PR #30584 때문에 Mellum 의 일부 연산이 GPU 대신 CPU 로 넘어가 생성이 4.7배 느려지기 때문이다(근거는 [01 테트리스 README 4절](./01_tetris_game_test/README.md#4-실행-환경)과 [mel.md](./00_model_info/mel.md)). 시험이 끝나면 엔진을 b11701 로 되돌렸다.
- **서버 방식**: llama-server router 모드(`--models-max 1`: 모델 한 번에 하나). 요청의 `model` 값(= 모델 약어)으로 모델을 교체하고, 교체에는 대체로 17~30초가 걸린다.
- **공통 프리셋**: `n-gpu-layers = 999` · `flash-attn = on` · `jinja = true` · `c = 65536` · `load-mode = none`. 모델 섹션이 같은 키를 쓰면 그 값이 우선한다. 문맥(`c`)은 65,536 토큰이고 Qwen2.5 계열 3종(`c7`·`c7r`·`c1`)만 32,768 토큰이다.
- **샘플링**: 에이전트가 따로 지정하지 않고, 서버 프리셋에 적힌 값을 그대로 쓴다(모델별 값은 아래 표와 각 모델 정보). 프리셋에 적히지 않은 값은 서버·모델 기본값이다.
- 모델 프리셋은 10월 17일 대회 시작 이후 이 15종에 대해 바뀐 적이 없다(서버 설정 백업과 대조해 확인).

## 에이전트

- **도구**: opencode **v1.18.35** — `opencode run --auto --pure -m halo/<약어>`. `--pure` 는 외부 플러그인 없이 실행한다는 뜻이다. 모델마다 새 세션으로 시작한다.
- **한도**: 모델 문맥 한도 65,536 토큰(Qwen2.5 계열 3종은 32,768), **1회 응답 출력 상한 16,384 토큰**.
- **권한**: 파일 쓰기와 셸 실행은 허용. 웹 가져오기는 01·02 에서 거부, 03 에서 허용.
- **샌드박스**: bubblewrap 으로 디스크를 읽기 전용으로 두고, 각 모델은 자기 폴더와 일회용 임시 홈에만 쓸 수 있다.

## 시험별 시간 제한

| 시험 | 시간 제한 |
|---|---|
| 01 테트리스 | 모델당 1회 최대 60분 |
| 02 드래곤플라이트 | 모델당 라운드당 최대 60분 |
| 03 디펜스 | 모델당 라운드당 **15분**(마감 시 강제 종료, 그 순간의 결과물로 평가) |

시험별 조건 전체는 [시즌 1 README](./README.md)의 「규칙」에 있다.

## 스페셜전 설정 (순위 밖 참고 기록)

시즌 1 이 끝난 뒤 Qwen4 35B-A3B Q4_K_M(약어 `qwen4q4`) 한 모델만 한도를 푼 조건으로 같은 3게임 × 3라운드를 다시 만들었다. 지시문·엔진·에이전트는 같고 아래 값만 다르다. 결과와 해석은 [스페셜전](./special/README.md) 에 있다.

| 항목 | 시즌 1 공식 | 스페셜전 |
|---|---|---|
| 모델 문맥 | 65,536 토큰 | 131,072 토큰 |
| 1회 응답 출력 상한 | 16,384 토큰 | 설정 65,536 토큰, **실제 적용 32,000 토큰** (opencode 는 설정 값·환경변수 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX`·32,000 중 가장 작은 값을 요청에 싣는데, 실행 환경에 그 변수가 없어 32,000 으로 눌렸다) |
| 시간 제한 | 테트리스 60분 · 드래곤플라이트 60분 · 디펜스 15분 | 테트리스 120분 · 드래곤플라이트 120분 · 디펜스 30분 |
| 엔진 · 에이전트 | llama.cpp b13004 · opencode v1.18.35 (`-m halo/qwen4q4`) | 같음 (`-m halo/qwen4q4sp`: 문맥만 다른 같은 모델 프리셋) |
| 에이전트 메모리 | 상한 없음 | 에이전트 프로세스에 경고선 10GB · 한도 16GB, 스왑 2GB 상한 |

## 모델별 환경

엔진 빌드·GGUF 파일 이름·양자화·문맥·특수 플래그·샘플링을 모델별로 모은 표다. 파일 이름은 모델 저장소의 이름 그대로이고 경로는 적지 않았다.

| 모델 | 엔진 | GGUF 파일 | 양자화 | 문맥 | 가속·특수 설정 | 샘플링 |
|---|---|---|---|---:|---|---|
| [`cn`](./00_model_info/cn.md) | b11701 | `Qwen_Qwen3-Coder-Next-Q4_K_M.gguf` | Q4_K_M | 65,536 | - | 지정 없음 |
| [`q36`](./00_model_info/q36.md) | b11701 | `Qwen3.6-35B-A3B-UD-Q6_K.gguf` | UD-Q6_K | 65,536 | MTP · 생각 끔 | 지정 없음 |
| [`orn`](./00_model_info/orn.md) | b11701 | `Ornith-1.5-35B-Q6_K.gguf` | Q6_K | 65,536 | MTP · 생각 끔 | temp 0.6 / top-p 0.95 / top-k 20 |
| [`mg`](./00_model_info/mg.md) | b11701 | `Muse-Glimmer-30B-KQuant-Dynamic-Q4_K_XL.gguf` | KQuant-Dynamic Q4_K_XL | 65,536 | DFlash 초안 · 생각 강도 low(에이전트 요청) | 지정 없음 |
| [`fn`](./00_model_info/fn.md) | b11701 | `Qwen3.8-Flash-Next-GSQ-RCO-IQ1_M-00001-of-00002.gguf` | IQ1_M(유효 1.89bit) | 65,536 | 생각 끔 · load-mode mmap · 큰 텐서 CPU 배치 | temp 0.7 / top-p 0.8 / top-k 20 / min-p 0 / presence-penalty 1.5 |
| [`ff`](./00_model_info/ff.md) | b11701 | `Qwen3.8-Flash-Next-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf` | IQ3_XXS | 65,536 | 생각 끔 · load-mode mmap · 큰 텐서 CPU 배치 | temp 0.7 / top-p 0.8 / top-k 20 / min-p 0 / presence-penalty 1.5 |
| [`mel`](./00_model_info/mel.md) | b11539 | `Mellum2.1-12B-A2.5B-Thinking-Q8_0.gguf` | Q8_0 | 65,536 | - | temp 0.6 / top-p 0.95 / top-k 20 |
| [`q38`](./00_model_info/q38.md) | b11701 | `Qwen3.8-27B-UD-Q6_K.gguf` | UD-Q6_K | 65,536 | MTP · 생각 끔 | 지정 없음 |
| [`aw`](./00_model_info/aw.md) | b11701 | `Qwen-AgentWorld-35B-A3B-UD-Q6_K.gguf` | UD-Q6_K | 65,536 | - | 지정 없음 |
| [`c7`](./00_model_info/c7.md) | b11701 | `qwen2.5-coder-7b-q8_0.gguf` | Q8_0 | 32,768 | - | 지정 없음 |
| [`c7r`](./00_model_info/c7r.md) | b11701 | `qwen2.5-coder-7b-q8_0.gguf` | Q8_0 (+LoRA 어댑터) | 32,768 | LoRA | 지정 없음 |
| [`c1`](./00_model_info/c1.md) | b11701 | `qwen2.5-coder-1.5b-f16.gguf` | F16 | 32,768 | - | 지정 없음 |
| [`bolt`](./00_model_info/bolt.md) | b11701 | `NVIDIA-Nemotron-3.5-Bolt-74B-A9B-24GB.gguf` | 공식 2비트 QAT(IQ2) | 65,536 | DFlash 초안 · mmproj · 생각 끔 · KV 캐시 q8_0 | temp 1.0 / top-p 0.95 |
| [`lfm`](./00_model_info/lfm.md) | b11701 | `LFM2.5-24B-A2B-Q8_0.gguf` | Q8_0 | 65,536 | - | temp 0.1 / top-k 50 / repeat-penalty 1.05 |
| [`mcv`](./00_model_info/mcv.md) | b11701 | `MiniCPM-V-4_7-35B-A3B-Q6_K.gguf` | Q6_K | 65,536 | DSpark 초안 · mmproj · 생각 끔 | temp 0.7 / top-p 0.95 / top-k 100 / min-p 0 |

## 참고 · 한계

- 값은 서버 프리셋과 대회 실행 스크립트 기록에서 정리했다.
- GPU 공유 메모리(GTT) 상한은 10월 문서에 56GiB 로 적었는데, 현재 서버가 보고하는 상한은 약 59GiB 이다. 차이의 원인은 확인하지 못했다.
- 12월에 추가로 참가한 모델 중에는 엔진 빌드가 다른 것이 있다. 그 결과를 공개할 때 이 문서에 함께 적는다.
