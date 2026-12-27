'use strict';
// Venta sin internet: catálogo y ventas pendientes se guardan en este equipo (localStorage).
(() => {
  const CAT = 'chavix-off-catalogo', COLA = 'chavix-off-cola';
  const $ = id => document.getElementById(id);
  const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch { return def; } };
  const guardar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  let catalogo = leer(CAT, null), carrito = [], enviando = false;

  const el = (tag, texto, props) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; Object.assign(e, props || {}); return e; };
  const aviso = (msg) => { $('aviso').textContent = msg; $('aviso').style.display = msg ? 'block' : 'none'; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'off-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  const redondo = n => Math.round(n * 100) / 100;
  const total = () => redondo(carrito.reduce((s, x) => s + x.precio * x.cantidad, 0));

  function conexion() {
    const si = navigator.onLine;
    $('estado').textContent = si ? 'Con conexión' : 'Sin conexión';
    $('estado').style.background = si ? '#2e7d32' : '#c62828';
  }

  // Existencia guardada menos lo que ya está vendido y aún no se envió.
  function disponible(p) {
    const enCola = leer(COLA, []).reduce((s, v) => s + v.productos.filter(x => x.id === p.id).reduce((a, x) => a + x.cantidad, 0), 0);
    return p.existencia - enCola;
  }

  async function actualizar(silencio) {
    try {
      const r = await fetch('/api/ventas/offline-datos', { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error(r.status === 401 ? 'Inicie sesión en el sistema y vuelva a esta pantalla.' : (j.message || j.error || 'No se pudo descargar.'));
      catalogo = { fecha: new Date().toISOString(), usuario: j.usuario, sucursal: j.sucursal_id, productos: j.productos };
      guardar(CAT, catalogo);
      if (!silencio) aviso('Productos actualizados.');
    } catch (e) {
      if (!silencio) aviso(e.message === 'Failed to fetch' ? 'Sin conexión: se usan los productos guardados.' : e.message);
    }
    pintar();
  }

  function agregar(p) {
    const x = carrito.find(c => c.id === p.id);
    if ((x ? x.cantidad : 0) + 1 > disponible(p)) return aviso('No queda más stock de ' + p.nombre + ' según la última copia.');
    if (x) x.cantidad++; else carrito.push({ id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1 });
    aviso(''); pintar();
  }

  function coincidencias() {
    const q = $('buscar').value.trim().toLowerCase();
    if (!q || !catalogo) return [];
    const exacto = catalogo.productos.filter(p => String(p.barras || '').toLowerCase() === q || String(p.codigo || '').toLowerCase() === q);
    return exacto.length ? exacto : catalogo.productos.filter(p => (p.nombre + ' ' + (p.generico || '')).toLowerCase().includes(q)).slice(0, 30);
  }

  function fila(titulo, detalle, ...acciones) {
    const d = el('div', null, { className: 'fila' });
    const s = el('span', titulo); if (detalle) s.appendChild(el('small', detalle));
    d.append(s, ...acciones);
    return d;
  }

  function pintar() {
    $('copia').textContent = catalogo ? '(copia del ' + new Date(catalogo.fecha).toLocaleString('es-BO') + ')' : '(sin copia: conéctese y pulse Actualizar)';

    $('resultados').replaceChildren(...coincidencias().map(p => {
      const hay = disponible(p);
      const b = el('button', 'Agregar', { disabled: hay <= 0 || p.precio <= 0, onclick: () => agregar(p) });
      return fila(p.nombre + ' ' + (p.concentracion || ''), 'Bs ' + p.precio.toFixed(2) + ' · hay ' + hay, b);
    }));

    $('carrito').replaceChildren(...carrito.map((x, i) => {
      const n = el('input', null, { type: 'number', min: 1, value: x.cantidad, style: 'width:80px' });
      n.onchange = () => {
        const p = catalogo.productos.find(c => c.id === x.id);
        x.cantidad = Math.max(1, Math.min(Math.trunc(Number(n.value)) || 1, p ? disponible(p) : x.cantidad)); pintar();
      };
      return fila(x.nombre, 'Bs ' + (x.precio * x.cantidad).toFixed(2), n, el('button', '×', { className: 'rojo', onclick: () => { carrito.splice(i, 1); pintar(); } }));
    }));
    $('total').textContent = total().toFixed(2);
    $('cobrar').disabled = !carrito.length;

    const cola = leer(COLA, []);
    $('enviar').textContent = 'Enviar pendientes (' + cola.length + ')';
    $('enviar').disabled = !cola.length || enviando;
    $('pendientes').replaceChildren(...cola.map(v => fila(
      'Bs ' + v.total.toFixed(2) + ' · ' + new Date(v.fecha_venta_offline).toLocaleString('es-BO'),
      v.detalle + (v.error ? ' — ' + v.error : ''),
      el('button', 'Descartar', { className: 'rojo', onclick: () => {
        if (!confirm('¿Descartar esta venta? No se registrará en el sistema.')) return;
        guardar(COLA, leer(COLA, []).filter(y => y.transaction_id !== v.transaction_id)); pintar();
      } }))));
  }

  function cobrar() {
    if (!carrito.length || !catalogo) return;
    const t = total();
    const venta = {
      transaction_id: uuid(), es_nota_venta: true, total: t, fecha_venta_offline: new Date().toISOString(),
      productos: carrito.map(x => ({ id: x.id, cantidad: x.cantidad, precio: x.precio })),
      [$('pago').value]: t,
      detalle: carrito.map(x => x.cantidad + ' × ' + x.nombre).join(', '),
      usuario: catalogo.usuario.id,
    };
    try { guardar(COLA, [...leer(COLA, []), venta]); }
    catch { return aviso('No se pudo guardar en este equipo (memoria llena). Anote la venta a mano.'); }
    carrito = []; $('buscar').value = ''; aviso('Venta guardada.'); pintar(); $('buscar').focus();
    if (navigator.onLine) enviar();
  }

  const quitar = id => guardar(COLA, leer(COLA, []).filter(v => v.transaction_id !== id));
  const anotar = (id, error) => guardar(COLA, leer(COLA, []).map(v => (v.transaction_id === id ? { ...v, error } : v)));

  async function enviar() {
    if (enviando || !leer(COLA, []).length) return;
    enviando = true; pintar();
    let ok = 0;
    try {
      // Las ventas se registran a nombre de quien las cobró.
      const r0 = await fetch('/api/ventas/offline-datos', { cache: 'no-store' });
      if (r0.status === 401) return aviso('Su sesión venció. Inicie sesión y vuelva para enviar las ventas; no se pierden.');
      const yo = await r0.json();
      if (!yo.success) return aviso(yo.message || yo.error || 'No se pudo enviar.');
      for (const v of leer(COLA, [])) {
        if (v.usuario !== yo.usuario.id) { anotar(v.transaction_id, 'La cobró otro usuario: debe enviarla desde su sesión.'); continue; }
        const { detalle, usuario, error, ...cuerpo } = v;
        const r = await fetch('/api/ventas/emitir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.success) { quitar(v.transaction_id); ok++; }
        else if (j.code === 'DUPLICATE_TRANSACTION') anotar(v.transaction_id, 'El sistema ya la recibió: verifíquela en el Historial y descártela aquí.');
        else anotar(v.transaction_id, j.message || j.error || 'Error ' + r.status);
      }
      const quedan = leer(COLA, []).length;
      aviso(ok + ' venta(s) enviada(s).' + (quedan ? ' Quedan ' + quedan + ' por revisar.' : ''));
    } catch {
      aviso('Sin conexión: las ventas quedan guardadas.');
    } finally {
      enviando = false;
      if (ok) await actualizar(true); else pintar();
    }
  }

  $('buscar').addEventListener('input', pintar);
  $('buscar').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const c = coincidencias();
    if (c.length === 1) { agregar(c[0]); $('buscar').value = ''; pintar(); }
  });
  $('cobrar').onclick = cobrar;
  $('enviar').onclick = enviar;
  $('actualizar').onclick = () => actualizar(false);
  addEventListener('online', () => { conexion(); enviar(); });
  addEventListener('offline', conexion);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/offline/sw.js', { scope: '/offline/' }).catch(() => aviso('Este navegador no permite abrir la pantalla sin conexión.'));

  conexion(); pintar();
  actualizar(true).then(enviar);
})();
