'use strict';
// Pantalla de venta sin internet. El catálogo y las ventas pendientes se guardan en este equipo;
// el envío lo hace sync.js (window.ChavixSync).
(() => {
  const CAT = 'chavix-off-catalogo', CARRITO = 'chavix-off-carrito';
  const PAGOS = { monto_efectivo: 'Efectivo', monto_qr: 'QR', monto_tarjeta: 'Tarjeta' };
  const S = window.ChavixSync;
  const $ = id => document.getElementById(id);
  const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch { return def; } };
  let catalogo = leer(CAT, null), carrito = leer(CARRITO, []), motivo = null, enviando = false;

  const el = (tag, texto, props) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; Object.assign(e, props || {}); return e; };
  const boton = (texto, clase, accion) => el('button', texto, { type: 'button', className: clase, onclick: accion });
  // Se abre aparte para no perder esta pantalla; al volver, el envío se reintenta solo.
  const enlace = (texto, href) => el('a', texto, { href, target: '_blank', className: 'boton' });
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'off-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  const redondo = n => Math.round(n * 100) / 100;
  const total = () => redondo(carrito.reduce((s, x) => s + x.precio * x.cantidad, 0));
  const fechaHora = f => new Date(f).toLocaleString('es-BO');
  const ventas = n => (n === 1 ? '1 venta' : n + ' ventas');

  function aviso(msg, ...acciones) {
    $('aviso').replaceChildren(...(msg ? [el('span', msg), ...acciones] : []));
    $('aviso').style.display = msg ? 'flex' : 'none';
  }

  function estadoConexion() {
    const si = navigator.onLine && S.conectado !== false;
    $('estado').textContent = si ? 'Con conexión' : 'Sin conexión';
    $('estado').style.background = si ? '#2e7d32' : '#c62828';
  }

  // Existencia guardada menos lo que ya está vendido y aún no se envió.
  function disponible(p) {
    const enCola = S.pendientes().reduce((s, v) => s + v.productos.filter(x => x.id === p.id).reduce((a, x) => a + x.cantidad, 0), 0);
    return p.existencia - enCola;
  }

  async function actualizar(silencio) {
    if (!silencio) aviso('Actualizando productos…');
    const ok = await S.actualizarCatalogo();
    catalogo = leer(CAT, null);
    pintar();
    if (silencio) return;
    if (ok) return aviso('Productos actualizados.');
    const reintentar = boton('Reintentar', 'gris', () => actualizar(false));
    if (S.ultimoError === 'sesion') aviso('Su sesión venció. Inicie sesión y vuelva a esta pantalla.', enlace('Iniciar sesión', '/login'), reintentar);
    else if (S.ultimoError === 'sin_conexion') aviso('No hay conexión con el sistema. Puede seguir vendiendo con los productos guardados. Revise el cable o el wifi.', reintentar);
    else aviso('No se pudieron actualizar los productos: ' + S.ultimoError, reintentar);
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

  // La fila tocada queda iluminada, también después de volver a dibujar la lista.
  let marcada = '';
  const clave = d => d.parentElement.id + '|' + d.querySelector('span').firstChild.textContent;
  function iluminar() {
    for (const d of document.querySelectorAll('#resultados>.fila, #carrito>.fila, #pendientes>.fila')) d.classList.toggle('activa', clave(d) === marcada);
  }
  function marcar(e) {
    const d = e.target.closest && e.target.closest('#resultados>.fila, #carrito>.fila, #pendientes>.fila');
    if (d) { marcada = clave(d); iluminar(); }
  }
  // En fase de captura: antes de que el botón de la fila redibuje la lista.
  document.addEventListener('click', marcar, true);
  document.addEventListener('focusin', marcar);

  // Qué pasa con las ventas guardadas, qué hacer y el botón para hacerlo.
  function pintarEnvio(cola) {
    const caja = $('envio');
    caja.style.display = cola.length ? 'flex' : 'none';
    if (!cola.length) return caja.replaceChildren();
    const rechazadas = cola.filter(v => v.error_codigo === 'rechazada').length;
    const acciones = [];
    let que;
    if (enviando) que = 'Enviando…';
    else if (motivo === 'sesion') { que = 'Su sesión venció: inicie sesión para enviarlas.'; acciones.push(enlace('Iniciar sesión', '/login')); }
    else if (motivo === 'caja') { que = (cola.find(v => v.error_codigo === 'caja') || {}).error || 'Falta abrir la caja para enviarlas.'; acciones.push(enlace('Abrir caja', '/modulo/ventas_cajayarqueo')); }
    else if (motivo === 'sin_conexion') que = 'No hay conexión: se enviarán solas cuando vuelva.';
    else if (rechazadas) que = 'El sistema no aceptó ' + ventas(rechazadas) + ': el motivo está en la lista de pendientes. Corríjalo en el sistema y pulse Reintentar.';
    else que = 'Se enviarán solas.';
    if (!enviando) acciones.push(boton('Reintentar', 'gris', enviar));
    caja.replaceChildren(el('span', ventas(cola.length) + ' sin enviar, guardada(s) en este equipo (no se pierden al cerrar; no borre los datos del navegador). ' + que), ...acciones);
  }

  function pintar() {
    $('copia').textContent = catalogo ? '(copia del ' + fechaHora(catalogo.fecha) + ')' : '(sin copia: conéctese y pulse Actualizar productos)';
    $('cajero').textContent = catalogo && catalogo.usuario && catalogo.usuario.nombre ? 'Cobra: ' + catalogo.usuario.nombre : '';
    try { localStorage.setItem(CARRITO, JSON.stringify(carrito)); } catch { /* el carrito sigue en pantalla */ }

    $('resultados').replaceChildren(...coincidencias().map(p => {
      const hay = disponible(p);
      const b = el('button', 'Agregar', { disabled: hay <= 0 || p.precio <= 0, onclick: () => agregar(p) });
      return fila(p.nombre + ' ' + (p.concentracion || ''), 'Bs ' + p.precio.toFixed(2) + ' · hay ' + hay, b);
    }));

    $('carrito').replaceChildren(...carrito.map((x, i) => {
      const n = el('input', null, { type: 'number', min: 1, value: x.cantidad, style: 'width:80px' });
      n.onchange = () => {
        const p = catalogo && catalogo.productos.find(c => c.id === x.id);
        x.cantidad = Math.max(1, Math.min(Math.trunc(Number(n.value)) || 1, p ? disponible(p) : x.cantidad)); pintar();
      };
      return fila(x.nombre, 'Bs ' + (x.precio * x.cantidad).toFixed(2), n, boton('×', 'rojo', () => { carrito.splice(i, 1); pintar(); }));
    }));
    $('total').textContent = total().toFixed(2);
    $('cobrar').disabled = !carrito.length;

    const cola = S.pendientes();
    $('enviar').textContent = 'Enviar pendientes (' + cola.length + ')';
    $('enviar').disabled = !cola.length || enviando;
    $('pendientes').replaceChildren(...(cola.length ? cola.map(v => fila(
      'Bs ' + v.total.toFixed(2) + ' · ' + fechaHora(v.fecha_venta_offline),
      v.detalle + (v.error ? ' — ' + v.error : ''),
      boton('Imprimir', 'gris', () => imprimir(v)),
      boton('Descartar', 'rojo', () => {
        if (!confirm('¿Descartar esta venta? No se registrará en el sistema.')) return;
        S.descartar(v.transaction_id);
      }))) : [el('small', 'No hay ventas por enviar.')]));
    pintarEnvio(cola);
    iluminar();
  }

  // Comprobante de 80 mm: documento completo, que sirve para el navegador y para las apps de escritorio y Android.
  function comprobante(v) {
    const t = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const lineas = v.lineas
      ? v.lineas.map(l => '<tr><td>' + t(l.cantidad + ' × ' + l.nombre) + '</td><td class="d">' + (l.precio * l.cantidad).toFixed(2) + '</td></tr>').join('')
      : '<tr><td colspan="2">' + t(v.detalle) + '</td></tr>';
    const pago = Object.keys(PAGOS).find(k => v[k]);
    return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Comprobante</title><style>'
      + '@page{size:80mm auto;margin:0} body{width:80mm;box-sizing:border-box;margin:0;padding:4mm;font:12px Arial,sans-serif;color:#000;background:#fff}'
      + 'h1{font-size:15px;margin:0 0 4px;text-align:center} p{margin:4px 0;text-align:center} table{width:100%;border-collapse:collapse;border-top:1px dashed #000;border-bottom:1px dashed #000}'
      + 'td{padding:2px 0;vertical-align:top} .d{text-align:right;white-space:nowrap} .g{font-size:15px;font-weight:700}'
      + '</style></head><body class="thermal"><h1>CHAVIX · Comprobante de venta</h1>'
      + '<p class="g">PENDIENTE DE ENVÍO</p><p>No es factura</p>'
      + '<p>' + t(fechaHora(v.fecha_venta_offline)) + (v.usuario_nombre ? '<br>Atendió: ' + t(v.usuario_nombre) : '') + '</p>'
      + '<table>' + lineas + '</table>'
      + '<table><tr class="g"><td>TOTAL Bs</td><td class="d">' + v.total.toFixed(2) + '</td></tr><tr><td>Pago</td><td class="d">' + (PAGOS[pago] || '') + '</td></tr></table>'
      + '<p>Código: ' + t(String(v.transaction_id).slice(-8).toUpperCase()) + '</p></body></html>';
  }

  function imprimirEnNavegador(html) {
    const anterior = $('ticket'); if (anterior) anterior.remove();
    const marco = el('iframe', null, { id: 'ticket', title: 'Comprobante', style: 'position:fixed;width:0;height:0;border:0' });
    marco.onload = () => { marco.contentWindow.focus(); marco.contentWindow.print(); };
    marco.srcdoc = html;
    document.body.appendChild(marco);
  }

  async function imprimir(v) {
    const html = comprobante(v);
    if (window.electronAPI && window.electronAPI.printSilent) {
      try {
        const deviceName = localStorage.getItem('CHAVIX-impresora-ticket') || '';
        const r = await window.electronAPI.printSilent(html, { formato: 'thermal', landscape: false, deviceName });
        if (r && r.ok) return;
      } catch { /* se usa el cuadro de impresión */ }
    }
    imprimirEnNavegador(html);
  }

  function cobrar() {
    if (!carrito.length || !catalogo) return;
    const t = total();
    const venta = {
      transaction_id: uuid(), es_nota_venta: true, total: t, fecha_venta_offline: new Date().toISOString(),
      productos: carrito.map(x => ({ id: x.id, cantidad: x.cantidad, precio: x.precio })),
      [$('pago').value]: t,
      detalle: carrito.map(x => x.cantidad + ' × ' + x.nombre).join(', '),
      lineas: carrito.map(x => ({ nombre: x.nombre, cantidad: x.cantidad, precio: x.precio })),
      usuario: catalogo.usuario.id, usuario_nombre: catalogo.usuario.nombre,
    };
    try { S.agregar(venta); }
    catch { return aviso('No se pudo guardar en este equipo (memoria llena). Anote la venta a mano y avise al encargado.'); }
    carrito = []; $('buscar').value = ''; pintar(); $('buscar').focus();
    aviso('Venta guardada en este equipo. Se envía sola al sistema.', boton('Imprimir comprobante', 'verde', () => imprimir(venta)));
    enviar();
  }

  function enviar() {
    if (!S.pendientes().length) return;
    enviando = true; pintar();
    S.sincronizar();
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
  addEventListener('chavix:cola', pintar);
  addEventListener('chavix:conexion', estadoConexion);
  addEventListener('chavix:sync', e => {
    const r = e.detail;
    enviando = false; motivo = r.motivo;
    if (r.enviadas) {
      catalogo = leer(CAT, null);
      aviso((r.enviadas === 1 ? '1 venta enviada' : r.enviadas + ' ventas enviadas') + ' al sistema.');
    }
    pintar();
  });
  addEventListener('online', () => { S.hayConexion(); actualizar(true); });
  addEventListener('offline', estadoConexion);
  // Otra pestaña actualizó los productos.
  addEventListener('storage', e => { if (e.key === CAT) { catalogo = leer(CAT, null); pintar(); } });
  setInterval(() => { if (!document.hidden) S.hayConexion(); }, 30000);

  estadoConexion(); pintar();
  S.hayConexion();
  actualizar(true);
})();
