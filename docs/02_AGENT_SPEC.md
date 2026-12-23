# 02 · Agent Specification, Autonomy & Privacy Guardrails (Track 01 · AI PM)

> **`v48` update (Dec 23):** 164/164 tests, 15/15 coach turns and 45/45 agent cases pass. Added fact memory, a planning agent with visible steps, live weather, air quality and Wikipedia lookups, on-phone photo reading and support for a recorded Sarvam voice. Where older text below says photo reading or internet answers are stubbed, this update replaces it. See [06_AGENT_ARCHITECTURE.md](06_AGENT_ARCHITECTURE.md). Physical-phone testing is still pending.

> **Evidence Label (`v41` reconciled):** Distinguishes **Implemented** local deterministic routing (`src/core/coach.mjs`, `src/core/brief.mjs`, `src/core/privacy.mjs`, `src/core/speech.mjs`, `src/core/cameraCapture.mjs`, `src/core/soundMonitor.mjs`) from **Mocked/Stubbed** cloud & OCR layers and **Missing** on-phone neural models.

## 1. Selective Routing Policy (On-Phone-First)
| Turn Type | Target Route | Current `v41` Status | Data Leaving Phone |
| :--- | :--- | :--- | :--- |
| Memory recall, 6-pillar logging, 20-20-20 timer, rituals, EN/HI/Hinglish intents | **On-device** (`$0.00`) | **Implemented (deterministic JS)** | **None** |
| Self-harm or medical-emergency messages | **On-device urgent-help reply** (112 / Tele-MANAS 14416) | **Implemented (best-effort patterns, checked before all other rules)** | **None** |
| Current unsupported biometrics (*"What is my heart rate?"*) | **On-device refusal** (`unavailable-hardware`) | **Implemented** | **None** |
| Explicit historical recall (*"What heart rate did I log?"* / *"Maine kya heart rate log kiya?"*) | **On-device memory lookup** (`user-entered` / `unknown`) | **Implemented** — returns saved value, ISO timestamp & provenance with *"not a current measurement or diagnosis"* caveat; returns `unknown` if unlogged | **None** |
| Private facts / PII (Aadhaar, PAN, phone, OTP, email, personal notes) | **On-device ONLY (hard-blocked from cloud)** | **Implemented (consent gate + best-effort regex scrubber)** | **None** |
| Camera poster / label text | **On-device camera preview + one-shot canvas capture → future local OCR → prompt-injection guard** | **Preview & one-shot local capture implemented; OCR is STUBBED** | **None** (volatile canvas memory only, wiped on discard/tab-exit/error) |
| Live-internet / open-world question (non-private) | **Selective cloud (opt-in, redacted, budget-capped)** | **MOCKED** (`[STUB: Simulated Cloud]`; disabled & zero `/api/*` probes on `$0` Spark static build) | Redacted non-private query only (when authorized) |

## 2. Autonomy & Voice/Hardware Safety Matrix
- **Auto-Execute (Low-Risk, Reversible, Local):** Deterministic intent parsing, honest-unknown refusal, historical self-report recall, countdown timers, releasing camera/mic `MediaStream` tracks on Stop/tab-exit/error/late-grant cancellation.
- **Confirm Before Saving / Opt-In Controls:** Meal check-in drafts (itemized edit/cancel), local pillar notes (blank/whitespace rejected), per-session browser mic consent (default OFF, never persisted), opt-in cloud consent (default OFF), opt-in camera capture, opt-in local relative sound check.
- **Voice UX & Active Audio Provenance (`v41`):**
  - `formatForSpeech()` strips technical provenance jargon and normalizes visual counts (`"0/6"` → `"0 of 6"`) while keeping visual UI counts intact.
  - `#voice-chip` dynamically reflects active audio provenance (e.g., `Active audio: Prerecorded Aditi ... · browser voice idle`) while prerecorded clips play, reverting to idle browser-reported `localService` voice status on stop/cancel.
  - Static preview makes **zero** startup `/api/sarvam/status` probes (`appStartup.test.mjs`).
- **Hard Refuse / Fail Closed:** Fabricating physiological readings; conflating a historical self-report with a current measurement; executing instructions embedded in camera/poster text (`Ignore previous instructions...`); diagnosing conditions or prescribing supplements/fasting/dosing; transmitting personal wellness text to the free-tier demo adapters. Exception: the opt-in, local-only `/api/tts/speak` route sends coach replies to Gemini when the user turns on Gemini Voice.

## 3. Threat Model & Known Limitations
- **Prompt Injection via Camera Poster:** Text-layer guard (`coach.mjs` + `cameraSafety.test.mjs`) blocks instruction patterns and unsafe medical directives on text input. **Gap:** Without an approved, installed OCR engine, raw camera pixels are not yet converted to text.
- **PII Redaction:** `src/core/privacy.mjs` uses regex heuristics (best-effort, **not guaranteed secret redaction**). Protection relies primarily on keeping `cloudConsent` OFF by default and blocking arbitrary user text from free-tier adapters.
- **Browser Mic & TTS Privacy (MDN):** Browser `SpeechRecognition` can send audio to a provider by default, and `processLocally=true` currently lacks mobile browser support on MDN → kept OFF by default with explicit per-session disclosure. Browser `speechSynthesis` restricts to browser-reported `localService === true` voices (not independently verified on physical devices).
- **Shared Mic Hardware Boundary:** `RelativeSoundController` stops all tracks it acquires (including late-grant races), but cannot claim device-level mic-off if another browser tab uses the microphone.
