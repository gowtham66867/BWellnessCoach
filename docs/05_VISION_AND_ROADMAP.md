# 05 · Vision, Roadmap & Governance (Track 01 · AI PM)

> **`v48` update (Dec 23):** 164/164 tests, 15/15 coach turns and 45/45 agent cases pass. Added fact memory, a planning agent with visible steps, live weather, air quality and Wikipedia lookups, on-phone photo reading and support for a recorded Sarvam voice. Where older text below says photo reading or internet answers are stubbed, this update replaces it. See [06_AGENT_ARCHITECTURE.md](06_AGENT_ARCHITECTURE.md). Physical-phone testing is still pending.

> **Evidence Label (`v41` reconciled):** Distinguishes **Phase 1 (Implemented & Node-tested in `v41`)** from **Phase 2 / Phase 3 (Uninstalled / Unverified / Forward-looking)**. Nothing in Phase 2 or Phase 3 is implemented or verified today.

## Phase 1 — Verified Local-First Foundation (Current `v41` Prototype)
- **Implemented & unit-tested (`130/130` tests, `15/15` Node eval, audited `v41` static archive):**
  - Bright optical-fitness phone companion UI (`b-wellness-coach-v41`), aligned 6-core-pillar Daily Brief & Audio Rituals (preserving 3 legacy supporting categories without remapping provenance).
  - Explicit provenance, honest `unavailable-hardware` refusals, and offline **historical self-report recall** (value + timestamp + provenance + current-unavailable caveat).
  - Six-pillar user-controlled flows: food-photo-to-manual-review, itemized meal check-in, optional user-entered cooking oil (used vs. consumed), optional supplement/protein-shake label tracker, optional self-reported eating/sleep windows, 3D stretch guide + manual sRPE, subjective stress check-in + stoppable audio, offline Owners Circle concept (blank-input guarded), dated external AQI/water notes, and opt-in local relative sound indicator (pending/late-grant track cleanup).
  - Opt-in phone camera preview + **one-shot local frame capture/discard** (volatile canvas memory only), best-effort PII redaction, prompt-injection text guard, prerecorded Fola/Aditi clips, natural spoken counts (`0 of 6`), active audio provenance badge, and zero startup `/api/*` probes on static build.
- **Explicitly Unverified / Stubbed:** Physical phone execution, cold-install offline test, real camera OCR, on-phone neural STT/LLM/TTS, and live-internet selective cloud routing.

## Phase 2 — Track 01 Core Completion (Prioritized, Requires Specific Approvals)
1. **P0 · Real Offline Poster OCR (Reconciled Read-Only Proposal — Uninstalled & Untested):**
   - Pinned candidate: `tesseract.js@6.0.1` + `tesseract.js-core@6.0.0` (Apache-2.0) + `tessdata_fast` (`eng.traineddata.gz` ~4.0 MB, `hin.traineddata.gz` ~1.1 MB; Apache-2.0, LSTM `OEM=1` only; `gzip: true` default).
   - Tagged `v6.0.1` `api.md` requires `corePath` as a **directory** containing `tesseract-core.wasm.js` and `tesseract-core-simd.wasm.js` (strongly discouraging a single fixed JS file; `wasm-feature-detect` picks SIMD vs. non-SIMD at runtime).
   - Transitive deps/licenses (`bmp-js`, `idb-keyval`, `is-url`, `wasm-feature-detect`, `zlibjs`, compiled Leptonica/Emscripten) and exact unpacked/SW-precache byte totals (estimated ~10–15 MB full core package unpacked, ~2.5–2.7 MB per single `.wasm` binary + ~5.1 MB compressed EN+HI models, exact `6.0.0` tarball manifest **unverified without download**) must be confirmed upon approval.
   - **Honest status:** This uninstalled, untested proposal does **not** yet close the camera requirement; physical-phone tests are still needed for SW cache quota, cold-start latency, EN/HI/Hinglish poster accuracy, and end-to-end prompt-injection blocking on real OCR output.
2. **P0 · Real Offline Multilingual Voice (Requires Approval & Physical-Phone Measurement):**
   - Evaluate `Transformers.js` + `Xenova/whisper-tiny` (Apache-2.0; verify exact quantized ONNX + runtime asset totals before download) for EN/HI/Hinglish STT, plus an offline TTS candidate (e.g., Piper WASM; verify per-voice license & RAM budget on iOS Safari). Note MDN shows `SpeechRecognition.processLocally=true` lacks mobile browser support.
3. **P0 · One Authorized Live-Internet Selective Cloud Route:**
   - Enable 1–2 non-private live-internet turns via an approved `$0`/budget-capped route and measure real `< ₹1` 15-turn session cost on a physical phone.
4. **P0 · Physical Phone Validation:**
   - Authorize static Hosting update (or trusted HTTPS preview) and execute `DEVICE_TEST_CHECKLIST.md` on iPhone Safari & Android Chrome (true Airplane Mode, rear camera, audio focus, EN/HI/Hinglish voice).

## Phase 3 — B by Lenskart Production & Ecosystem Expansion (Post-Hackathon)
- **B Glasses Hardware Bridge:** Native iOS/Android companion bridging real Bluetooth temple gestures, open-ear audio routing, and low-power camera capture via B SDK.
- **Consent-First Wearable Integrations:** Opt-in Apple HealthKit / Google Health Connect read-only import for exercise/sleep with explicit provenance (never claiming B glasses sense vitals).
- **Governance & Compliance:** Paid-tier Vertex AI (India region, zero training on user data), DPDP Act 2023 export/deletion controls, and independent security/privacy audit.
