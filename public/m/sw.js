'use strict';
// Subir VERSION junto con version.json y APP_VERSION (app.js) en cada actualización.
const VERSION = '1.12.0';
const CACHE = 'chavix-movil-' + VERSION;
const SHELL = ['index.html', 'styles.css', 'app.js', 'ops.js', 'ops2.js', 'device.js', 'seguridad.js', 'catalogo.js', 'gestion.js', 'admin.js', 'fiscal.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
  // No se activa solo: la app avisa al usuario y envía SKIP_WAITING.
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('chavix-movil-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/api/') || url.pathname.endsWith('version.json')) return; // siempre a la red

  // Archivos de la app: primero red (para recibir cambios), caché si no hay conexión.
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('index.html')))
  );
});
