# Sarvam AI Voice & LLM Integration — Architecture, Privacy & No-Charge Limitations

> **Status:** Disabled by default (`SARVAM_ENABLE_DEMO !== 'true'`). Verified locally with mocked transport only — **no live Sarvam API calls, keys, or credit consumption**.

---

## 1. Why a Backend Proxy Is Mandatory (Cannot Run on Static Spark Alone)
- Sarvam AI REST (`POST https://api.sarvam.ai/text-to-speech`, `POST https://api.sarvam.ai/v1/chat/completions`) authenticates via `api-subscription-key`.
- Sarvam's official docs (`docs.sarvam.ai`) explicitly warn **never** to place `api-subscription-key` in browser/static code because anyone can extract it and drain your credits.
- Therefore, `SARVAM_API_KEY` must live **server-side only** in [sarvamAdapter.mjs](src/server/sarvamAdapter.mjs) behind [server.mjs](server.mjs) — **never** in `BWellnessCoach-static-preview` or Firebase Spark static hosting.

---

## 2. Endpoint Access Guard (No Unrestricted Public Endpoint)
- `POST /api/sarvam/tts/demo` and `POST /api/sarvam/llm/demo` in [server.mjs](server.mjs) reject non-loopback requests (`403 PUBLIC_ENDPOINT_DISABLED`) unless a server-configured `X-Sarvam-Demo-Token` matches `SARVAM_LOCAL_TOKEN`.
- Both endpoints also enforce `SARVAM_ENABLE_DEMO === 'true'` (disabled by default), explicit `sarvamConsent === true`, fixed fictional sample IDs only (`ARBITRARY_TEXT_FORBIDDEN` for any personal/wellness text), `BoundedRateLimiter` (`429`), `ConcurrencyBulkhead` (`503`), and `AbortController` timeouts (`504`).

---

## 3. Privacy, Data Retention & No-Charge Limitations (Official Sarvam Docs)
- **Default Retention Risk:** By default in Sarvam workspaces (`Settings -> Workspace -> Data policy`), data is **retained indefinitely** unless an organization Owner configures a shorter period. **Zero Data Retention (0 days)** is configurable for **Model APIs** (non-retroactive), whereas **Voice Agents** do not support 0-day retention. Sarvam states **SOC 2** and **India DPDP Act, 2023** compliance.
- **No-Charge / Credits Behavior:** New verified accounts receive **₹100 in free signup credits** (non-expiring). When credits reach `0`, Sarvam returns **`402 (insufficient_quota_error)`** (hard stop on self-serve prepaid plans).
- **Spark Hosting Limitation:** Firebase Hosting Spark has **no server runtime**; hosting `server.mjs` requires a separate private/local server or a paid server tier. On Spark static hosting, Sarvam controls remain disabled (`Unavailable in static preview`).

---

## 4. What Is Needed for Live Use Later
1. Run `server.mjs` on a private/local Node host (not public Spark static hosting) with `SARVAM_ENABLE_DEMO=true` and `SARVAM_API_KEY="<key>"` in server environment variables.
2. Configure **0-day retention** in Sarvam `Workspace -> Data policy` before testing any non-fictional text.
3. Keep `sarvamConsent` OFF by default and keep non-loopback requests gated behind `SARVAM_LOCAL_TOKEN` or proper user authentication.
