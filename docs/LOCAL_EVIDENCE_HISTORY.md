# Local evidence snapshot 21 December 2026

> Historical notes from 21 December. They describe older versions.


Draft engineering evidence, not a submission. This is not a hidden-judge
evaluation, user study, clinical validation, production or load test.

## Automated checks
- Project root: `node --test tests/*.test.mjs` 42 passed, 0 failed.
- Parent: `node --test BWellnessCoach/tests/*.test.mjs` 42 passed, 0 failed.
- The meal and startup fixture paths were made relative to their test files.
- `node eval/run-eval.mjs` 15/15 locally authored scripted cases passed.
  Its cloud, OCR, network and cost cases are simulated; no live API was billed.
- These checks use mocks and fixtures. They do not establish real-world quality.

## Browser smoke
- Fresh Chrome Incognito on the loopback static preview used fictional meals.
- Empty and exact "unknown" input requested details without showing a draft.
- Edit returned to the form; Cancel cleared it and said nothing was logged.
- Confirm saved a meal with user-entered provenance; reload retained the entry.
- At 320px responsive emulation with DevTools Offline, reload showed 12 requests
  from the service worker and 0 B transferred. A second meal was confirmed
  locally offline. No physical phone or airplane mode was tested.

## Limits and next validation
- Camera food recognition and OCR are stubs; the meal flow does not assess
  balance or calculate nutrients. Its optional next step is generic.
- Real iPhone/Android, B hardware, microphone, camera, live TTS, sync, cloud
  cost, overnight wear and physiological sensing remain unverified.
- Aayu's six displayed categories differ from Wellness Atlas's six themes;
  do not present them as the same taxonomy or claim unbuilt coverage.
- Online-round reuse and submission rules are unconfirmed. No submission was made.

## Follow-up: mixed known and unknown meal inputs (Dec 21, 2026)
- A named food plus a separately delimited recognized unknown is now flagged
  in review and the confirmed summary; the unknown is not counted as food.
- Node suite: 45/45 passed from project root and parent, including three new
  regression cases. Tests are local and mocked where applicable.
- Chrome Incognito loopback smoke: review showed the unknown-food caveat;
  a fictional confirmed entry retained the caveat after reload.
- The parser recognizes only a fixed set of exact unknown tokens; other
  natural-language uncertainty may not be flagged. Physical devices untested.


Service-worker cache update: public/sw.js and the static preview used v5 at that snapshot. On a temporary loopback copy, Chrome Incognito installed v4, then activated v5 on reload; v5 contained 15 cached entries and the stale v4 DevTools entry was empty. With DevTools Network Offline, a reload loaded 13 requests with 0 B transferred through the service worker. This simulated browser check does not verify physical devices or record migration across the upgrade. The full Node suite passed 46/46 from both project root and parent after the version change; sw.js syntax check and public/preview comparison passed.


## Follow-up: service-worker failure recovery (Dec 21, 2026)
- Version v6 rejects a failed precache, calls skipWaiting only after successful caching, and cleans only stale b-wellness-coach caches. Both public and static-preview workers are synchronized.
- Six mocked lifecycle checks pass for both workers. The full local Node suite passed 52/52 from the project root and parent.
- In a disposable loopback copy, Chrome Incognito installed v5 with 15 cached entries. Removing styles.css made the v6 precache fail with a 404: the old worker remained active, v5 retained its entries, and the v6 cache was empty.
- Restoring the asset and retrying activated v6 with 15 entries and removed stale v5. An emulated Offline reload displayed the app and showed 13 requests with 0 B transferred via the service worker.
- This is a browser simulation, not physical-device validation; record migration across this upgrade was not tested. No deployment or submission was made.


## Six Aayu note check-ins and cache refresh (Dec 21, 2026)
A local-only slice adds a voluntary text prompt for each existing Aayu category, a review/edit/cancel/confirm flow, user-entered provenance and a storage read-back warning. Separate meal check-in remains. The generic optional next step is to revisit the note; it is not personalized feedback. The exact unknown-only vocabulary is limited, and free-text uncertainty is not interpreted comprehensively. There is no automatic sensing or medical inference.

After this slice and service-worker v9, the complete Node suite reported 56 passed and 0 failed from both the project root and its parent. These are local tests, including mocked storage and lifecycle checks, not physical-device validation. A browser smoke on loopback in Incognito rejected empty and exact unknown notes, exercised review/edit/cancel, confirmed a fictional Sleep note and retained it on reload. In a 320px Chrome emulation with Network Offline, a fictional Exercise note was reviewed and confirmed; an offline reload showed 2/6 local entries and 15 requests / 0 B via the service worker. The two Incognito windows were closed and the loopback server stopped.

During the upgrade smoke, v8 activated but retained an old stylesheet from HTTP cache. v9 precaches with reload-mode requests. Its mocked lifecycle tests passed; in the same loopback browser, v9 activated, the fresh stylesheet was served, the v8 cache disappeared and the fictional v7 Sleep record remained through the upgrade. The input was visibly touch-sized in 320px emulation. This is one browser simulation, not proof across devices, servers or all record migrations.

No Antigravity follow-up prompt, API call, deployment or submission was made for this slice.

## v10 local review feedback and keyboard focus
After observing that closing a focused draft could leave no visible keyboard focus, the local pillar confirm now returns focus to Review note, and meal confirm/cancel returns focus to Review Meal. Both draft reviews also populate their existing polite status regions with 'Review ready below; not saved yet.' This is an accessibility improvement, not a screen-reader validation. The current local cache version is v10; main and static-preview app and pillar UI copies were synchronized.
The Node suite reported 58/58 passes from project root and parent. A mocked DOM test checks status text, no premature logging, focus calls and relevant status markup; it does not exercise a real assistive technology. In fresh desktop Chrome Incognito on loopback, keyboard selection, Enter-to-review and Tab-to-confirm worked for a fictional pillar note; focus returned to Review note after confirm. A fictional meal review then keyboard Cancel returned focus to Review Meal and said nothing logged. The temporary server was stopped and the Incognito window closed.
These are desktop and mocked checks only. No screen-reader, physical-phone or v9-to-v10 upgrade/offline test was performed for this change. Earlier v9 browser offline and upgrade results remain historical. The public Netlify preview is older; v10 has not been deployed or submitted.

## Reconstructed v9 to v10 browser check
On Dec 21, a disposable preview copy was reconstructed as v9 by reversing the four v10 accessibility/cache edits, rather than using an archived v9 build. A fresh Chrome Incognito session on loopback installed v9 and saved a fictional Sleep note. After replacing the four files with the current v10 preview and requesting an update, DevTools showed worker #2 activated, v10 with 17 cached entries and the stale v9 tree entry empty. An online reload retained the exact user-entered note. With DevTools Network set to Offline, reload showed the app and the same note; Network showed 15 requests and 0 B transferred via the service worker. A fictional Exercise draft showed the v10 review-ready status and cancellation said nothing was logged.
This was desktop browser emulation at 320px, not a physical phone, screen reader, archived-build migration or deployment test. Only one fictional record was checked. No API call, new deployment or submission was made.

## v10 handoff snapshot (historical)
The scoped meal and six-Aayu-category check-ins live in src/core/mealCheckIn.mjs, src/core/pillarCheckIn.mjs, src/core/coach.mjs and public/index.html, app.mjs, pillarUI.mjs, styles.css and sw.js. The corresponding static-preview files were synchronized; the preview index intentionally differs for static mode. Relevant tests include tests/mealCheckIn.test.mjs, mealUnknown.test.mjs, pillarCheckIn.test.mjs, appStartup.test.mjs and serviceWorker.test.mjs. PRODUCT_MAP.md distinguishes the Aayu categories from the Atlas themes. README.md, DEMO_PLAN.md, DEVICE_TEST_CHECKLIST.md and this file document scope, rehearsal and evidence. There is no Git baseline here, so this is a scoped file map, not a complete version-control diff.
Latest full Node checks before this documentation update: node --test tests/*.test.mjs from the project root and node --test BWellnessCoach/tests/*.test.mjs from its parent each passed 58/58. The locally authored 15-case eval passed after v9; cloud, OCR, connectivity, cost and latency were simulated. It is not the hidden judge set or a user study.
Remaining gaps: actual iPhone/Android and B hardware, screen reader, live microphone/camera/TTS and cloud cost are unverified; the parser recognizes only a fixed set of exact unknown tokens. The public Netlify preview is an older snapshot. Online-round eligibility/rules remain unconfirmed. The later Antigravity follow-up was blocked by automatic review because permission to share new non-public project details with Google's model service was unclear; it was not sent. The six-category work was carried out locally instead. No new deployment or submission was made.

## v11 local pillar privacy disclosure (Dec 21, 2026)
Pillar notes are stored without automatic redaction when browser storage is available. The form now says so before review and advises avoiding secrets. Its disclosure uses larger, higher-contrast text than the previous micro-status. Main and static-preview index and styles were updated; their service-worker cache version is v11. This is disclosure, not encryption or a guarantee that browser storage persists.

Added tests/pillarDisclosure.test.mjs to check the disclosure and class in both pages. The full Node suite passed 59/59 from the project root and parent. A fresh Chrome Incognito loopback smoke showed the disclosure on desktop and at 320px emulation. After the fresh v11 install, a DevTools Network Offline reload displayed the app and disclosure; Network showed 14 requests and 0 B transferred via the service worker. No note was entered in this check. This is desktop emulation, not physical-phone, screen-reader, or v10-to-v11 upgrade validation. The Incognito window was closed, DevTools throttling restored, and the loopback server stopped.

The public Netlify preview remains an older snapshot. No deployment, API call, model follow-up or competition submission was made. Physical iPhone/Android testing and online-round rules remain open.

## Reconstructed v10 to v11 browser check (Dec 21, 2026)
A disposable static-preview copy was reconstructed as v10 by reversing the known v11 disclosure, style and cache-version edits; it was not an archived v10 build. A fresh Chrome Incognito loopback session confirmed a fictional Sleep note and showed worker #1 active with a v10 cache. After copying the current v11 index, stylesheet and worker into the temporary copy and requesting Update, worker #2 activated; v11 held 17 entries and the stale v10 tree showed 0. Online reload displayed the new disclosure and retained the exact user-entered note. With DevTools Network Offline, reload showed 15 requests / 0 B via service worker and retained the same note.

This is a desktop browser check of one fictional record, not an archived-build migration, physical-phone, screen-reader or exhaustive compatibility test. No throttling was restored; DevTools and Incognito were closed; the loopback server was stopped and the verified equivalent temporary copy and log removed. No deployment, API call or submission was made.

## Local v12 chat disclosure (Dec 21, 2026)
Conversation messages are added to browser storage automatically when storage is available; the current pattern-based redaction is best-effort, not comprehensive. Both local HTML builds now display that limitation and a fictional-only instruction before the chat input, linked to the input with aria-describedby. This is a disclosure, not a guarantee of privacy or redaction.
Added tests/chatDisclosure.test.mjs; the full Node suite passed 60/60 from the project root and parent (0 failures). In fresh Chrome Incognito on loopback at 320px desktop emulation, the disclosure wrapped visibly. After a DevTools Network Offline reload, it remained visible and the Network panel showed 14 requests and 0 B transferred via the service worker. No message or microphone input was used. This is browser emulation, not a physical phone, screen-reader test, or v11-to-v12 upgrade test. No deployment or submission occurred; the public preview remains older.

## Local v13 reset guard (Dec 21, 2026)
Reset Local previously cleared in-memory and stored state without a confirmation. It now asks before clearing saved entries, conversation, profile, settings and cost logs; cancellation or a missing/failed confirmation leaves data unchanged. After approval it discards pending meal and pillar drafts and clears unsent chat and camera text. It reads back the app's two storage values and warns if they do not match the reset state. This is not secure erasure; downloaded exports remain. The dialog advises stopping the mic and finishing active turns first: the app does not enforce that constraint, so an in-flight turn or late recognition event could write again.
Mocked DOM tests cover cancel, unavailable confirmation, approved reset, invalidated drafts and failed storage writes. The full Node suite passed 62/62 from root and parent. In fresh Chrome Incognito on loopback, loading only fictional demo entries, Cancel preserved them; OK reset the visible 4/6 brief to 0/6, reported matching browser storage, and reload stayed at 0/6. The mic/active-turn caution was added to the prompt after that browser smoke and is covered by the mock test. Actual phone dialog behavior, concurrent turns, screen readers, v12-to-v13 upgrade and offline operation remain unverified. No deployment, external API or submission occurred.
## Local v13 offline smoke (Dec 21, 2026)
Fresh Chrome Incognito on loopback installed the current static preview. With DevTools Network Offline, reload displayed the app with 14 requests and 0 B transferred from the service worker. A fictional Sleep note was reviewed and confirmed; offline reload showed 1/6 entries. Reset opened a confirmation: Cancel kept 1/6, then OK showed 0/6 and another offline reload remained 0/6. Mic and active turns were not tested. This is desktop browser emulation, not physical-phone, screen-reader, concurrency, secure-erasure, or v12-to-v13 upgrade validation. No deployment, API call, or submission.
This check narrows the preceding offline-unverified statement only for this desktop scenario.

## Local v14 optional meal reflection (Dec 21, 2026)
Added a collapsed, optional static food-variety reflection inside the local meal check-in in both builds. It says one meal is only a snapshot, does not analyze the entry or estimate nutrients, and offers a general, non-personalized question about a fruit or vegetable at a later meal if it suits the person's needs. Separate links to WHO Healthy diet and ICMR-NIN Dietary Guidelines are labeled as online; they are not rules for scoring a single meal. The card does not use the meal input, infer omissions, allergies or health conditions, or implement camera recognition. Dietitian review is still pending.
Synchronized styles and service workers at v14. Added tests/mealReflection.test.mjs for matching markup, scope language, link destinations and touch-sized CSS. Full Node suite: 63/63 passed from project root and parent, 0 failures. Fresh Chrome Incognito on loopback at 320px emulation showed the optional card and separately laid out links; after DevTools Network Offline reload, Network showed 14 requests / 0 B via service worker and the card still opened. No external links were opened during the offline check. Restored No throttling, disabled device emulation, closed DevTools and Incognito, and stopped the server.
This is a narrow desktop browser simulation, not physical-phone, screen-reader, dietitian, hardware or v13-to-v14 upgrade validation. The public preview remains older. No deployment, external model prompt, API call or submission occurred.

Reconstructed v13-to-v14 upgrade check (Dec 21, 2026): In a disposable preview copy, the known v14 reflection markup, styles, and cache version were reversed to approximate v13; this was not an archived v13 build. Fresh Chrome Incognito on loopback saved one fictional Sleep note under v13. After replacing those files with v14 and requesting a worker update, worker #2 activated and the v14 cache showed 17 entries; the stale v13 cache was absent from the cache list. Online reload retained the exact user-entered note and showed the reflection. DevTools Network Offline reload served 15 requests / 0 B via service worker, retained that note, and opened the reflection. No linked pages were opened during this test. This is a narrow desktop simulation of one record, not physical-phone, screen-reader, dietitian, archived-build migration, or exhaustive compatibility validation. The preceding v13-to-v14 unverified statement was historical. Restored No throttling, closed DevTools and the test Incognito window, stopped the loopback server, and removed the verified-equivalent temporary copy. No deployment, API, external model prompt, or submission.

## Local v15 mic revocation guard (Dec 21, 2026)
The recognizer ignores start, result, error and end callbacks from a revoked consent generation or a replaced recognizer. Fake-recognizer regression tests cover stale callbacks after re-enabling consent. This cannot recall audio already delivered to a browser provider or cancel a coach turn that started before revocation. No real microphone or phone test was performed. Full Node suite at v15 passed 64/64 from the project root and parent.

## Local v16 playback status (Dec 21, 2026)
The conversation status previously continued to say "Playing" after browser speech or the prerecorded clip ended. A mocked Audio regression failed before the fix. The UI now clears only its own still-current playback message when speech stops, preserving newer messages. Main and static-preview app files match; both workers use v16. The targeted mocked app startup suite passed 11/11 and the full Node suite passed 65/65 from root and parent.
In a second tab of the existing Chrome Incognito loopback demo, the cache list showed v16 and no v15, and three fictional entries remained visible after reload. Browser-reported localService read-aloud and the prerecorded Fola WAV each showed Playing during playback and "Playback ended or stopped." afterward. Mic and camera stayed off. This is a narrow desktop check, not a physical phone, screen reader, offline, or exhaustive upgrade test. No deployment, model/API call or submission occurred; the public preview remains older.

## Local v17 eye-break wording (Dec 21, 2026)

The app-timer record already stated that eye rest was not verified. The English, Hindi and Hinglish completion replies now state that the timer finished and the app cannot verify eye rest. The targeted suite passed 4/4 and the full Node suite passed 66/66 from the project root and parent. Main and static-preview coach modules and service workers were synchronized at v17.

In a fresh Chrome Incognito loopback preview, with the prerecorded Fola clip off, a 20-second timer completed. The conversation showed the unverified-eye-rest wording, and browser-reported localService speech spoke it. This is a narrow desktop check: no eye sensing, physical phone, screen reader, offline or exhaustive v16-to-v17 upgrade validation. The public preview is older; no deployment, API call or submission occurred.

## Local v18 sleep guidance (Dec 21, 2026)
Both local builds now include a collapsed, optional general-ideas block. It says this prototype does not measure sleep stages or read wearable data; Core, REM and deep sleep remain unknown. The ideas are not based on user data and link to NHLBI Healthy Sleep Habits online. No stage inference, health-data import or personalized recommendation was added.

The new static regression passed 1/1; the full Node suite passed 67/67 from the project root and its parent. In the selected regular Chrome profile on loopback, the block opened and DevTools showed the v18 cache. A Network Offline reload reported 15 requests and 0 B transferred from the service worker; at 320px responsive emulation the block and link were visible after scrolling. No external guidance link was opened during the offline check.

This is a desktop simulation, not physical-phone, screen-reader, clinician, sleep-stage sensor, or v17-to-v18 migration validation. No API call, deployment or submission was made.

## Local v19 other-pillar check-ins (Dec 21, 2026)
The existing phone stand-in now offers voluntary, user-entered Stress, Belongingness and Environment notes alongside the original six app categories. Unknown remains unknown; this is not sensing. The daily brief remains scoped to the original six and says so. Confirmed notes are local browser records with review, provenance and deletion controls. Both local builds use v19 workers.

The targeted other-pillar regression passed 2/2; the full Node suite passed 69/69 from the project root. These use mocks and fixtures, not device validation.

In the selected regular Chrome loopback at 127.0.0.1:8766, the three new options and prompts appeared. A fictional Stress note was reviewed, confirmed locally, displayed as user-entered, retained after reload and deleted; the card returned to unknown. At 320px responsive emulation the form and three new cards were visible after scrolling. Emulation and DevTools were closed.

This was a narrow desktop check, not a physical-phone, screen-reader, offline, migration, or real B hardware test. No automatic stress, social or environment sensing, health-data access, device integration, deployment, API call or submission was performed.
