'use strict';
/* CHAVIX Móvil — PWA sin dependencias. */
const APP_VERSION = '1.13.0'; // debe coincidir con version.json y sw.js

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bs = n => 'Bs ' + Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = n => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const fecha = s => { let t = String(s).replace(' ', 'T'); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += 'T00:00:00'; /* fecha sola = hora local (si no, se mostraba el día anterior en Bolivia) */ const d = new Date(t); return isNaN(d) ? esc(s) : d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }); };
const store = {
  get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  del: k => { try { localStorage.removeItem(k); } catch { /* */ } },
};
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2800);
}
const nomP = (n, c) => (c && !String(n).includes(c) ? n + ' ' + c : n || '');
/* Presentación · marca (la «línea»; si el producto no tiene marca se muestra el laboratorio) */
const lineaProd = p => [p.Presentacion || p.Nombre_generico, p.marca || p.laboratorio].filter(Boolean).join(' · ') || p.codigo || '';
const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- apariencia (se configura en Más > Configuración) ---------- */
const ACENTOS = [['teal', 'Verde azulado', '#0f766e'], ['blue', 'Azul', '#2563eb'], ['green', 'Verde', '#16803c'], ['purple', 'Violeta', '#7c3aed'], ['rose', 'Rosa', '#d6336c'], ['orange', 'Naranja', '#c2410c']];
const pref = (k, validos, d) => { const v = store.get(k); return validos.includes(v) ? v : d; };
const prefs = () => ({ tema: pref('tema', ['auto', 'light', 'dark'], 'auto'), acento: pref('acento', ACENTOS.map(a => a[0]), 'teal'), tam: pref('tam', ['normal', 'large', 'xlarge'], 'normal'), fuente: pref('fuente', ['sistema', 'clasica', 'legible', 'serif'], 'sistema'), dens: pref('dens', ['normal', 'compact'], 'normal') });
function aplicarTema() {
  const p = prefs(), root = document.documentElement;
  const put = (a, v, off) => (v === off ? root.removeAttribute(a) : root.setAttribute(a, v));
  put('data-theme', p.tema, 'auto'); put('data-accent', p.acento, 'teal'); put('data-size', p.tam, 'normal'); put('data-font', p.fuente, 'sistema'); put('data-density', p.dens, 'normal');
  const oscuro = p.tema === 'dark' || (p.tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = getComputedStyle(root).getPropertyValue('--brand').trim() || '#0f766e';
  if (m && oscuro) m.content = '#0f141c';
}
function setPref(k, v) { store.set(k, v); aplicarTema(); }
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', aplicarTema);

/* ---------- API ---------- */
const state = { token: store.get('token'), user: store.get('user'), alertas: store.get('alertas_n', 0) };
const base = () => (store.get('server') || location.origin).replace(/\/+$/, '') + '/api/movil';

async function api(path, { method = 'GET', body } = {}) {
  const key = 'cache:' + path;
  try {
    await DEV.ready; // identificación del dispositivo (licencia por dispositivo)
    const r = await fetch(base() + path, {
      method,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Device-Id': DEV.id(), ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let j = {};
    try { j = await r.json(); } catch { /* respuesta no JSON */ }
    if (r.status === 401 && state.token) { logout(true); throw new Error('Sesión vencida'); }
    if (r.status === 403 && /^(DISPOSITIVO_|LICENCIA_)/.test(j.code || '') && !path.startsWith('/dispositivo')) {
      store.set('bloqueo', { code: j.code, message: j.message }); // dispositivo sin activar, bloqueado o licencia inválida
      if (location.hash !== '#/activar') { location.hash = '#/activar'; render(); }
      throw new Error(j.message || 'Dispositivo no autorizado');
    }
    if (!r.ok) { const det = j.errors ? ' ' + Object.values(j.errors).flat().join(' ') : ''; const er = new Error((j.message || j.error || 'Error ' + r.status) + det); er.code = j.code; er.status = r.status; throw er; }
    $('#offline-banner').hidden = true;
    if (method === 'GET') store.set(key, j);
    return j;
  } catch (e) {
    if (e instanceof TypeError && method === 'GET') { // sin red
      const c = store.get(key);
      if (c) { $('#offline-banner').hidden = false; return c; }
    }
    throw e instanceof TypeError ? new Error('No se pudo conectar con el servidor') : e;
  }
}

/* ---------- sesión ---------- */
function logout(expired) {
  if (!expired && state.token) api('/logout', { method: 'POST' }).catch(() => {});
  state.token = state.user = null; store.del('token'); store.del('user');
  location.hash = '#/login'; render();
  if (expired) toast('Sesión vencida, ingrese de nuevo');
}

/* ---------- iconos ---------- */
const I = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6"/>',
  truck: '<path d="M2 6h11v11H2zM13 10h4l4 4v3h-8"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  print: '<path d="M6 9V3h12v6"/><path d="M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><path d="M6 14h12v7H6z"/>',
  rows: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  rowsc: '<path d="M4 5h16M4 9h16M4 13h16M4 17h16M4 21h16"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M8 8v8M12 8v8M16 8v8"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  sliders: '<path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  pdf: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
};
const ico = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const svg = k => `<svg viewBox="0 0 24 24">${I[k]}</svg>`;

/* ---------- vistas ---------- */
const TABS = [['inicio', 'Inicio', 'home'], ['vender', 'Vender', 'cart'], ['productos', 'Productos', 'box'], ['compras', 'Compras', 'truck'], ['mas', 'Más', 'menu']];
const MAS = ['ventas', 'clientes', 'alertas', 'caja', 'proveedores', 'cuentas', 'config', 'cotizaciones', 'notas', 'devoluciones', 'servidor', 'movimientos', 'finanzas', 'inv-ingreso', 'inv-salida', 'inv-descarte', 'usuarios', 'reportes', 'caja-chica', 'roles', 'rol', 'contabilidad', 'asiento', 'siat'];

function shell(tab, title, inner) {
  return `<div class="shell">
    <header class="topbar"><h1>${esc(title)}</h1>
      <button class="ico-btn" id="b-refresh" title="Actualizar" aria-label="Actualizar">${ico('refresh')}</button>
      <button class="ico-btn" id="b-logout" title="Salir" aria-label="Salir">${ico('power')}</button></header>
    <main>${inner}</main>
    <nav class="nav">${TABS.map(([h, l, ic]) => `<a href="#/${h}" class="${tab === h || (h === 'mas' && MAS.includes(tab)) ? 'on' : ''}">${svg(ic)}<span>${l}</span>${h === 'mas' && state.alertas ? `<i class="dot">${state.alertas > 99 ? '99+' : state.alertas}</i>` : ''}</a>`).join('')}</nav>
  </div>`;
}
const loading = '<div class="spin" aria-label="Cargando"></div>';
const errBox = m => `<div class="empty">${ico('alert')}<br>${esc(m)}<br><br><button class="btn ghost" onclick="render()">Reintentar</button></div>`;
const estadoBadge = e => { const u = String(e || '').toUpperCase(); const c = u.includes('ANUL') ? 'bad' : u.includes('PEND') || u.includes('RECH') || u.includes('OBSERV') ? 'warn' : ''; return `<span class="badge ${c}">${esc(e || '—')}</span>`; };

function viewLogin() {
  $('#app').innerHTML = `<div class="login"><form class="login-card" id="f-login" autocomplete="on">
    <div class="logo"><img src="icons/icon-192.png" alt=""><b>CHAVIX</b></div>
    <p class="sub">Sistema de facturación e inventario</p>
    <label for="u">Usuario o correo *</label><input class="input" id="u" name="username" autocomplete="username" autocapitalize="none" required>
    <label for="p">Contraseña *</label><input class="input" id="p" name="password" type="password" autocomplete="current-password" required>
    <div id="srv" ${store.get('server') ? '' : 'hidden'}><label for="s">Servidor</label><input class="input" id="s" type="url" placeholder="https://mi-servidor.com" value="${esc(store.get('server') || '')}"></div>
    <div class="err" id="e"></div>
    <button class="btn block" id="go">Ingresar</button>
    <button type="button" class="link" id="b-srv">Configurar servidor</button>
    <p class="sub" style="margin:14px 0 0;text-align:center">v${APP_VERSION}</p></form></div>`;
  $('#b-srv').onclick = () => { $('#srv').hidden = false; $('#s').focus(); };
  if (window.verificarDispositivo) window.verificarDispositivo(); // si el dispositivo no está activado, va a la pantalla de activación
  $('#f-login').onsubmit = async ev => {
    ev.preventDefault();
    const s = $('#s').value.trim(); s ? store.set('server', s) : store.del('server');
    $('#go').disabled = true; $('#go').textContent = 'Ingresando…'; $('#e').textContent = '';
    try {
      const j = await api('/login', { method: 'POST', body: { usuario: $('#u').value.trim(), password: $('#p').value } });
      state.token = j.token; state.user = j.usuario; store.set('token', j.token); store.set('user', j.usuario);
      location.hash = '#/inicio'; render();
    } catch (e) { $('#e').textContent = e.message; $('#go').disabled = false; $('#go').textContent = 'Ingresar'; }
  };
}

async function viewInicio() {
  const app = $('#app'); app.innerHTML = shell('inicio', 'Inicio', loading);
  try {
    const d = await api('/panel');
    state.alertas = (d.stock_bajo || 0) + (d.por_vencer || 0); store.set('alertas_n', state.alertas);
    app.innerHTML = shell('inicio', 'Inicio', `
      <p class="sub" style="margin:0 0 14px">Hola, <b>${esc((state.user?.nombre || '').split(' ')[0] || 'usuario')}</b></p>
      <div class="grid stats">
        <div class="card stat good"><small>Ventas hoy</small><b>${bs(d.hoy.total)}</b><span>${d.hoy.cantidad} facturas</span></div>
        <div class="card stat"><small>Ventas del mes</small><b>${bs(d.mes.total)}</b><span>${d.mes.cantidad} facturas</span></div>
        <div class="card stat warn click" data-go="alertas"><small>Stock bajo</small><b>${d.stock_bajo}</b><span>productos</span></div>
        <div class="card stat bad click" data-go="alertas"><small>Por vencer (30 d)</small><b>${d.por_vencer}</b><span>lotes</span></div>
      </div>
      <div class="sec"><h2>Últimas facturas</h2><a href="#/ventas">Ver todas</a></div>
      <div class="list cols">${d.ultimas.length ? d.ultimas.map(rowFactura).join('') : '<div class="empty">Sin facturas</div>'}</div>`);
    app.querySelectorAll('[data-go]').forEach(e => (e.onclick = () => (location.hash = '#/' + e.dataset.go)));
    bindShell();
  } catch (e) { app.innerHTML = shell('inicio', 'Inicio', errBox(e.message)); bindShell(); }
}

const rowFactura = f => `<a class="row" href="#/venta/${f.id}"><div class="main"><div class="t">${esc(f.cliente)}</div><div class="s">N° ${esc(f.numero ?? f.id)} · ${fecha(f.fecha)}</div></div><div class="r"><b>${bs(f.total)}</b>${estadoBadge(f.estado)}</div></a>`;

/* Lista paginada genérica con buscador */
function viewLista({ tab, title, path, ph, row, extra = '', scan = false, empty, param = 'q' }) {
  const app = $('#app');
  app.innerHTML = shell(tab, title, `
    <div class="search"><input class="input" id="q" type="search" placeholder="${ph}" value="${esc(store.get('q:' + tab, ''))}" autocomplete="off">${scan ? `<button class="btn" id="b-scan" aria-label="Escanear">${ico('scan')}</button>` : ''}</div>${extra}
    <div id="lst" class="list cols"></div><div id="more"></div>`);
  bindShell();
  const lstEl = $('#lst'), moreEl = $('#more');
  let page = 1, q = $('#q').value, seq = 0;
  const sep = path.includes('?') ? '&' : '?';
  async function load(reset) {
    const mi = ++seq; // solo cuenta la respuesta de la última consulta (antes se ignoraban búsquedas hechas mientras cargaba otra)
    if (reset) { page = 1; lstEl.innerHTML = loading; moreEl.innerHTML = ''; }
    try {
      let j = await api(`${path}${sep}${param}=${encodeURIComponent(q)}&page=${page}`);
      if (mi !== seq) return;
      if (Array.isArray(j)) j = { data: j }; // algunos listados devuelven un arreglo simple (sin paginar)
      else if (!j.data) { j.data = (j.proveedores || []).filter(x => !q || JSON.stringify(x).toLowerCase().includes(q.toLowerCase())); }
      if (j.current_page) { j.pagina = j.current_page; j.ultima = j.last_page; } // paginador de Laravel
      if (reset) lstEl.innerHTML = '';
      if (reset && !j.data.length) lstEl.innerHTML = `<div class="empty">${empty}</div>`;
      lstEl.insertAdjacentHTML('beforeend', j.data.map(row).join(''));
      moreEl.innerHTML = j.pagina < j.ultima ? '<button class="btn ghost more" id="b-more">Cargar más</button>' : '';
      if ($('#b-more')) $('#b-more').onclick = () => { page++; load(false); };
    } catch (e) { if (mi === seq) lstEl.innerHTML = errBox(e.message); }
  }
  $('#q').oninput = debounce(() => { q = $('#q').value.trim(); store.set('q:' + tab, q); load(true); });
  if (scan) $('#b-scan').onclick = () => escanear(code => { $('#q').value = code; q = code; load(true); });
  load(true);
}

const viewProductos = () => viewLista({
  tab: 'productos', title: 'Productos', path: '/productos', ph: 'Nombre, código o código de barras', scan: true, empty: 'No se encontraron productos',
  extra: '<a class="btn block" href="#/producto-nuevo" style="margin:0 0 12px">＋ Nuevo producto</a>',
  row: p => { const bajo = p.Cant_min_inventario > 0 && p.stock <= p.Cant_min_inventario;
    return `<a class="row" href="#/producto/${p.id}"><div class="main"><div class="t">${esc(nomP(p.Nombre_comercial, p.Concentracion))}</div><div class="s">${esc(lineaProd(p))}</div></div><div class="r"><b>${bs(p.Precio_venta)}</b><span class="badge ${p.stock <= 0 ? 'bad' : bajo ? 'warn' : ''}">Stock ${num(p.stock)}</span></div></a>`; },
});

const viewVentas = () => viewLista({
  tab: 'ventas', title: 'Ventas', path: '/facturas', ph: 'N° de factura, cliente o NIT', row: rowFactura, empty: 'No hay facturas',
});

const viewClientes = () => viewLista({
  tab: 'clientes', title: 'Clientes', path: '/clientes', ph: 'Nombre o NIT / CI', empty: 'No hay clientes',
  row: c => `<div class="row"><div class="main"><div class="t">${esc(c.nombre)}</div><div class="s">${esc(c.nit_ci || '')}${c.complemento ? '-' + esc(c.complemento) : ''}${c.correo ? ' · ' + esc(c.correo) : ''}</div></div>${c.telefono ? `<a class="btn ghost" style="padding:8px 12px" href="tel:${esc(c.telefono)}" aria-label="Llamar">${ico('phone')}</a>` : ''}</div>`,
});

async function viewProducto(id) {
  const app = $('#app'); app.innerHTML = shell('productos', 'Producto', loading); bindShell();
  try {
    const { producto: p } = await api('/productos/' + encodeURIComponent(id));
    const hoy = Date.now();
    app.innerHTML = shell('productos', 'Producto', `<button class="back" onclick="history.back()">${ico('left')} Volver</button>
      <div class="two"><div class="card"><h2>${esc(nomP(p.nombre, p.concentracion))}</h2><p class="sub" style="margin:4px 0 16px">${esc(p.generico || '')}</p>
        <div class="big">${bs(p.precio)}</div>
        <dl class="kv" style="margin-top:16px"><dt>Stock disponible</dt><dd>${num(p.stock)}</dd><dt>Stock mínimo</dt><dd>${num(p.stock_minimo)}</dd>
        <dt>Presentación</dt><dd>${esc(p.presentacion || '—')}</dd><dt>Laboratorio / línea</dt><dd>${esc(p.laboratorio || '—')}</dd>${p.marca && p.marca !== p.laboratorio ? `<dt>Marca</dt><dd>${esc(p.marca)}</dd>` : ''}<dt>Código</dt><dd>${esc(p.codigo || '—')}</dd><dt>Cód. barras</dt><dd>${esc(p.barras || '—')}</dd></dl></div>
      <div><div class="sec" style="margin-top:0"><h2>Lotes</h2></div><div class="list">${p.lotes.length ? p.lotes.map(l => {
        const dias = Math.ceil((new Date(l.fecha_vencimiento) - hoy) / 864e5);
        return `<div class="row"><div class="main"><div class="t">Lote ${esc(l.numero_lote)}</div><div class="s">Vence ${fecha(l.fecha_vencimiento)}</div></div><div class="r"><b>${num(l.cantidad_actual)}</b><span class="badge ${dias < 0 ? 'bad' : dias <= 90 ? 'warn' : ''}">${dias < 0 ? 'Vencido' : dias + ' días'}</span></div></div>`; }).join('') : '<div class="empty">Sin lotes con stock</div>'}</div></div></div>`);
    bindShell();
    if (window.accionesProducto) window.accionesProducto(p);
  } catch (e) { app.innerHTML = shell('productos', 'Producto', errBox(e.message)); bindShell(); }
}

async function viewVenta(id) {
  const app = $('#app'); app.innerHTML = shell('ventas', 'Factura', loading); bindShell();
  try {
    const { factura: f } = await api('/facturas/' + encodeURIComponent(id));
    app.innerHTML = shell('ventas', 'Factura N° ' + (f.numero ?? f.id), `<button class="back" onclick="history.back()">${ico('left')} Volver</button>
      <div class="two"><div class="card"><div class="big">${bs(f.total)}</div><div style="margin:6px 0 16px">${estadoBadge(f.estado)}</div>
        <dl class="kv"><dt>Cliente</dt><dd>${esc(f.cliente)}</dd><dt>NIT / CI</dt><dd>${esc(f.nit || '—')}</dd><dt>Fecha</dt><dd>${fecha(f.fecha)}</dd>
        <dt>Forma de pago</dt><dd>${esc(f.forma_pago || '—')}</dd><dt>Vendedor</dt><dd>${esc(f.usuario || '—')}</dd><dt>Estado SIAT</dt><dd>${esc(f.estado_siat || '—')}</dd></dl>
        ${f.cuf ? `<p class="sub" style="word-break:break-all;margin:14px 0 0;font-size:11px">CUF: ${esc(f.cuf)}</p>` : ''}</div>
      <div><div class="sec" style="margin-top:0"><h2>Detalle</h2></div><div class="list">${f.detalles.map(d => `<div class="row"><div class="main"><div class="t">${esc(d.producto)}</div><div class="s">${num(d.cantidad)} × ${bs(d.precio)}</div></div><div class="r"><b>${bs(d.subtotal)}</b></div></div>`).join('')}</div></div></div>`);
    bindShell();
    if (window.accionesFactura) window.accionesFactura(f);
  } catch (e) { app.innerHTML = shell('ventas', 'Factura', errBox(e.message)); bindShell(); }
}

async function viewAlertas() {
  const app = $('#app'); app.innerHTML = shell('alertas', 'Alertas', loading); bindShell();
  try {
    const d = await api('/alertas');
    state.alertas = d.stock_bajo.length + d.por_vencer.length; store.set('alertas_n', state.alertas);
    const tab = store.get('tab_alertas', 'bajo');
    const draw = t => {
      store.set('tab_alertas', t);
      const bajo = t === 'bajo';
      $('#al').innerHTML = bajo
        ? (d.stock_bajo.map(p => `<a class="row" href="#/producto/${p.id}"><div class="main"><div class="t">${esc(p.nombre)}</div><div class="s">Mínimo ${num(p.minimo)}</div></div><div class="r"><span class="badge ${p.stock <= 0 ? 'bad' : 'warn'}">Stock ${num(p.stock)}</span></div></a>`).join('') || `<div class="empty">${ico('ok')}<br>Sin productos con stock bajo</div>`)
        : (d.por_vencer.map(l => `<a class="row" href="#/producto/${l.id}"><div class="main"><div class="t">${esc(l.nombre)}</div><div class="s">Lote ${esc(l.lote)} · ${num(l.cantidad)} u.</div></div><div class="r"><span class="badge warn">${fecha(l.vence)}</span></div></a>`).join('') || `<div class="empty">${ico('ok')}<br>Sin lotes por vencer</div>`);
      app.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    };
    app.innerHTML = shell('alertas', 'Alertas', `<div class="tabs"><button data-t="bajo">Stock bajo (${d.stock_bajo.length})</button><button data-t="vencer">Por vencer (${d.por_vencer.length})</button></div><div id="al" class="list cols"></div>`);
    app.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => draw(b.dataset.t)));
    draw(tab); bindShell();
  } catch (e) { app.innerHTML = shell('alertas', 'Alertas', errBox(e.message)); bindShell(); }
}

/* ---------- escáner de código de barras ---------- */
async function escanear(alEncontrar) {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
    const c = prompt('Este dispositivo no soporta cámara para escanear.\nEscriba el código de barras:');
    if (c) alEncontrar(c.trim());
    return;
  }
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:#000d;z-index:80;display:flex;flex-direction:column;justify-content:center;padding:16px;gap:12px';
  ov.innerHTML = '<video id="cam" playsinline muted></video><button class="btn ghost" style="color:#fff;border-color:#fff6">Cancelar</button>';
  document.body.appendChild(ov);
  let stream, activo = true;
  const parar = () => { activo = false; stream?.getTracks().forEach(t => t.stop()); ov.remove(); };
  ov.querySelector('button').onclick = parar;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('#cam', ov); v.srcObject = stream; await v.play();
    const det = new BarcodeDetector();
    (async function ciclo() {
      while (activo) {
        try { const r = await det.detect(v); if (r.length) { parar(); alEncontrar(r[0].rawValue); return; } } catch { /* siguiente cuadro */ }
        await new Promise(r => setTimeout(r, 250));
      }
    })();
  } catch { parar(); toast('No se pudo abrir la cámara'); }
}

/* ---------- enrutador ---------- */
function bindShell() {
  const o = $('#b-logout'); if (o) o.onclick = () => confirm('¿Cerrar sesión?') && logout();
  const r = $('#b-refresh'); if (r) r.onclick = () => { checkUpdate(true); render(); };
}
function render() {
  // Contenedor nuevo en cada pantalla: lo que una pantalla anterior termine de cargar después se escribe en el viejo (ya desconectado).
  const viejo = document.getElementById('app'); if (viejo) { const nuevo = document.createElement('div'); nuevo.id = 'app'; viejo.replaceWith(nuevo); }
  const [, ruta = '', arg] = (location.hash || '').split('/');
  if (!state.token) {
    if (ruta === 'activar' && window.RUTAS?.activar) return window.RUTAS.activar();
    if (ruta !== 'login') location.hash = '#/login';
    return viewLogin();
  }
  window.scrollTo(0, 0);
  switch (ruta) {
    case 'productos': return viewProductos();
    case 'producto': return viewProducto(arg);
    case 'ventas': return viewVentas();
    case 'venta': return viewVenta(arg);
    case 'clientes': return viewClientes();
    case 'alertas': return viewAlertas();
    default: if (window.RUTAS && window.RUTAS[ruta]) return window.RUTAS[ruta](arg);
      if (ruta !== 'inicio') location.hash = '#/inicio'; return viewInicio();
  }
}
window.addEventListener('hashchange', render);
window.render = render;

/* ---------- actualizaciones en red ---------- */
let swReg = null;
function mostrarActualizacion() { $('#update-banner').hidden = false; document.body.classList.add('has-update'); }
async function checkUpdate(manual) {
  try {
    if (swReg) await swReg.update();
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const { version } = await r.json();
    if (version && version !== APP_VERSION && !swReg?.waiting) mostrarActualizacion();
    else if (manual) toast(swReg?.waiting ? 'Nueva versión lista' : 'Ya tiene la última versión (' + APP_VERSION + ')');
  } catch { if (manual) toast('No se pudo buscar actualizaciones'); }
}
$('#btn-update').onclick = () => {
  if (swReg?.waiting) swReg.waiting.postMessage('SKIP_WAITING');
  else location.replace(location.pathname + '?r=' + Date.now() + location.hash);
};
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) mostrarActualizacion();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) mostrarActualizacion(); });
    });
  }).catch(() => {});
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargando) { recargando = true; location.reload(); } });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
setInterval(() => checkUpdate(), 10 * 60 * 1000);
window.addEventListener('offline', () => ($('#offline-banner').hidden = !state.token));
window.addEventListener('online', () => { $('#offline-banner').hidden = true; checkUpdate(); });

// ops.js se carga después: arrancar cuando todos los scripts estén listos
document.addEventListener('DOMContentLoaded', () => { aplicarTema(); render(); checkUpdate(); });
