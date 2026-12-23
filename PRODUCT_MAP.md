# B Wellness Coach — Six-Pillar Product Map (Grounded in Wellness Atlas)
Aayu's current app categories are Focus & Breath, Food & Fuel, Exercise, Health Notes, Sleep, and Screen & Eyes.
These differ from the Atlas themes below; they are not equivalent taxonomies. This Atlas-oriented map is a reference, not a claim that all Atlas themes are implemented.


Grounded in the six themes (**Food, Exercise, Sleep, Stress, Belongingness, and Environment**) discussed as "Wellness Atlas":

> **Hardware & Stand-In Boundary:** B by Lenskart glasses provide **camera, microphones, and speakers only** — **no display** and **no physiological sensors**. The phone UI is a **stand-in** companion view, not a glasses display.

## Audit of Current Prototype vs. Wellness Atlas Themes
- **Currently Implemented (Local-First):**
  - **Food:** Basic text/voice meal log (`food`), `camera-ocr-stub` label safety guard, and **Local Meal Check-In** (enter, edit/cancel, confirm foods + rough portion, modest optional next step).
  - **Exercise:** Text/voice movement log (`exercise`).
  - **Sleep:** Self-reported sleep duration/notes (`sleep`); no sleep stages, no overnight glasses wear claims.
  - **Stress (partial via Focus & Health Notes):** 25-min focus/breathing prompt (`focus`) and self-reported mood/stress notes (`health`).
  - **Environment (partial via Screen & Eyes):** 20-second eye-break countdown (`screen`, `app-timer` provenance) + screen-break tip.
  - **Belongingness:** **Not yet implemented** (future pillar).

---

## Six-Pillar Product Map

| Wellness Atlas Theme | Status | User Job | Explicit Inputs | Output / Next Action | Unknowns (Never Fabricated) | Consent & Provenance | Validation |
| --- | --- | --- | --- | --- | :--- | :--- | :--- |
| **1. Food** | **Implemented** (Local Meal Check-In + `camera-ocr-stub`) | Quickly log what I ate with rough portions and get a gentle, non-judgmental next step | User-typed/voice food items, meal label, rough portion (`light`/`moderate`/`heavy`/`unspecified`); optional `camera-ocr-stub` text | Draft preview -> Edit / Cancel / Confirm -> optional modest habit cue (e.g., water or short walk) | Exact kcal, macros, micronutrients, glycemic impact, allergies, medical conditions | Local `localStorage` by default; `user-entered`, `voice-logged`, or `camera-ocr-stub`; best-effort PII redaction | Unit-tested (`mealCheckIn.test.mjs`, `cameraSafety.test.mjs`); camera OCR is a stub |
| **2. Exercise** | **Implemented** (Basic log) / **Future** (guided audio cues) | Log daily movement without needing a fitness watch | User-typed or voice-logged activity & minutes | Local log entry + honest reminder that glasses lack HR sensors | Heart rate, calories burned, VO2 max, step count (unless user enters) | `user-entered` / `voice-logged`; `unavailable-hardware` for HR/SpO2 | Unit-tested (`memory.test.mjs`, `run-eval.mjs`) |
| **3. Sleep** | **Implemented** (Self-report only) | Track rough sleep duration and morning readiness | **Self-reported duration/notes only** (unless a future validated OS/watch integration exists) | Local log + brief recall; **never** claims safe overnight glasses wear | REM/deep/light stages, HRV, apnea, sleep latency (`unavailable-hardware`) | `user-entered` / `voice-logged`; `unavailable-hardware` for stages | Unit-tested (`memory.test.mjs`, `run-eval.mjs`) |
| **4. Stress** | **Partially Implemented** (`focus` breath + `health` notes) / **Future** (dedicated stress check-in) | Take a 1–3 minute guided breath break and note stress triggers | Self-reported mood/stress note or focus/breath session | Audio/text breathing cue; non-clinical reflection | Cortisol, HRV, electrodermal activity (`unavailable-hardware`) | `user-entered` / `voice-logged`; `app-timer` for timed breath | Focus/health logging tested in `run-eval.mjs` |
| **5. Belongingness** | **Future** | Stay connected with family/friends or community walks via audio reminders | User-chosen check-in goal (e.g., call a friend, group walk) | Gentle audio nudge to reach out; zero passive bystander recording | Social graph, call logs, bystander audio (never recorded passively) | Opt-in user entries only; strict bystander privacy | Not yet implemented |
| **6. Environment** | **Partially Implemented** (`screen` 20-20-20 timer) / **Future** (outdoor light/air cues) | Protect eyes from screen strain and get simple outdoor/lighting breaks | In-app 20-sec timer (`app-timer`) or user-logged break/environment note | 20-20-20 eye-break timer + blink cue | Whether user actually looked 20ft away, ambient UV/AQI without validated API | `app-timer` (knows timer finished, not eye rest) or `user-entered` | Unit-tested (`briefAndTimer.test.mjs`, `appStartup.test.mjs`) |

## Local Aayu note check-ins (Dec 21, 2026)
The current prototype now offers a voluntary text prompt for each of the six existing Aayu categories. A draft is reviewed before confirmation; edit, cancel and input changes invalidate it. Confirmed notes use user-entered provenance and local storage; the interface warns if read-back cannot verify storage. The separate meal check-in remains. This is a notes workflow, not automatic or continuous tracking. Its only next step is a generic optional reminder to revisit the note, not a personalized assessment. Empty and a small fixed vocabulary of exact unknown-only responses are rejected; free-text uncertainty is not interpreted comprehensively.

This does not establish a mapping equivalence to Wellness Atlas, nor implement automatic Belongingness or Environment sensing. Sleep stages, physiological measurements, meal recognition and medical inference remain unavailable or unverified.
