'use strict';
// Guarda la pantalla de venta sin internet. Red primero (para recibir cambios), copia si no hay conexión.
const CACHE = 'chavix-offline-v1';
const ARCHIVOS = ['/offline/index.html', '/offline/venta.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    for (const u of ARCHIVOS) {
      const r = await fetch(u, { cache: 'reload' });
      if (!r.ok || r.redirected) throw new Error('Sin sesión: no se guarda ' + u);
      await c.put(u, r);
    }
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !ARCHIVOS.includes(url.pathname)) return;
  e.respondWith(
    fetch(e.request).then(r => {
      // Una redirección al login no debe reemplazar la copia buena.
      if (r.ok && !r.redirected) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(url.pathname, copia)); }
      return r;
    }).catch(() => caches.match(url.pathname))
  );
});
