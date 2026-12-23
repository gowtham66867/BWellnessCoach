# Firebase Hosting Spark (No-Billing) Assessment & Deployment Plan

> **Status:** Prepared locally only. Nothing has been deployed, uploaded, installed, or provisioned, and no Firebase project, billing account, or credentials were created.

---

## 1. Why Firebase Hosting Spark Fits the Hard No-Charge Requirement
- **Zero Billing Account / Hard Cap:** The Firebase **Spark** plan requires **no credit card** and **no linked GCP billing account** ([Firebase Pricing](https://firebase.google.com/pricing)).
- **Quota Exceeded Behavior:** When daily/monthly Spark quotas are reached (e.g., Hosting `10 GB` storage or `360 MB/day` data transfer), Firebase **shuts off / throttles** the service until the quota resets rather than charging overage fees.
- **CA-Trusted HTTPS Included:** Provides `https://<project-id>.web.app` / `https://<project-id>.firebaseapp.com` — enabling iPhone Safari & Android Chrome camera, microphone, and Service Worker (`sw.js`) without certificate warnings.
- **Local Tooling Status:** `firebase` CLI is **not currently installed** on this machine (`which firebase` -> not found).

---

## 2. Can Gemini TTS Work Safely on Spark Without a Server or Exposing a Reusable Secret?

| Option | Works on Spark (No Billing)? | Secret Safety | Status / Blockers |
| --- | --- | --- | --- |
| **Custom Node Proxy (`server.mjs` / Cloud Functions)** | **No** (Cloud Functions & Cloud Run require **Blaze** pay-as-you-go + billing account) | High (server-side key) | Unavailable on Spark |
| **Raw `GEMINI_API_KEY` in Browser JS** | Technically callable, **unsafe** | **Exposes reusable secret** | Rejected (never ship keys in client code) |
| **Firebase AI Logic (Gemini Developer API Free Tier + App Check)** | **Supported on Spark** per official docs | **No raw `GEMINI_API_KEY` in client**; guarded by Firebase App Check | **Not implemented here** (requires installing/importing Firebase Web SDK + configuring Firebase project & App Check reCAPTCHA; Free Tier prompts/text may be used by Google for model training) |

---

## 3. What Works vs. What Remains Unavailable on Spark Today

- **Works on Firebase Hosting Spark (`BWellnessCoach-static-preview`):**
  - Full mobile-first PWA (`Coach`, `6 Pillars`, `Camera`, `Trust & Cost`), local `localStorage` persistence, `sw.js` offline fallback, and all 6 Wellness Atlas themes (`Food` meal check-in + nutrition tracking, `Exercise` 3D stretch guide + NL shortlist, `Sleep` self-report, `Stress` de-stress options, `Belongingness` offline placeholder, `Environment` dated-source air/water).
  - User-initiated playback of the bundled prerecorded Fola WAV (`assets/demo/fola-screen-break-prerecorded.wav`, provenance: `prerecorded-demo-audio`).
  - Browser-reported `localService` `speechSynthesis` fallback (or text-only) and per-session consent-gated `SpeechRecognition`.
- **Remains Unavailable on Spark Today:**
  - Dynamic server-side Gemini TTS (`POST /api/tts/demo`, `POST /api/tts/speak`) — disabled in UI (`Gemini Voice: Unavailable in static preview (no server)`).
  - Live cloud LLM synthesis & cloud sync (remain simulated stubs).
  - Real camera OCR (remains `camera-ocr-stub`) and physiological/air/water sensors (`unavailable-hardware`).

---

## 4. Exact Static Artifact Inventory (`BWellnessCoach-static-preview`)
Packaged by `firebase.json` (`"public": "."`, ignoring `firebase.json`, `.firebaserc`, `README.md`, `DEPLOY_FIREBASE_SPARK.md`):
- `index.html`, `styles.css`, `app.mjs`, `stretchCanvas.mjs`, `pillarUI.mjs`, `capabilities.mjs`, `manifest.json`, `sw.js`
- `assets/demo/fola-screen-break-prerecorded.wav`
- `assets/demo/sarvam-aditi-eye-break-prerecorded.mp3`
- `src/core/`: every `.mjs` file in that folder

*(Zero server code, `.env` files, credentials, tests, or personal browser data included.)*

---

## 5. Future Steps (Requires User Approval)
1. Authorize installing `firebase-tools` (or using a separate machine with `firebase` CLI) and signing into a Spark-tier Firebase project (no billing linked).
2. Deploy `BWellnessCoach-static-preview` with `firebase deploy --only hosting`.
3. *(Optional, separate approval)* If you want dynamic Gemini TTS on Spark later, approve integrating Firebase AI Logic Web SDK + App Check (for **fictional demo text only**, never personal/wellness data, due to Free Tier training terms).
