'use strict';
// Sustituido por /sw.js, que cubre todo el sistema. Este solo se retira en los equipos que aún lo tengan.
// No borra cachés (las hereda /sw.js) ni toca localStorage (allí están las ventas pendientes).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()));
