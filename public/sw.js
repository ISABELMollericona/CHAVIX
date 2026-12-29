'use strict';
// Sin internet se usa LA MISMA pantalla de Facturación: aquí se guarda una copia de ella, de sus archivos,
// del catálogo y de sus consultas. Con internet siempre manda el sistema. Las copias del usuario se borran
// al iniciar o cerrar sesión y al cambiar de sucursal.
const ESTATICO = 'chavix-estatico-v2';
const DATOS = 'chavix-datos-v2';
const VENTA = '/modulo/ventas_facturacion';
const PENDIENTES = '/ventas/por-enviar';
const RESPALDO = '/offline/index.html'; // página suelta, por si la pantalla del sistema no quedó guardada
const CATALOGO = '/api/ventas/productos?solo_tienda=1';
const PROPIOS = [RESPALDO, '/images/JOURNAL.png', '/offline/venta.js', '/offline/sync.js', '/offline/pos.js', '/js/chavix-conexion.js'];
const EXTERNOS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'bossanova.uk', 'jsuites.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'code.jquery.com', 'cdn.datatables.net', 'unpkg.com'];

const sirve = r => r.type === 'opaque' || (r.ok && !r.redirected);
const meter = async (nombre, clave, r) => { try { await (await caches.open(nombre)).put(clave, r); } catch { /* sin espacio */ } };
const sacar = async (nombre, clave) => (await caches.open(nombre)).match(clave, { ignoreVary: true });
const absoluta = u => new URL(u, self.location.origin).href;

self.addEventListener('install', e => e.waitUntil(guardarArchivos(PROPIOS).catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('chavix-') && n !== ESTATICO && n !== DATOS) await caches.delete(n);
  await self.clients.claim();
})().catch(() => {})));

async function guardarArchivos(urls) {
  await Promise.all(urls.map(async u => {
    try {
      const url = absoluta(u);
      const propio = new URL(url).origin === self.location.origin;
      if (!propio && !EXTERNOS.includes(new URL(url).hostname)) return;
      if (url.includes('/_next/static/') && await sacar(ESTATICO, url)) return;
      let r;
      try { r = await fetch(url, { cache: 'no-cache' }); }
      catch { r = await fetch(url, { mode: 'no-cors' }); }
      if (!sirve(r)) return;
      await meter(ESTATICO, url, r.clone());
      // Las letras e iconos van nombrados dentro de la hoja de estilos.
      if (r.type !== 'opaque' && /\.css(\?|$)|fonts\.googleapis/.test(url)) {
        const css = await r.text();
        await guardarArchivos(Array.from(css.matchAll(/url\(\s*['"]?([^'")]+\.woff2[^'")]*)/g), m => new URL(m[1], url).href));
      }
    } catch { /* se guardará cuando se use */ }
  }));
}

// La pantalla de venta, la de pendientes, lo que necesitan y el catálogo, aunque todavía no se hayan abierto en este equipo.
async function precargar(usados) {
  try {
    for (const pantalla of [VENTA, PENDIENTES]) {
      const r = await fetch(pantalla, { cache: 'no-store', credentials: 'same-origin' });
      if (!sirve(r)) continue;
      const html = await r.clone().text();
      await meter(DATOS, absoluta(pantalla), r);
      const nombrados = Array.from(html.matchAll(/(https:\/\/[^"'\\\s<>)]+?\.(?:js|css)|\/(?:_next\/static|js|css|styles|offline|images)\/[^"'\\\s<>)]+)/g), m => m[1].replace(/&amp;/g, '&'));
      const trozos = Array.from(html.matchAll(/static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g), m => '/_next/' + m[0]);
      await guardarArchivos([...new Set([...PROPIOS, ...nombrados, ...trozos, ...(usados || [])])]);
    }
    for (const u of [CATALOGO, '/api/caja/resumen-actual']) {
      const d = await fetch(u, { cache: 'no-store', credentials: 'same-origin' });
      if (sirve(d)) await meter(DATOS, absoluta(u), d);
    }
  } catch { /* sin conexión: se completa la próxima vez */ }
}

// Lo vendido sin internet se descuenta de la copia del catálogo.
async function descontar(lineas) {
  const r = await sacar(DATOS, absoluta(CATALOGO));
  if (!r) return;
  const j = await r.json();
  for (const l of lineas) {
    const p = (j.data || []).find(x => x.id === Number(l.id));
    if (!p) continue;
    let falta = Number(l.cantidad) || 0;
    p.existencia = Math.max(0, p.existencia - falta);
    for (const lote of p.lotes || []) {
      if (l.id_lote && lote.id_lote !== Number(l.id_lote)) continue;
      const q = Math.min(falta, lote.cantidad_disponible);
      lote.cantidad_disponible -= q; falta -= q;
    }
    p.lotes = (p.lotes || []).filter(x => x.cantidad_disponible > 0);
  }
  await meter(DATOS, absoluta(CATALOGO), Response.json(j));
}

self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.tipo === 'chavix:precargar') e.waitUntil(precargar(d.urls));
  if (d.tipo === 'chavix:vendido') e.waitUntil(descontar(d.productos || []).catch(() => {}));
});

async function redPrimero(e, almacen, sinCopia) {
  const req = e.request;
  try {
    const r = await fetch(req);
    if (sirve(r)) e.waitUntil(meter(almacen, req.url, r.clone()));
    else if (r.status >= 502) return (await sacar(almacen, req.url)) || r;
    return r;
  } catch {
    return (await sacar(almacen, req.url)) || sinCopia();
  }
}

const plano = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

async function productos(e, url) {
  try {
    const r = await fetch(e.request);
    if (sirve(r) && !url.searchParams.get('search')) e.waitUntil(meter(DATOS, absoluta(CATALOGO), r.clone()));
    if (r.status < 502) return r;
  } catch { /* se busca en la copia */ }
  const copia = await sacar(DATOS, absoluta(CATALOGO));
  if (!copia) return sinDatos();
  const j = await copia.json();
  const q = plano(url.searchParams.get('search')).trim();
  if (q) j.data = j.data.filter(p => ['nombre_comercial', 'nombre_generico', 'codigo', 'codigo_barras', 'presentacion', 'concentracion', 'accion_terapeutica', 'precio_venta'].some(k => plano(p[k]).includes(q)));
  j.total_productos = j.data.length;
  return Response.json(j);
}

const sinDatos = () => Response.json({ success: false, message: 'Sin internet: esta información todavía no está guardada en este equipo.' }, { status: 503 });

function sinCopia() {
  return new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Sin internet</title><body style="font-family:Arial,sans-serif;text-align:center;padding:40px 16px">' +
    '<h1>Sin internet</h1><p>Este equipo todavía no guardó la pantalla de venta. Revise la conexión y vuelva a intentar.</p>' +
    '<button onclick="location.reload()" style="font:inherit;padding:10px 20px">Reintentar</button>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  const ruta = url.pathname;
  const propio = url.origin === self.location.origin;

  if (req.method === 'POST') {
    // Otro usuario, cierre de sesión o cambio de sucursal: las copias anteriores ya no corresponden.
    if (propio && /^\/api\/(auth\/(login|logout)|sucursales?\/(context|activa|cambiar))/.test(ruta)) {
      e.respondWith(fetch(req).then(async r => { if (r.ok) await caches.delete(DATOS); return r; }));
    }
    return;
  }
  if (req.method !== 'GET') return;

  if (!propio) {
    if (EXTERNOS.includes(url.hostname)) e.respondWith(redPrimero(e, ESTATICO, () => Response.error()));
    return;
  }
  // La app móvil (/m/) tiene su propio service worker.
  if (ruta === '/m' || ruta.startsWith('/m/') || ruta === '/api/salud' || ruta.startsWith('/api/auth/')) return;

  if (ruta.startsWith('/api/')) {
    if (ruta === '/api/ventas/productos') return e.respondWith(productos(e, url));
    if (ruta === '/api/caja/resumen-actual' || ruta.startsWith('/api/column-resize/')) e.respondWith(redPrimero(e, DATOS, sinDatos));
    return;
  }
  if (req.mode === 'navigate') {
    if (ruta === VENTA) {
      e.respondWith(fetch(req).then(r => { if (sirve(r)) e.waitUntil(meter(DATOS, absoluta(VENTA), r.clone())); return r; })
        .catch(async () => (await sacar(DATOS, absoluta(VENTA))) || sinCopia()));
    } else if (ruta === PENDIENTES) {
      e.respondWith(redPrimero(e, DATOS, async () => (await sacar(ESTATICO, absoluta(RESPALDO))) || sinCopia()));
    } else if (ruta === RESPALDO) {
      // Favoritos y enlaces antiguos: con la copia del sistema se abre esa; si no, la página suelta.
      e.respondWith(fetch(req).catch(async () =>
        (await sacar(DATOS, absoluta(PENDIENTES))) ? Response.redirect(absoluta(PENDIENTES), 302)
          : (await sacar(ESTATICO, absoluta(RESPALDO))) || sinCopia()));
    } else if (req.destination === 'document') {
      // Cualquier otra pantalla sin internet lleva a Facturación, que es lo que sí funciona.
      e.respondWith(fetch(req).catch(async () =>
        (await sacar(DATOS, absoluta(VENTA))) ? Response.redirect(absoluta(VENTA), 302) : sinCopia()));
    }
    return;
  }
  if (req.headers.has('rsc')) return;
  if (ruta.startsWith('/_next/static/')) {
    e.respondWith(sacar(ESTATICO, req.url).then(c => c || redPrimero(e, ESTATICO, () => Response.error())));
  } else if (/\.(js|css|png|jpe?g|svg|webp|gif|ico|woff2?)$/i.test(ruta) || ruta.startsWith('/_next/image')) {
    e.respondWith(redPrimero(e, ESTATICO, () => Response.error()));
  }
});
