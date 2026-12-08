// Service Worker — Patrimoine Métaux Précieux
const CACHE = 'patrimoine-v3'; // ← version bumpée : vide l'ancien cache (images/index.html mis en cache par erreur)
const IMG_CACHE = 'patrimoine-img-v1'; // photos des possessions (cache persistant, jamais purgé à chaque version)
const ASSETS = [
  './',
  './index.html',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600&family=Inter:wght@300;400;500;600;700&display=swap'
];

// Installation : mettre en cache les assets statiques
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS.map(u => new Request(u, {mode:'no-cors'}))))
      .catch(() => {})
  );
  self.skipWaiting();
});

// Activation : supprimer TOUS les vieux caches (y compris l'icône cassée mise en cache par erreur)
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch : cache-first pour les assets, network-first pour GitHub API et icônes/manifest
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Ne pas intercepter les appels GitHub API (données dynamiques)
  if (url.hostname === 'api.github.com') return;

  // Ne pas intercepter les APIs de cours (données temps réel)
  if (url.hostname.includes('jsdelivr') || url.hostname.includes('er-api') ||
      url.hostname.includes('ipify') || url.hostname.includes('exchangerate')) return;

  // Icônes et manifest : toujours réseau d'abord (jamais de cache permanent cassé)
  if (url.pathname.endsWith('manifest.json') ||
      url.pathname.includes('icon-192') || url.pathname.includes('icon-512')) {
    e.respondWith(
      fetch(e.request).catch(() => caches.match(e.request))
    );
    return;
  }

  // Photos : cache-first (les noms de fichiers sont uniques), puis réseau.
  // Jamais de repli sur index.html pour une image (ça donnait une image cassée).
  if (e.request.destination === 'image' && url.pathname.includes('/images/')) {
    e.respondWith(
      caches.open(IMG_CACHE).then(cache =>
        cache.match(e.request).then(cached => {
          if (cached) return cached;
          return fetch(e.request).then(response => {
            if (response && response.status === 200) cache.put(e.request, response.clone());
            return response;
          });
        })
      )
    );
    return;
  }

  // Cache-first pour tout le reste (index.html, fonts, Chart.js...)
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request)
        .then(response => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE).then(cache => cache.put(e.request, clone));
          }
          return response;
        })
        .catch(() => e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()); // Repli hors-ligne : seulement pour les pages
    })
  );
});
