# B Wellness Coach — Texmed.us Google Cloud Deployment Plan (Not Deployed)

> **Status:** Prepared locally only. Nothing has been deployed, uploaded, billed, or provisioned, and no credentials or cloud resources have been created.

---

## 1. Suitable Google Cloud Free-Tier Route: **Cloud Run**
**Cloud Run** (stateless container, scale-to-zero) is the best fit for `BWellnessCoach`:
- Serves the static PWA (`public/` + `src/core/`) and the server-side Gemini TTS proxy (`POST /api/tts/demo`, `POST /api/tts/speak`, `GET /healthz`, `GET /readyz`).
- Provides an automatic CA-trusted `https://*.run.app` origin required by **iPhone Safari** and **Android Chrome** for microphone, rear-camera `getUserMedia`, and Service Worker offline caching.
- **Recommended Region for Always-Free Tier:** `us-central1` (or other Tier 1 Always-Free US region). *(Note: Indian regions like `asia-south1` Mumbai are **not** Always-Free.)*

---

## 2. Official Prerequisites, Limits, Potential Charges & Privacy Implications

### Prerequisites
- A **Google Cloud Billing Account** (valid payment method) linked to the **Texmed.us** GCP project is **required** to enable Cloud Run, Cloud Build, and Artifact Registry — even when staying inside Always-Free monthly quotas.
- Enabled APIs (requires user approval): `run.googleapis.com`, `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com`, `secretmanager.googleapis.com`.

### Always-Free Monthly Limits & Where Charges Can Still Occur
- **Cloud Run Always-Free (per billing account/month, Tier 1 regions):** `2,000,000` requests, `180,000` vCPU-seconds, `360,000` GiB-seconds, `1 GB` North America outbound egress.
- **Potential Charges (Free Tier ≠ Zero Risk of Billing):**
  1. **Artifact Registry storage:** Container images built during deploy are stored in Artifact Registry (`0.5 GB/month` free; exceeding `0.5 GB` or retaining multiple images incurs storage charges).
  2. **Network egress > `1 GB/month`** or non-Tier-1 regions incur standard egress/compute charges.
  3. **Bot/unauthenticated traffic spikes:** Mitigate with `--max-instances=2`, `--concurrency=40`, Cloud Run `BoundedRateLimiter`, and **GCP Budget Alerts** (e.g., `$1` / `$5` thresholds).
  4. **Gemini API (`GEMINI_API_KEY`):** Not covered by Cloud Run's Always-Free compute quota.

### Privacy & Data-Use Implications (Critical)
- **Gemini API Free Tier (unbilled AI Studio key):** Prompts and spoken text **may be used by Google to train/improve models and reviewed by human annotators**. **Do NOT send real personal or wellness data** on the Free Tier.
- **Gemini API Paid Tier / Vertex AI (billed GCP project):** Prompts and responses are **not** used to train Google models, **but every call incurs token/audio charges** (e.g., `gemini-3.8-flash-tts`: `$0.50/1M` input text tokens, `$9.00/1M` output audio tokens through Dec 31, 2026; `$1.00/1M` and `$18.00/1M` starting Jan 1, 2027).
- **Local-First Default Preserved:** All user wellness entries remain in browser `localStorage` by default; `cloudConsent` and `cloudVoiceConsent` default `OFF`.

---

## 3. Exact Deployment File Inventory (Runtime-Only)
Only the files below are included by `Dockerfile` and `.gcloudignore` (no `tests/`, `eval/`, `scripts/`, `*.md`, `.env*`, `.local-certs/`, logs, or browser data):
- `Dockerfile`, `.gcloudignore`, `package.json`, `server.mjs`
- `public/`: `index.html`, `styles.css`, `app.mjs`, `capabilities.mjs`, `manifest.json`, `sw.js`, `stretchCanvas.mjs`, `pillarUI.mjs`, `assets/demo/fola-screen-break-prerecorded.wav`
- `src/core/`: `brief.mjs`, `coach.mjs`, `costLog.mjs`, `language.mjs`, `mealCheckIn.mjs`, `memory.mjs`, `pillarCheckIn.mjs`, `privacy.mjs`, `speech.mjs`, `stretch3d.mjs`, `wellnessModules.mjs`
- `src/server/`: `geminiTtsAdapter.mjs`, `hardening.mjs`

---

## 4. Concrete Account/Project & Deployment Steps (For Future Execution After Approval)
1. **Select the Texmed.us GCP project & region:**
   ```bash
   gcloud auth login
   gcloud config set project <TEXMED_GCP_PROJECT_ID>
   gcloud config set run/region us-central1
   ```
2. **Set budget alert** in GCP Billing Console (`$1` and `$5` email alerts) and enable required APIs:
   ```bash
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
   ```
3. **Store `GEMINI_API_KEY` in Secret Manager (never in files/client):**
   ```bash
   printf '%s' "<YOUR_GEMINI_API_KEY>" | gcloud secrets create gemini-tts-key --data-file=-
   ```
4. **Deploy to Cloud Run (review `--allow-unauthenticated` vs IAM auth below):**
   ```bash
   cd BWellnessCoach
   gcloud run deploy b-wellness-coach \
     --source . \
     --platform managed \
     --region us-central1 \
     --max-instances 2 \
     --memory 256Mi \
     --set-secrets GEMINI_API_KEY=gemini-tts-key:latest \
     --allow-unauthenticated
   ```
   *(If you prefer private testing first, omit `--allow-unauthenticated` and use `gcloud run services proxy b-wellness-coach --port=8080` or IAM-authenticated access.)*
5. **Cleanup after review:** Delete old Artifact Registry images or run `gcloud run services delete b-wellness-coach --region us-central1` to avoid lingering storage charges.

---

## 5. Access/Exposure Implications & Required User Approvals
- **Exposure:** `--allow-unauthenticated` makes the `https://*.run.app` URL publicly reachable (anyone with the URL can load the static PWA and hit `POST /api/tts/demo` / `POST /api/tts/speak` up to the per-instance `BoundedRateLimiter` and `--max-instances=2` cap, which could consume `GEMINI_API_KEY` quota if abused).
- **Requires Explicit User Approval Before Proceeding:**
  1. Linking/authorizing the **Texmed.us** GCP billing account and project ID.
  2. Enabling GCP APIs (`Cloud Run`, `Cloud Build`, `Artifact Registry`, `Secret Manager`) and accepting GCP/Gemini API terms.
  3. Provisioning and storing a `GEMINI_API_KEY` (Free Tier demo-only vs. Paid Tier).
  4. Choosing public (`--allow-unauthenticated`) vs. private/IAM-gated access.
