# B Wellness Coach (Track 01) — 1-Million-User Target Architecture & Scale Plan

> **Honesty Boundary (Design Target vs. Measured Capacity):**
> - **Measured Locally:** Single-node Node.js `server.mjs` unit/regression tests (rate limiting, concurrency bulkhead, timeouts, payload/content-type validation, `/healthz`, `/readyz`, and 15-turn in-process evaluation at `~0.5ms` local turn latency).
> - **NOT Measured / NOT Validated:** No multi-user load test, live Gemini API call, distributed Redis test, or 1M-user traffic simulation has been run. Everything below is a **target production architecture** and **back-of-the-envelope capacity/cost model**.

---

## 1. Workload Assumptions (1,000,000 MAU Target)

| Parameter | Design Assumption | Rationale |
| --- | --- | --- |
| Monthly Active Users (MAU) | **1,000,000** | Lenskart B eyewear companion scale target |
| Daily Active Users (DAU) | **250,000** (25% DAU/MAU) | Typical daily-habit consumer wellness engagement |
| Coaching turns / DAU / day | **12 turns** | Morning check-in, meals, eye breaks, evening wind-down |
| Total turns / day | **3,000,000 turns/day** | ~34.7 avg turns/sec |
| On-device local-first share | **90%** (2,700,000/day) | Track 01 core principle: 6-pillar logs, eye breaks, recall, honest unknowns run locally at `$0.00` |
| Opt-in cloud synthesis / TTS share | **10%** (300,000/day) | Weekly plans, complex synthesis, optional Gemini TTS |
| Peak diurnal multiplier (India 7–10 AM, 7–10 PM IST) | **5× average** | ~17.4 peak cloud RPS; ~175 peak static/sync RPS |

---

## 2. Target Production Architecture (India-First, Local-First)

1. **Client & Edge (Global CDN — Cloud CDN / Cloudflare):**
   - Static PWA shell + prerecorded/common audio clips cached at Indian edge PoPs (`Mumbai`, `Delhi`, `Bengaluru`, `Chennai`).
   - On-device `IndexedDB` / encrypted SQLite (in native iOS/Android shell) holds primary wellness memory; works offline with zero server dependency.
2. **Edge WAF & Distributed Rate Limiting:**
   - Edge DDoS + per-device/per-IP sliding-window rate limits backed by **Redis / Memorystore** (replaces single-node `BoundedRateLimiter` in `src/server/hardening.mjs`).
3. **Stateless API Tier (Cloud Run / GKE Autopilot — Active-Active `asia-south1` Mumbai + `asia-south2` Delhi):**
   - Autoscales on CPU + in-flight concurrency (preserving per-instance `ConcurrencyBulkhead` and `AbortController` upstream timeouts).
   - Endpoints: `POST /api/v1/synthesize`, `POST /api/v1/tts`, `POST /api/v1/sync` (opt-in encrypted delta sync), `GET /healthz`, `GET /readyz`.
   - Zero API keys in clients; secrets managed via **GCP Secret Manager** + Workload Identity.
4. **LLM & Voice Tier (Paid Tier / Vertex AI in India Region):**
   - **Must use Paid Tier / Vertex AI** (not Google AI Studio Free Tier) so user prompts/audio are never used for model training.
   - **Audio Cache (Redis + GCS):** Cache synthesized WAV/Opus clips for common nonpersonal cues (20-20-20 breaks, greetings) by `(phraseHash, voiceName, lang)` to cut TTS spend by 60–80%.
5. **Opt-In Data Store (Cloud SQL Postgres / Spanner in `asia-south1`):**
   - Stores opt-in synced wellness entries only (never raw mic audio, never unredacted bystander camera frames).
   - Envelope encryption (CMEK via Cloud KMS) + strict DPDP Act 2023 deletion/export workflows.
6. **Async Pipeline (Pub/Sub + BigQuery):**
   - Non-PII operational telemetry (route, latency bucket, error code, estimated token cost) streamed asynchronously for cost/SLO dashboards.

---

## 3. Illustrative Monthly Cost Model at 1M MAU (Design Estimate Only)

Assuming 300k cloud turns/day = **9M cloud turns/month** (split e.g. 6M text synthesis + 3M TTS turns after caching):

| Component | 90% Local-First (Track 01) | 100% Cloud-Routed (Comparison) |
| --- | --- | --- |
| CDN / Static PWA + Edge WAF | `~$150 – $400` | `~$150 – $400` |
| Stateless API Compute (Cloud Run/GKE) | `~$400 – $900` | `~$2,500 – $5,000` |
| Redis (rate limits + common TTS cache) | `~$250 – $500` | `~$500 – $1,000` |
| Postgres / Spanner (opt-in sync) | `~$500 – $1,200` | `~$1,500 – $3,000` |
| Gemini Text Synthesis (Paid Flash tier, ~400 in / 200 out tokens) | `~$1,000 – $2,200` | `~$10,000 – $22,000` |
| Gemini TTS (`gemini-3.8-flash-tts`, post-2027 standard rates, ~500 audio out tokens/turn) | `~$1,800 – $4,500` (with 50% cache hit) | `~$25,000 – $45,000` |
| **Estimated Total / Month** | **`~$4,100 – $9,700`** (`~$0.004 – $0.010 / MAU`) | **`~$39,650 – $76,400`** (`~$0.040 – $0.076 / MAU`) |

*Local-first routing reduces variable AI/TTS spend by ~85–90% while preserving offline continuity.*

---

## 4. SLOs, Observability & Staged Validation Plan

- **Target SLOs:** Local turn p95 `< 50 ms`; Cloud synthesis p95 `< 1,800 ms`; API availability `99.9%`; Zero unintended PII/key leaks in logs.
- **Observability:** OpenTelemetry traces (`X-Request-Id` propagation already implemented in `server.mjs`), Prometheus/Cloud Monitoring RED metrics (Rate, Errors, Duration), per-tenant token budget alarms, and circuit-breaker alerts when upstream Gemini error rate > 2%.
- **Staged Load & Chaos Validation (Not Yet Run):**
  1. Stage 1 (1k concurrent): k6 soak test against staging API + synthetic fault injection (upstream 429/504 -> verify clean `503`/`504` + client local fallback).
  2. Stage 2 (50k -> 250k DAU replay): 5× peak IST burst test verifying Cloud Run autoscaling, Redis rate-limiter accuracy, and zero memory growth.
  3. Stage 3 (Device matrix): Physical iPhone Safari + Android Chrome + B glasses BLE audio-routing and Airplane-Mode continuity drills.

---

## 5. Concrete Blockers to Production (Honest Checklist)

1. **Native Mobile / Glasses Bridge:** Browser PWAs cannot hold persistent background Bluetooth audio or wake-word sessions with B by Lenskart glasses; requires a native iOS/Android companion wrapper + glasses SDK.
2. **DPDP Act 2023 & Health Data Legal Review:** Formal consent ledger, India data residency, retention limits, and clinical non-diagnosis disclaimer review.
3. **Enterprise AI Contract:** Paid-tier / Vertex AI provisioning with zero-training data governance before any non-fictional user text or voice touches cloud endpoints.
4. **On-Device Model Verification:** Real-device benchmarking of on-device STT, TTS, and OCR (see recommended GitHub candidates) across budget Android phones (4 GB RAM) and iPhones in Hinglish/Hindi.
5. **Security & Load Verification:** External penetration test (prompt injection, auth/JWT, CSRF, IDOR) and full-scale k6 load test.
