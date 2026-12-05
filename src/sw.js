/* ScanPro AI — service worker : app + bibliothèques + pack de langue en cache
   pour un fonctionnement hors-ligne après la première visite. */
const CACHE = 'scanpro-ai-v__APP_VERSION__';
const ASSETS = [
  './', './manifest.webmanifest', './assets/icon.svg',
  './vendor/tesseract.min.js', './vendor/tesseract-worker.min.js',
  './vendor/tesseract-core-simd.wasm.js', './vendor/tesseract-core-lstm.wasm.js',
  './vendor/tesseract-core-simd-lstm.wasm.js', './vendor/tesseract-core.wasm.js', './vendor/jspdf.umd.min.js',
  './vendor/pdf-lib.min.js', './vendor/pdf.min.mjs', './vendor/pdf.worker.min.mjs',
  './vendor/jszip.min.js',
  // Langues indispensables seulement (fra + eng, ≈ 17 Mo). Les autres (spa, deu, ita, por, ≈ 28 Mo)
  // sont mises en cache à la première utilisation par le gestionnaire « cache d'abord » ci-dessous,
  // ce qui évite de télécharger ~45 Mo à l'installation sur une connexion mobile.
  './vendor/lang/fra.traineddata.gz', './vendor/lang/eng.traineddata.gz',
  './assets/icon-192.png', './assets/icon-512.png', './assets/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  // Mise en cache ressource par ressource : un échec est enregistré et signalé,
  // jamais ignoré silencieusement. L'état est lisible par l'application (cache meta).
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const failed = [];
    for (const asset of ASSETS) {
      try { await cache.add(asset); } catch (err) { failed.push(asset); }
    }
    try {
      const meta = await caches.open('scanpro-ai-meta');
      await meta.put('./__offline_status', new Response(JSON.stringify({ cache: CACHE, at: Date.now(), failed, complete: failed.length === 0 }), { headers: { 'Content-Type': 'application/json' } }));
    } catch (err) {}
    const clients = await self.clients.matchAll();
    clients.forEach(c => c.postMessage({ type: 'scanpro-offline-status', complete: failed.length === 0, failed }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  // Ne supprimer QUE les caches ScanPro AI (l'origine GitHub Pages peut héberger d'autres applications).
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('scanpro-ai-') && k !== CACHE && k !== 'scanpro-ai-meta' && k !== 'scanpro-ai-paddle-v1').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Pack OCR renforcé (PaddleOCR, ≈ 52 Mo) : cache dédié qui survit aux mises à jour de l'application.
  // Jamais mis en cache automatiquement ici : seul l'utilisateur l'installe (Paramètres > OCR renforcé).
  if (url.pathname.includes('/vendor/paddle/')) {
    e.respondWith(caches.open('scanpro-ai-paddle-v1').then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req)));
    return;
  }

  const isDoc = req.mode === 'navigate' ||
    url.pathname.endsWith('/') || url.pathname.endsWith('.html');

  // 1) Document : réseau d'abord (mises à jour immédiates), cache en secours hors-ligne
  if (isDoc) {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(h => h || caches.match('./')))
    );
    return;
  }

  // 2) Bibliothèques / modèles de langue : cache d'abord (gros fichiers, stables)
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
