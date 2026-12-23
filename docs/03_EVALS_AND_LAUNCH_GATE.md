# 03 · Evals, Evidence Matrix, Rubric Self-Audit & Demo Checklist (Track 01 · AI PM)

> **`v48` update (Dec 23):** 164/164 tests, 15/15 coach turns and 45/45 agent cases pass. Added fact memory, a planning agent with visible steps, live weather, air quality and Wikipedia lookups, on-phone photo reading and support for a recorded Sarvam voice. Where older text below says photo reading or internet answers are stubbed, this update replaces it. See [06_AGENT_ARCHITECTURE.md](06_AGENT_ARCHITECTURE.md). Physical-phone testing is still pending.

> **Honesty Rule (`v41` reconciled):** Never present Node unit tests, simulated fixtures, or desktop warm-cache smoke checks as physical-phone, cold-install, offline-voice, or live-cloud validation. No fabricated scores or user counts.

## 1. Evidence Matrix (Measured Node vs. Observed Desktop vs. Mocked vs. Missing)

| Capability | Measured in Node (`v41`) | Observed in Desktop Browser | Mocked / Simulated | Missing / Unverified |
| :--- | :--- | :--- | :--- | :--- |
| **Core logic, 6-pillar alignment, historical recall, guardrails** | `node --test BWellnessCoach/tests/*.test.mjs`: **130/130 passing** (`0` failed); `eval/run-eval.mjs`: **15/15 turns**, ~0.51 ms avg local latency, reload persistence `true`. | **v40-in-progress incognito:** fictional `72 bpm` self-report saved; *"What heart rate did I log?"* recalled `72` (`user-entered` + caveat); *"What is my heart rate?"* stayed `unavailable-hardware`. **v41 incognito:** Stress + fictional Health & Screen notes yielded **1/6** in **both** Daily Brief and Audio Rituals with Environment still *"no entry"*. | Mock `localStorage` in Node tests. | Physical iPhone Safari & Android Chrome persistence across OS memory pressure. |
| **Offline continuity & Service Worker** | `sw.test.mjs` passes for both builds; `v41` archive audit confirms `b-wellness-coach-v41`, 26/26 precached assets, `missingAssets: []`, zero startup `/api/sarvam/status` probes. | **v40-in-progress desktop warm-cache DevTools Offline:** reloaded page (`44` requests, `0 B` transferred; one `coach.mjs` network fetch failed while cached page worked), both current-unavailable and historical recall worked offline. **Desktop warm-cache only — NOT cold install, phone, or 15-turn proof.** | Simulate Offline toggle in Node/UI. | Physical phone true OS Airplane Mode reload on CA-trusted HTTPS. |
| **Responsive UI & Voice UX** | `formatForSpeech` (`0/6` → `0 of 6`), `SpeechController` active audio provenance (`Aditi` vs idle browser voice), and Owners Circle blank-input validation pass in Node. | **v41 desktop incognito:** Aditi eye-break identified active prerecorded static MP3 with browser voice idle, played, and Cancel logged nothing; Read Aloud identified browser-reported `Rishi` and spoke *"one of six pillars."* **Desktop only — NOT phone, live backend, or 15-turn proof.** (Prior `v38`/`v39` 400px checks verified layout reflow.) | Browser `SpeechRecognition`/`speechSynthesis` mocked in unit tests. | Physical phone EN/HI/Hinglish STT, real offline neural STT (`whisper-tiny`) & consistent offline TTS, iOS audio focus. |
| **Camera opt-in, Sound check & Poster OCR** | `CameraFrameController` & `RelativeSoundController` mock tests verify default-off, denial/pending/late-grant cleanup, volatile local frame discard, and prompt-injection text guard. | Visual inspection of camera/sound controls on desktop (no live mic/camera permission granted in automated runs). | Mocked `MediaStream`, 2D canvas, Web Audio, and `camera-ocr-stub` text fixtures. | Physical phone rear camera permission flow + real uninstalled/untested OCR (`Tesseract.js` proposal). |
| **Selective cloud routing & `< ₹1` cost** | Cost ledger & fail-closed adapter tests (`geminiTts.test.mjs`, `sarvamAdapter.test.mjs`, `firebaseAiTts.test.mjs`) pass. | Static preview verified zero live cloud calls and honest unavailable labels. | `[STUB: Simulated Cloud]` + fake HTTP transports (`$0.000048` simulated). | **Zero live cloud API calls executed**; live-internet turn & real `< ₹1` session cost unmeasured. |

## 2. Submission Rules Distinction (Online Email vs. On-Site Handbook)
- **Online-Round Email (Dec 21):** Requests submitting a solution with a short demo by **end of day Wednesday, Dec 23**. Exact timezone/cutoff hour, online-specific scoring rubric, and post-form artifact fields remain **unconfirmed** (the initial review link requests personal details and has not been submitted).
- **On-Site Builder Handbook (`growthx.club/docs/visionhack-builder-handbook`):** Specifies Track 01 physical-phone demo (laptop demo does not count), ~15-turn script (network off/on, memory/unknowns, private fact, live-internet question, poster instruction, `< ₹1` cost log), private/internal GitLab, sanitized one-command README, build link, and Loom. **Do not assume on-site artifact mechanics are identical to the online round.**

## 3. AI PM Rubric Self-Audit (Aspiration Only — No Fabricated L1–L5 Scores)
| Rubric Factor (Handbook Weight) | What Is Evidenced Today (`v41`) | Open Gaps to Reach L5 Bar |
| :--- | :--- | :--- |
| **Customer Problem / JTBD (4×)** | Eyewear-grounded 6-pillar JTBD, explicit no-display / no-biometric boundaries, honest unknowns. | No field user interviews or real-user retention evidence. |
| **Agent Spec / Autonomy (4×)** | Clear local-first routing table, fail-closed consent gates, historical-vs-current separation, track-cleanup safety. | On-phone neural voice/OCR/router not installed; regex PII redaction is best-effort only. |
| **Evals / Launch Judgment (4×)** | `130/130` unit/regression tests, `15/15` Node eval, desktop warm-cache smoke, honest **NO-SHIP** gate for full official claim. | Physical phone evals, cold-start offline test, real EN/HI/Hinglish WER, and real poster OCR eval missing. |
| **Business Outcome / Unit Economics (4×)** | On-device-first cost model (`04_UNIT_ECONOMICS.md`) + `ARCHITECTURE_1M.md` capacity model; `$0.00` static spend. | Zero measured live-API token spend; no real conversion/retention data. |
| **Live Prototype / JTBD (2×)** | Clean audited `v41` static bundle (`395 KB` ZIP, 28 files, zero secrets/probes), 6-pillar UX, desktop incognito `v41` check of aligned `1/6` counts, active Aditi provenance, and natural `"one of six pillars"` speech. | Desktop only so far — NOT physical phone, live backend, or 15-turn proof; real physical-phone demo & live-internet turn still required for official Track 01. |
| **Vision / Roadmap / Influence (2×)** | Bounded 3-phase roadmap (`05_VISION_AND_ROADMAP.md`) + reconciled read-only OCR/STT proposal. | Requires explicit approvals for package installs, physical phone run, and hosting/cloud authorization. |

## 4. Current Launch Judgment: **NO-SHIP FOR FULL OFFICIAL TRACK 01 CLAIM (READY FOR LOCAL / STATIC PROTOTYPE REVIEW)**
- **P0 Blockers Remaining:** (1) Physical phone execution on CA-trusted HTTPS; (2) real offline voice model (EN/HI/Hinglish); (3) real offline poster OCR wired to the existing prompt-injection guard; (4) one authorized live-internet selective cloud turn with measured `< ₹1` cost.

## 5. Concise Demo & Rehearsal Checklist (Honest Scope)
1. **Local / Static Desktop Rehearsal (Ready Today):**
   - Hard-reload `v41` static preview → verify 0 console errors (no `/api/sarvam/status` 404).
   - Check Daily Brief (`0/6`) and 6-Pillar Audio Rituals (`0/6`) match; log 1 fictional Stress note → verify **both** update to `1/6`.
   - Click Read Aloud → verify spoken `"0 of 6"` / `"1 of 6"` (visual stays `0/6` / `1/6`).
   - Play prerecorded Aditi eye-break → verify `#voice-chip` shows active Aditi provenance (`browser voice idle`), then Cancel → verify clean stop & revert.
   - Ask *"What is my heart rate?"* (`unavailable-hardware`) → log fictional `72 bpm` → ask *"What is my heart rate?"* (still `unavailable-hardware`) → ask *"What heart rate did I log?"* (recalls `72` + timestamp + `user-entered` + caveat).
   - Switch DevTools Offline (warm cache) → reload & repeat recall; test prompt-injection fixture (`BLOCKED_PROMPT_INJECTION`); inspect `$0.00` cost log and state honestly that OCR & live cloud are stubbed.
2. **Before Any Official Track 01 Physical-Phone Submission (Requires Approvals):**
   - Authorize & verify `v41` (or OCR/voice-enabled build) on CA-trusted HTTPS on a physical iPhone/Android.
   - Execute real Airplane Mode reload, real rear-camera capture, real mic EN/HI/Hinglish test, and 1 authorized live-internet turn.
