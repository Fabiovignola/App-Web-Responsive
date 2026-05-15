// sw.js
const CACHE_VERSION = '4'; // ⚠️ CAMBIA ESTE NÚMERO CADA VEZ QUE SUBAS CAMBIOS A FIREBASE
const CACHE_NAME = `liga-barinas-v${CACHE_VERSION}`;

// Archivos críticos de TU app (los que cambian seguido)
const LOCAL_ASSETS = [
  '/',
  '/index.html',
  '/styles/style.css',
  '/scripts/code.js',
  '/manifest.json',
  '/ss5.png',
  '/favicon.png'
];

// Librerías externas (casi nunca cambian)
const EXTERNAL_ASSETS = [
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css',
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css',
  'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;700&display=swap',
  'https://unpkg.com/vue@3.4.21/dist/vue.global.js'
];

const ALL_ASSETS = [...LOCAL_ASSETS, ...EXTERNAL_ASSETS];

// 1️⃣ INSTALAR: Guardar todo en caché y forzar activación inmediata
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] 📦 Guardando caché:', CACHE_NAME);
      return cache.addAll(ALL_ASSETS);
    }).then(() => {
      console.log('[SW] ✅ Caché guardada. Forzando activación...');
      return self.skipWaiting(); // Activa el nuevo SW inmediatamente
    })
  );
});

// 2️⃣ ACTIVAR: Tomar control de todas las pestañas y borrar cachés viejas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clientsClaim().then(() => { // Controla todas las páginas abiertas
      console.log('[SW] 🧹 Limpiando cachés antiguas...');
      return caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key.startsWith('liga-barinas-v') && key !== CACHE_NAME) {
              console.log('[SW] 🗑️ Borrando:', key);
              return caches.delete(key);
            }
          })
        );
      });
    })
  );
});

// 3️⃣ FETCH: Estrategia inteligente
// - HTML/JS/CSS/JSON: Network First (siempre intenta traer lo nuevo del servidor)
// - Imágenes/Font/CDN: Cache First (más rápido)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const isLocalAsset = LOCAL_ASSETS.some(a => url.pathname.endsWith(a.replace('/', '')) || (a === '/' && url.pathname === '/'));
  const isExternal = EXTERNAL_ASSETS.some(a => a.includes(url.hostname));

  if (event.request.method === 'GET') {
    if (isLocalAsset) {
      // 🌐 NETWORK FIRST (para tu código, siempre actualizado)
      event.respondWith(
        fetch(event.request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => caches.match(event.request))
      );
    } else if (isExternal) {
      // 💾 CACHE FIRST (para Bootstrap, Vue, Iconos, Fuentes)
      event.respondWith(
        caches.match(event.request).then((cached) => cached || fetch(event.request))
      );
    }
  }
});