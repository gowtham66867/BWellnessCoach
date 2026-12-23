# 04 · Business Outcome & Unit Economics (Track 01 · AI PM)

> **`v48` update (Dec 23):** the current build answers its live questions with free public services, so the scripted conversation costs ₹0.00. The paid-model figures below remain estimates.

> **Evidence Label (`v41` reconciled):** All live-API cost figures below are **design-model estimates** based on published pricing rates (checked Dec 21, 2026); **zero live cloud API calls have been billed or measured** in this prototype. The current static Spark build (`b-wellness-prototype-spark-v41-review.zip`) runs at **₹0.00 / $0.00** (simulated stub shows `$0.000048` illustrative ledger math only).

## 1. Track 01 Cost Target: `< ₹1` per 15-Turn Session
*Assumption: USD/INR ≈ ₹85 (illustrative).*

| Routing Architecture | 15-Turn Split | Estimated Cost / 15-Turn Session | Meets `< ₹1` Target? |
| :--- | :--- | :--- | :--- |
| **Current Local-First Prototype (`v41` static Spark)** | 15 local turns / 0 live cloud calls | **₹0.00 actual** *(simulated stub only; does NOT satisfy live-internet turn)* | N/A (stubbed cloud) |
| **Target Track 01 Hybrid (90% Local + 10% Selective Cloud)** | 13–14 local turns (₹0.00) + 1–2 selective cloud turns (e.g., 1 live-internet text query + optional 1 short TTS reply, ~1.5k input / 300 output text tokens) | **~₹0.05 – ₹0.35** (illustrative low-cost flash text model + local/cached TTS) | **Design target only — requires live measurement** |
| **Naive 100% Cloud-Routed Voice Assistant (Baseline Comparison)** | 15 cloud STT + 15 cloud LLM + 15 cloud TTS turns | **~₹4.00 – ₹12.00+** per 15-turn session | **No (4×–12× over target)** |

## 2. Why On-Phone-First Drives Lenskart Business Viability
- At **1,000,000 MAU / 250,000 DAU** (12 turns/day = 3M turns/day; see [ARCHITECTURE_1M.md](../ARCHITECTURE_1M.md) — design target, not measured capacity), routing 90% of routine turns (memory recall, historical note lookup, 6-pillar check-ins, 20-20-20 optical breaks, honest-unknown refusals) on-device cuts variable cloud inference & TTS spend by **~85–90%** while simultaneously solving offline continuity and user privacy.
- **Zero-Charge Prototype Reality:** Firebase Hosting Spark (`b-wellness-prototype`) enforces hard `$0` static hosting with no linked billing. Adding a live public cloud proxy requires either Firebase Blaze (billing-linked) or a no-card edge proxy (e.g., Cloudflare Workers Free Plan, `100k req/day`) with shared-credit abuse risk (e.g., Sarvam prepaid cap returning `402`).

## 3. Measurement Prerequisites Before Claiming `< ₹1` Compliance
1. Explicit user authorization for one live-internet selective cloud route (no billing surprises).
2. Capture actual input/output token counts and latency across a real 15-turn physical-phone session.
3. Verify private facts remain strictly on-device (`0` cloud calls on private turns) and total live session spend stays `< ₹1`.
