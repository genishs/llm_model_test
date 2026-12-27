# 시즌 3 — 모델 정보

[← 시즌 3](../README.md) · [시즌 3 실행 환경](../ENVIRONMENT.md)

시즌 3 「짭이월드」 참가 모델 15종 모두의 정보입니다. 「참가」 칸은 이 대회의 앞선 시즌에 나온 모델인지 알려 줍니다. 약어를 누르면 제원과 시즌 3 실행 환경을 볼 수 있습니다. 앞선 시즌에 나온 모델은 그때의 기록으로도 갈 수 있습니다.

| 약어 | 참가 | 풀네임 | 만든 곳 | 파라미터(전체 / 활성) | 양자화 |
|---|---|---|---|---|---|
| [`qwen4q4`](./qwen4q4.md) | 앞선 시즌 참가 · 시즌 1·2 | Qwen4-35B-A3B (Q4_K_M) | Alibaba Qwen (2026-12) | 35B / 3B (MoE) + n-그램 임베딩 20B | Q4_K_M |
| [`orn`](./orn.md) | 앞선 시즌 참가 · 시즌 1·2 | Ornith-1.5-35B-A3B | ornith-ai (2026-08) | 35B / 3B (MoE) | Q6_K |
| [`ff`](./ff.md) | 앞선 시즌 참가 · 시즌 1·2 | Qwen3.8-Flash-Next GSQ-RCO (IQ3_XXS, 전문가 전부 유지) | Qwen(원본) / ISTA-DASLab(압축) | 125B / 6B (MoE, 전문가 512개) + n-gram 임베딩 51B | IQ3_XXS |
| [`g31`](./g31.md) | 앞선 시즌 참가 · 시즌 1·2 | Gemma 4 31B it | Google (2026-03) | 31B / 31B (dense) | Q8_0 |
| [`q38`](./q38.md) | 앞선 시즌 참가 · 시즌 1·2 | Qwen3.8-27B | Qwen (GGUF 변환: unsloth) | 27B / 27B (dense) | UD-Q6_K |
| [`mcv`](./mcv.md) | 앞선 시즌 참가 · 시즌 1·2 | MiniCPM-V 4.7 35B-A3B | OpenBMB (2026-10) | 35B / 3B (MoE) | Q6_K |
| [`nmc`](./nmc.md) | 앞선 시즌 참가 · 시즌 2 | North Mini Code 1.0 (Q8_0) | Cohere (Cohere Labs) | 30B / 3B (MoE) | Q8_0 |
| [`aw`](./aw.md) | 앞선 시즌 참가 · 시즌 1·2 | Qwen-AgentWorld-35B-A3B | Alibaba Qwen (2026-06) | 35B / 3B (MoE) | UD-Q6_K |
| [`g26`](./g26.md) | 앞선 시즌 참가 · 시즌 1·2 | Gemma 4 26B-A4B it | Google (2026-03) | 26B / 4B (MoE) | Q4_0 (QAT) |
| [`mg`](./mg.md) | 앞선 시즌 참가 · 시즌 1·2 | Muse Glimmer 30B | Meta (2026-08) | 30B / 30B (dense) | KQuant-Dynamic Q4_K_XL |
| [`cn`](./cn.md) | 앞선 시즌 참가 · 시즌 1·2 | Qwen3-Coder-Next 80B-A3B | Alibaba Qwen (2026-01) | 80B / 3B (MoE) | Q4_K_M |
| [`orn122`](./orn122.md) | 앞선 시즌 참가 · 시즌 1·2 | Ornith-1.5-122B | ornith-ai (2026-10) | 125B (MoE, 활성 수는 모델 카드에 없음) | UD-IQ3_XXS |
| [`mg15`](./mg15.md) | 앞선 시즌 참가 · 시즌 2 | Muse Glimmer 1.5 30B (INT4-Q4_K) | Meta | 약 30B (dense) | INT4-Q4_K |
| [`nc3`](./nc3.md) | 앞선 시즌 참가 · 시즌 2 | Nemotron-Labs Cascade-3-30B-A3B (Q8_0) | NVIDIA | 30B / 3B (MoE) | Q8_0 |
| [`m5n`](./m5n.md) | 시즌 3 첫 참가 | Mistral 5 Nano 95B-A7B Preview | Mistral AI | 95.2B / 6.7B | MXFP4 |
