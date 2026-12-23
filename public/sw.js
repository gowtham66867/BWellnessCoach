// Shared by BWellnessCoach/public and BWellnessCoach-static-preview (byte-identical).
// Relative URLs resolve against the service worker's own location in both setups.
const CACHE_NAME = 'b-wellness-coach-v53';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.mjs',
  './stretchCanvas.mjs',
  './pillarUI.mjs',
  './src/core/pillarCheckIn.mjs',
  './src/core/stretch3d.mjs',
  './src/core/wellnessModules.mjs',
  './capabilities.mjs',
  './manifest.json',
  './assets/demo/fola-screen-break-prerecorded.wav',
  './assets/demo/sarvam-aditi-eye-break-prerecorded.mp3',
  './src/core/language.mjs',
  './src/core/privacy.mjs',
  './src/core/memory.mjs',
  './src/core/costLog.mjs',
  './src/core/speech.mjs',
  './src/core/firebaseAiLogicTts.mjs',
  './src/core/brief.mjs',
  './src/core/glassesRituals.mjs',
  './src/core/pillarFeatures.mjs',
  './src/core/cameraCapture.mjs',
  './src/core/soundMonitor.mjs',
  './src/core/mealCheckIn.mjs',
  './src/core/coach.mjs',
  './src/core/urgentHelp.mjs',
  './src/core/intent.mjs',
  './src/core/agent.mjs',
  './src/core/facts.mjs',
  './src/core/liveTools.mjs',
  './src/core/posterReader.mjs',
  './src/core/voicePack.mjs',
  './src/core/eyeTest.mjs',
  './src/core/eyeDetective.mjs',
  './assets/voice/manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map(path => new Request(new URL(path, self.location.href), { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('b-wellness-coach-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // live tools: never cached
  if (url.pathname.startsWith('/api/')) return; // never cache server API responses
  // Network-first when online so reloads immediately pick up updated HTML/JS/CSS;
  // falls back cleanly to precached assets when offline.
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }) // skip the browser's copy so code never mixes versions
      .then((resp) => {
        if (resp && resp.ok && url.origin === self.location.origin) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(event.request))
  );
});
