const CACHE_NAME = 'belal-life-os-infinity-v23-2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './assets/icon/icon-small.svg',
  './assets/icon/logo-128.png',
  './assets/icon/favicon-48.png',
  './assets/icon/apple-touch-icon.png',
  './assets/icon/icon-1024.png',
  './assets/icon/icon-maskable-512.png',
  './assets/css/tokens.css',
  './assets/css/modules.css',
  './assets/css/components.css',
  './assets/css/shell.css',
  './assets/css/dashboard.css',
  './assets/css/studio.css',
  './assets/css/motion.css',
  './assets/fonts/InterVariable.woff2',
  './assets/img/anatomie.webp',
  './assets/img/bergsee.jpg',
  './assets/img/horizont.webp',
  './assets/img/horizont-hoch.webp',
  './assets/models/body.bin',
  './src/main.js',
  './src/legacy-app.js',
  './src/core/utils.js',
  './src/core/format.js',
  './src/data/store.js',
  './src/data/integrity.js',
  './src/data/backups.js',
  './src/data/history.js',
  './src/data/calendar.js',
  './src/data/query.js',
  './src/data/chat-tools.js',
  './src/data/chat-core.js',
  './src/data/chat-router.js',
  './src/data/chat-facts.js',
  './src/data/answer-guard.js',
  './src/data/ai-models.js',
  './src/data/ai-worker.js',
  './src/data/local-ai.js',
  './src/data/research.js',
  './src/data/digital-twin.js',
  './src/data/intelligence.js',
  './src/ui/intelligence-studio.js',
  './src/data/future-lab.js',
  './src/data/sync.js',
  './src/data/command-center.js',
  './src/data/ai-core.js',
  './src/data/personal-memory.js',
  './src/data/reasoning-engine.js',
  './src/data/evidence-ai.js',
  './src/data/studio.js',
  './src/data/insights.js', './src/data/native-ai.js', './src/data/wording.js', './src/data/school-cards.js',
  './src/data/studio-series.js',
  './src/data/studio-history.js',
  './src/data/exercise-catalog.js',
  './src/data/muscle-intelligence.js',
  './src/data/health-core.js',
  './src/data/health-texts.js',
  './src/data/health-review.js',
  './src/data/training-intelligence.js',
  './src/data/sleep-intelligence.js',
  './src/data/food-catalog.js',
  './src/data/nutrition-intelligence.js',
  './src/data/hydration-intelligence.js',
  './src/data/routine-intelligence.js',
  './src/data/recovery-intelligence.js',
  './src/ui/muscle-studio.js',
  './src/ui/health-studio.js',
  './src/ui/muscle-map-2d.js',
  './src/ui/body-3d.js',
  './src/ui/future-lab.js',
  './src/ui/icons.js',
  './src/ui/charts.js',
  './src/ui/shell.js',
  './src/ui/command.js',
  './src/ui/motion.js',
  './src/ui/dashboard.js',
  './src/ui/studio.js',
  './src/ui/chat.js',
  './src/ui/data-safety.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('belal-life-os-') && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API responses are personal and must never be stored in the offline cache.
  if (url.pathname.startsWith('/api/')) return;
  // Large and only needed with a language model; src/data/local-ai.js keeps it in its own cache.
  const keep = !url.pathname.includes('/assets/vendor/');

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (keep && response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const fallback = await caches.match('./index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
