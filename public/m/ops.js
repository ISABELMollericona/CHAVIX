'use strict';
/* CHAVIX Móvil — operaciones: venta/facturación, caja, compras, más. Usa las utilidades de app.js. */

const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'tx-' + Date.now() + '-' + Math.random().toString(16).slice(2));
const hoyISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }; // fecha local (con UTC, de noche salía la de mañana)
const FALLO_PERMISO = 'No tiene permiso para esta función. Pida acceso al administrador.';

async function apiPost(path, body, method = 'POST') {
  try { return await api(path, { method, body }); }
  catch (e) { e.message = e.message || FALLO_PERMISO; throw e; }
}
/* Los controladores devuelven {success:false,message|error} o errores de validación {errors:{}} */
function msgError(e) { return e && e.message ? e.message : 'Error inesperado'; }

async function abrirArchivo(path, nombre) {
  const r = await fetch(base() + path, { headers: { Authorization: 'Bearer ' + state.token } });
  if (!r.ok) throw new Error('No se pudo obtener el documento (' + r.status + ')');
  const url = URL.createObjectURL(await r.blob());
  const w = window.open(url, '_blank');
  if (!w) { const a = document.createElement('a'); a.href = url; a.download = nombre; a.click(); }
}

/* ============================ CAJA ============================ */
async function viewCaja() {
  const app = $('#app'); app.innerHTML = shell('caja', 'Caja', loading); bindShell();
  try {
    const { sesion: s } = await api('/caja/sesion-actual');
    if (!s) {
      app.innerHTML = shell('caja', 'Caja', `<div class="card"><h2>Caja cerrada</h2><p class="sub">Abra una sesión para poder vender.</p>
        <label>Efectivo de apertura (Bs)</label><input class="input" id="c-ef" type="number" inputmode="decimal" min="0" step="0.01" value="0">
        <label>Banco / QR de apertura (Bs)</label><input class="input" id="c-qr" type="number" inputmode="decimal" min="0" step="0.01" value="0">
        <div class="err" id="c-e"></div><button class="btn block" id="c-go">Abrir caja</button></div>`);
      $('#c-go').onclick = async () => {
        const ef = +$('#c-ef').value || 0, qr = +$('#c-qr').value || 0;
        try { await apiPost('/caja/abrir', { monto_apertura: r2(ef + qr), efectivo_apertura: ef, banco_qr_apertura: qr }); toast('Caja abierta'); viewCaja(); }
        catch (e) { $('#c-e').textContent = msgError(e); }
      };
    } else {
      app.innerHTML = shell('caja', 'Caja', `<div class="grid stats">
        <div class="card stat good"><small>Ventas</small><b>${bs(s.total_ventas)}</b><span>${s.cantidad_ventas} facturas</span></div>
        <div class="card stat"><small>Apertura</small><b>${bs(s.monto_apertura)}</b><span>${fecha(s.created_at || s.fecha_apertura || '')}</span></div>
        <div class="card stat"><small>Esperado en caja</small><b>${bs(s.total_esperado)}</b><span>efectivo ${bs(s.efectivo_esperado)}</span></div>
        <div class="card stat"><small>Banco / QR</small><b>${bs(s.banco_qr_esperado)}</b><span>esperado</span></div></div>
        <div class="card" style="margin-top:14px"><h2>Cerrar caja</h2>
        <label>Efectivo contado (Bs)</label><input class="input" id="c-ef" type="number" inputmode="decimal" min="0" step="0.01" value="${s.efectivo_esperado ?? 0}">
        <label>Banco / QR (Bs)</label><input class="input" id="c-qr" type="number" inputmode="decimal" min="0" step="0.01" value="${s.banco_qr_esperado ?? 0}">
        <div class="err" id="c-e"></div><button class="btn block" id="c-go" style="background:var(--red)">Cerrar caja</button></div>`);
      $('#c-go').onclick = async () => {
        if (!confirm('¿Cerrar la caja actual?')) return;
        const ef = +$('#c-ef').value || 0, qr = +$('#c-qr').value || 0;
        try { await apiPost('/caja/cerrar', { monto_cierre: r2(ef + qr), efectivo_cierre: ef, banco_qr_cierre: qr }); toast('Caja cerrada'); viewCaja(); }
        catch (e) { $('#c-e').textContent = msgError(e); }
      };
    }
  } catch (e) { app.innerHTML = shell('caja', 'Caja', errBox(e.message)); bindShell(); }
}

/* ============================ VENTA ============================ */
const cartVacio = () => ({ items: [], cliente: { id: 1, nombre: 'CONSUMIDOR FINAL', nit: '' }, dt: '%', dv: 0, metodo: 'efectivo', tarjeta: '', tid: null });
const getCart = () => ({ ...cartVacio(), ...store.get('cart', {}) });
const saveCart = c => store.set('cart', c);
function totales(c) {
  const bruto = c.items.reduce((a, i) => a + i.precio * i.cantidad, 0);
  const dv = Math.max(0, +c.dv || 0);
  const desc = c.dt === '%' ? r2(bruto * Math.min(dv, 100) / 100) : Math.min(dv, bruto);
  return { bruto: r2(bruto), desc: r2(desc), total: r2(Math.max(0, bruto - desc)), n: c.items.reduce((a, i) => a + i.cantidad, 0) };
}
function agregarAlCarrito(p) {
  const c = getCart(); const i = c.items.find(x => x.id === p.id);
  const stock = +p.stock;
  if (i) { if (i.cantidad + 1 > stock) return toast('Stock insuficiente (' + num(stock) + ')'); i.cantidad++; }
  else { if (stock < 1) return toast('Sin stock'); c.items.push({ id: p.id, nombre: nomP(p.Nombre_comercial, p.Concentracion), precio: +p.Precio_venta, cantidad: 1, stock }); }
  c.tid = null; saveCart(c); toast('Agregado: ' + p.Nombre_comercial); pintarBarra();
}
function pintarBarra() {
  const b = $('#cart-bar'); if (!b) return;
  const t = totales(getCart()); b.hidden = !t.n;
  b.innerHTML = `<span>${ico('cart')} ${t.n} artículo(s)</span><b>${bs(t.total)}</b><span>Ver ${ico('right')}</span>`;
}

function viewVender() {
  const app = $('#app');
  app.innerHTML = shell('vender', 'Nueva venta', `
    <div class="search"><input class="input" id="q" type="search" placeholder="Buscar producto o escanear" autocomplete="off"><button class="btn" id="b-scan" aria-label="Escanear">${ico('scan')}</button></div>
    <div id="lst" class="list cols"></div>
    <a class="cart-bar" id="cart-bar" href="#/carrito" hidden></a>`);
  bindShell(); pintarBarra();
  let seq = 0;
  async function buscar() {
    const q = $('#q').value.trim(); const mi = ++seq;
    $('#lst').innerHTML = loading;
    try {
      const j = await api(`/productos?q=${encodeURIComponent(q)}&solo_con_stock=1`);
      if (mi !== seq) return;
      $('#lst').innerHTML = j.data.length ? j.data.map(p => `<button class="row" data-id="${p.id}" style="text-align:left;width:100%"><div class="main"><div class="t">${esc(nomP(p.Nombre_comercial, p.Concentracion))}</div><div class="s">${esc(lineaProd(p))}</div></div><div class="r"><b>${bs(p.Precio_venta)}</b><span class="badge">Stock ${num(p.stock)}</span></div></button>`).join('') : '<div class="empty">Sin resultados con stock</div>';
      $('#lst').querySelectorAll('[data-id]').forEach(b => (b.onclick = () => agregarAlCarrito(j.data.find(p => p.id == b.dataset.id))));
    } catch (e) { $('#lst').innerHTML = errBox(e.message); }
  }
  $('#q').oninput = debounce(buscar);
  $('#b-scan').onclick = () => escanear(async code => {
    try { const { producto: p } = await api('/productos/codigo/' + encodeURIComponent(code));
      agregarAlCarrito({ id: p.id, Nombre_comercial: p.nombre, Concentracion: p.concentracion, Precio_venta: p.precio, stock: p.stock }); }
    catch (e) { toast(e.message); }
  });
  buscar();
}

async function viewCarrito() {
  const app = $('#app'); const c = getCart(); const t = totales(c);
  const metodos = [['efectivo', 'Efectivo'], ['qr', 'QR'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia']];
  app.innerHTML = shell('vender', 'Carrito', `<button class="back" onclick="location.hash='#/vender'">${ico('left')} Seguir agregando</button>
    ${c.items.length ? `<div class="two"><div><div class="list">${c.items.map((i, k) => `<div class="row"><div class="main"><div class="t">${esc(i.nombre)}</div><div class="s">${bs(i.precio)} c/u</div></div>
      <div class="qty"><button data-m="${k}" aria-label="Menos">${ico('minus')}</button><b>${i.cantidad}</b><button data-p="${k}" aria-label="Más">+</button></div><div class="r"><b>${bs(i.precio * i.cantidad)}</b></div></div>`).join('')}</div></div>
    <div class="card">
      <label>Cliente</label><div class="row" id="b-cli" style="margin:0"><div class="main"><div class="t">${esc(c.cliente.nombre)}</div><div class="s">${esc(c.cliente.nit || 'Sin NIT/CI')}</div></div><span class="chev">Cambiar ${ico('right')}</span></div>
      <label>Descuento</label><div style="display:flex;gap:8px"><input class="input" id="dv" type="number" inputmode="decimal" min="0" step="0.01" value="${c.dv || ''}" placeholder="0"><select class="input" id="dt" style="max-width:90px"><option value="%" ${c.dt === '%' ? 'selected' : ''}>%</option><option value="BS" ${c.dt === 'BS' ? 'selected' : ''}>Bs</option></select></div>
      <label>Forma de pago</label><div class="tabs" style="flex-wrap:wrap">${metodos.map(([k, l]) => `<button data-mt="${k}" class="${c.metodo === k ? 'on' : ''}" style="min-width:45%">${l}</button>`).join('')}</div>
      ${c.metodo === 'tarjeta' ? `<label>N° de tarjeta * (solo primeros y últimos 4 dígitos se usan)</label><input class="input" id="tj" inputmode="numeric" maxlength="19" value="${esc(c.tarjeta)}" placeholder="0000 0000 0000 0000">` : ''}
      ${c.metodo === 'efectivo' ? `<label>Efectivo recibido (opcional)</label><input class="input" id="rec" type="number" inputmode="decimal" min="0" step="0.01"><div class="s" id="cambio" style="margin-top:6px;color:var(--mut)"></div>` : ''}
      <dl class="kv" style="margin-top:16px"><dt>Subtotal</dt><dd>${bs(t.bruto)}</dd><dt>Descuento</dt><dd>- ${bs(t.desc)}</dd></dl>
      <div class="sec" style="margin:10px 0 0"><h2>Total</h2><div class="big">${bs(t.total)}</div></div>
      <div class="err" id="v-e"></div><button class="btn block" id="b-emitir">Emitir factura</button>
      <button class="link" id="b-vaciar" style="display:block;margin:12px auto 0">Vaciar carrito</button></div></div>` : '<div class="empty">El carrito está vacío</div>'}`);
  bindShell();
  if (!c.items.length) return;
  const guardar = fn => { const x = getCart(); fn(x); x.tid = null; saveCart(x); viewCarrito(); };
  app.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => guardar(x => { const i = x.items[+b.dataset.m]; if (--i.cantidad < 1) x.items.splice(+b.dataset.m, 1); })));
  app.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => guardar(x => { const i = x.items[+b.dataset.p]; if (i.cantidad + 1 > i.stock) toast('Stock insuficiente'); else i.cantidad++; })));
  app.querySelectorAll('[data-mt]').forEach(b => (b.onclick = () => guardar(x => (x.metodo = b.dataset.mt))));
  $('#dv').onchange = () => guardar(x => (x.dv = +$('#dv').value || 0));
  $('#dt').onchange = () => guardar(x => { x.dt = $('#dt').value; x.dv = +$('#dv').value || 0; });
  if ($('#tj')) $('#tj').onchange = () => { const x = getCart(); x.tarjeta = $('#tj').value; saveCart(x); };
  if ($('#rec')) $('#rec').oninput = () => { const v = +$('#rec').value; $('#cambio').textContent = v >= t.total ? 'Cambio: ' + bs(v - t.total) : v ? 'Falta: ' + bs(t.total - v) : ''; };
  $('#b-cli').onclick = () => elegirCliente(cl => { const x = getCart(); x.cliente = { id: cl.id, nombre: cl.nombre, nit: cl.nit_ci }; x.tid = null; saveCart(x); viewCarrito(); });
  $('#b-vaciar').onclick = () => { if (confirm('¿Vaciar el carrito?')) { saveCart(cartVacio()); viewCarrito(); } };
  $('#b-emitir').onclick = emitir;
}

function elegirCliente(alElegir) {
  const ov = document.createElement('div'); ov.className = 'sheet';
  ov.innerHTML = `<div class="sheet-in"><div class="search" style="top:0"><input class="input" id="cq" placeholder="NIT / CI o nombre" autocomplete="off"><button class="btn ghost" id="cx">${ico('x')}</button></div>
    <div id="cl" class="list"></div>
    <details style="margin-top:12px"><summary class="link">Registrar cliente nuevo</summary>
      <label>Tipo de documento *</label><select class="input" id="n-td"><option value="CI">CI</option><option value="NIT">NIT</option><option value="PAS">Pasaporte</option><option value="CEX">Cédula extranjera</option><option value="OD">Otro documento</option></select>
      <label>NIT / CI *</label><input class="input" id="n-ci" inputmode="numeric"><label>Complemento (opcional)</label><input class="input" id="n-co" maxlength="2">
      <label>Nombre o razón social *</label><input class="input" id="n-no"><label>Correo (opcional)</label><input class="input" id="n-em" type="email">
      <div class="err" id="n-e"></div><button class="btn block" id="n-go">Guardar y usar</button></details></div>`;
  document.body.appendChild(ov);
  const cerrar = () => ov.remove(); $('#cx', ov).onclick = cerrar;
  const usar = cl => { cerrar(); alElegir(cl); };
  const generico = () => `<div class="row" data-g><div class="main"><div class="t">CONSUMIDOR FINAL</div><div class="s">Sin NIT/CI</div></div></div>`;
  $('#cl', ov).innerHTML = generico();
  $('#cl', ov).onclick = e => { if (e.target.closest('[data-g]')) usar({ id: 1, nombre: 'CONSUMIDOR FINAL', nit_ci: '' }); };
  $('#cq', ov).oninput = debounce(async () => {
    const q = $('#cq', ov).value.trim(); if (!q) { $('#cl', ov).innerHTML = generico(); return; }
    try {
      const lista = await api('/clientes/buscar?q=' + encodeURIComponent(q));
      $('#cl', ov).innerHTML = generico() + lista.map(cl => `<div class="row" data-c='${esc(JSON.stringify(cl))}'><div class="main"><div class="t">${esc(cl.nombre)}</div><div class="s">${esc(cl.tipo_documento || '')} ${esc(cl.nit_ci || '')}</div></div></div>`).join('');
      $('#cl', ov).querySelectorAll('[data-c]').forEach(r => (r.onclick = () => usar(JSON.parse(r.dataset.c))));
      $('#cl', ov).querySelector('[data-g]').onclick = () => usar({ id: 1, nombre: 'CONSUMIDOR FINAL', nit_ci: '' });
    } catch (e) { toast(msgError(e)); }
  });
  $('#n-go', ov).onclick = async () => {
    try {
      const r = await apiPost('/clientes/registrar', { tipo_documento: $('#n-td', ov).value, nit_ci: $('#n-ci', ov).value.trim(), complemento: $('#n-co', ov).value.trim() || null, nombre: $('#n-no', ov).value.trim(), correo: $('#n-em', ov).value.trim() || null });
      const cl = r.cliente || r.data || r;
      if (!cl.id) throw new Error(r.message || 'No se pudo registrar el cliente');
      usar({ id: cl.id, nombre: cl.nombre || $('#n-no', ov).value, nit_ci: cl.nit_ci || $('#n-ci', ov).value });
    } catch (e) { $('#n-e', ov).textContent = msgError(e); }
  };
}

async function emitir() {
  const c = getCart(); const t = totales(c); const btn = $('#b-emitir'); const err = $('#v-e'); err.textContent = '';
  if (!c.items.length || t.total <= 0) { err.textContent = 'El total debe ser mayor a Bs 0.'; return; }
  if (c.metodo === 'tarjeta' && c.tarjeta.replace(/\D/g, '').length < 8) { err.textContent = 'Ingrese el número de tarjeta.'; return; }
  if (!confirm(`¿Emitir factura por ${bs(t.total)} a ${c.cliente.nombre}?`)) return;
  btn.disabled = true; btn.textContent = 'Emitiendo… (puede tardar)';
  try {
    const { sesion } = await api('/caja/sesion-actual');
    if (!sesion) { err.innerHTML = 'No hay caja abierta. <a href="#/caja">Abrir caja</a>'; btn.disabled = false; btn.textContent = 'Emitir factura'; return; }
    if (!c.tid) { c.tid = uuid(); saveCart(c); } // el mismo id evita facturas duplicadas si hay que reintentar
    const m = c.metodo;
    const r = await apiPost('/facturas/emitir', {
      id_usuario: state.user.id, id_sucursal: 1, total: t.total, id_cliente: c.cliente.id,
      descuento_tipo: c.dt, descuento_valor: +c.dv || 0, transaction_id: c.tid,
      monto_efectivo: m === 'efectivo' ? t.total : 0, monto_qr: m === 'qr' ? t.total : 0,
      monto_tarjeta: m === 'tarjeta' ? t.total : 0, monto_transferencia: m === 'transferencia' ? t.total : 0, monto_deposito: 0,
      numero_tarjeta: m === 'tarjeta' ? c.tarjeta : '', tipo_cambio: 1, codigo_punto_venta: 0, codigo_excepcion: 0,
      productos: c.items.map(i => ({ id: i.id, cantidad: i.cantidad, precio: i.precio, descuento_tipo: 'BS', descuento_valor: 0, es_bonificacion: false })),
    });
    saveCart(cartVacio());
    $('#app').innerHTML = shell('vender', 'Venta emitida', `<div class="card" style="text-align:center"><div style="font-size:54px;color:var(--c-good)">${ico('ok')}</div><h2>${esc(r.message || 'Factura emitida')}</h2>
      <p class="sub">N° ${esc(r.numero_factura || r.factura_id)} · ${bs(t.total)}</p>${r.siat_mensaje || r.advertencia ? `<p class="sub">${esc(r.siat_mensaje || r.advertencia)}</p>` : ''}
      <a class="btn block" href="#/venta/${r.factura_id}">Ver factura</a><a class="btn ghost block" href="#/vender">Nueva venta</a></div>`);
    bindShell();
  } catch (e) {
    err.textContent = msgError(e); btn.disabled = false; btn.textContent = 'Emitir factura';
  }
}

/* Ticket en un marco oculto: en Android abre el servicio de impresión del teléfono. */
async function imprimirTicket(id) {
  const r = await fetch(base() + `/facturas/${id}/ticket`, { headers: { Authorization: 'Bearer ' + state.token, 'X-Device-Id': DEV.id() } });
  if (!r.ok) throw new Error('No se pudo obtener el ticket (' + r.status + ')');
  const html = await r.text();
  $('#marco-ticket')?.remove();
  const marco = document.createElement('iframe');
  marco.id = 'marco-ticket';
  marco.style.cssText = 'position:fixed;left:-9999px;top:0;width:80mm;height:600px;border:0';
  marco.onload = () => setTimeout(() => { marco.contentWindow.focus(); marco.contentWindow.print(); }, 300);
  marco.srcdoc = html;
  document.body.appendChild(marco);
}

async function pdfFactura(f) {
  const r = await fetch(base() + `/facturas/${f.id}/pdf`, { headers: { Authorization: 'Bearer ' + state.token, 'X-Device-Id': DEV.id() } });
  if (!r.ok) throw new Error('No se pudo obtener el PDF (' + r.status + ')');
  return new File([await r.blob()], `factura-${f.numero}.pdf`, { type: 'application/pdf' });
}

/* Compartir el PDF por la hoja de Android (WhatsApp, impresora Bluetooth, etc.). La persona elige y confirma el envío. */
async function compartirFactura(f, archivo) {
  const texto = `Factura N° ${f.numero ?? f.id} — ${bs(f.total)}`;
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], text: texto }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    return;
  }
  // Sin compartir archivos: se descarga el PDF y se abre el chat; hay que adjuntarlo a mano.
  const numero = String(prompt('Número de WhatsApp con código de país (ej. 59170000000):', f.cliente_telefono || '') || '').replace(/\D/g, '');
  if (!numero) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(archivo); a.download = archivo.name; a.click();
  window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank');
}

/* Acciones sobre una factura emitida (PDF, imprimir, compartir, correo, anular) */
window.accionesFactura = f => {
  const main = $('main'); const anulada = String(f.estado).toUpperCase().includes('ANUL');
  main.insertAdjacentHTML('beforeend', `<div class="card" style="margin-top:14px"><div style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn" id="a-imp">${ico('print')} Imprimir ticket</button><button class="btn ghost" id="a-wa">${ico('phone')} WhatsApp</button><button class="btn ghost" id="a-pdf">${ico('pdf')} Ver PDF</button><button class="btn ghost" id="a-mail">${ico('mail')} Enviar correo</button>
    ${anulada ? '' : '<button class="btn ghost" id="a-anu" style="color:var(--c-bad)">Anular</button>'}</div><div class="err" id="a-e"></div></div>`);
  $('#a-pdf').onclick = async () => { try { await abrirArchivo(`/facturas/${f.id}/pdf`, `factura-${f.numero}.pdf`); } catch (e) { $('#a-e').textContent = msgError(e); } };
  $('#a-imp').onclick = async () => { try { await imprimirTicket(f.id); } catch (e) { $('#a-e').textContent = msgError(e); } };
  // El PDF se pide antes: Android solo permite compartir justo después del toque.
  let pdf = pdfFactura(f); pdf.catch(() => {});
  $('#a-wa').onclick = async () => {
    try { await compartirFactura(f, await pdf); }
    catch (e) { pdf = pdfFactura(f); pdf.catch(() => {}); $('#a-e').textContent = e.name === 'NotAllowedError' ? 'Toque de nuevo WhatsApp.' : msgError(e); }
  };
  $('#a-mail').onclick = async () => {
    const correo = prompt('Correo del destinatario:'); if (!correo) return;
    try { const r = await apiPost(`/facturas/${f.id}/enviar-correo`, { correo }); toast(r.message || 'Correo enviado'); } catch (e) { $('#a-e').textContent = msgError(e); }
  };
  if ($('#a-anu')) $('#a-anu').onclick = async () => {
    const cod = prompt('Motivo de anulación:\n1 = Factura mal emitida\n3 = Datos de emisión incorrectos\n4 = Factura devuelta', '1');
    if (!['1', '3', '4'].includes(String(cod).trim())) return;
    if (!confirm('¿Anular la factura N° ' + f.numero + '? Esta acción se informa a Impuestos Nacionales.')) return;
    try { const r = await apiPost(`/facturas/${f.id}/anular`, { codigo_motivo: +cod, motivo: 'Anulación desde app móvil', codigo_punto_venta: 0 }); toast(r.message || 'Factura anulada'); render(); }
    catch (e) { $('#a-e').textContent = msgError(e); }
  };
};

/* ============================ COMPRAS ============================ */
const draftCompra = () => store.get('compra', { prov: null, nro: '', fecha: hoyISO(), glosa: '', desc: 0, items: [] });
const saveDraft = d => store.set('compra', d);

function viewCompras() {
  const app = $('#app'); const tab = store.get('tab_compras', 'registro');
  app.innerHTML = shell('compras', 'Compras', `<div class="tabs"><button data-t="registro">Registradas</button><button data-t="pedidos">Pedidos</button><button data-t="cuentas">Por pagar</button></div>
    <a class="btn block" href="#/compra-nueva" style="margin:0 0 14px">${ico('plus')} Nueva compra</a><div id="cl" class="list cols"></div>`);
  bindShell();
  let seq = 0;
  const dibujar = async t => {
    const mi = ++seq;
    store.set('tab_compras', t); app.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $('#cl').innerHTML = loading;
    try {
      const j = await api(t === 'registro' ? '/compras/registro' : t === 'pedidos' ? '/compras/pedidos' : '/compras/cuentas');
      if (mi !== seq) return;
      const lista = Array.isArray(j) ? j : j.compras || [];
      $('#cl').innerHTML = lista.length ? lista.map(c => t === 'pedidos'
        ? `<div class="row"><div class="main"><div class="t">Pedido #${esc(c.id)} · ${esc(c.proveedor || 'Sin proveedor')}</div><div class="s">${fecha(c.fecha || c.created_at)}</div></div><div class="r"><b>${bs(c.total)}</b></div></div>`
        : `<div class="row"><div class="main"><div class="t">${esc(c.razon_social || 'Proveedor')}</div><div class="s">Fact. ${esc(c.nro_factura || '—')} · ${fecha(c.fecha_factura)}</div></div>
          <div class="r"><b>${bs(c.total_pagar ?? c.importe_total ?? c.total)}</b>${t === 'cuentas' ? `<span class="badge ${c.dias_mora > 0 ? 'bad' : 'warn'}">Saldo ${bs(c.total_saldo)}</span>` : ''}</div></div>`).join('')
        : '<div class="empty">Sin registros</div>';
    } catch (e) { $('#cl').innerHTML = errBox(e.message); }
  };
  app.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => dibujar(b.dataset.t)));
  dibujar(tab);
}

function viewCompraNueva() {
  const app = $('#app'); const d = draftCompra();
  const tot = () => r2(d.items.reduce((a, i) => a + i.cantidad * i.costo, 0) - (+d.desc || 0));
  app.innerHTML = shell('compras', 'Nueva compra', `<button class="back" onclick="location.hash='#/compras'">${ico('left')} Volver</button><div class="two">
    <div class="card"><label>Proveedor *</label><div class="row" id="b-prov" style="margin:0"><div class="main"><div class="t">${esc(d.prov?.nombre_fiscal || 'Seleccionar proveedor')}</div><div class="s">${esc(d.prov?.numero_documento || '')}</div></div><span class="chev">${ico('right')}</span></div>
      <label>N° de factura</label><input class="input" id="c-nro" value="${esc(d.nro)}"><label>Fecha de factura</label><input class="input" id="c-fecha" type="date" value="${esc(d.fecha)}">
      <label>Descuento (Bs)</label><input class="input" id="c-desc" type="number" inputmode="decimal" min="0" step="0.01" value="${d.desc || ''}"><label>Glosa (opcional)</label><input class="input" id="c-glosa" value="${esc(d.glosa)}"></div>
    <div><div class="sec" style="margin-top:0"><h2>Artículos * (${d.items.length})</h2><a href="#" id="b-add">${ico('plus')} Agregar</a></div>
      <div class="list" id="c-items">${d.items.map((i, k) => `<div class="row" style="flex-wrap:wrap"><div class="main" style="flex:1 1 100%"><div class="t">${esc(i.nombre)}</div></div>
        <label class="mini-l">Cantidad *<input class="input mini" data-f="cantidad" data-k="${k}" type="number" inputmode="numeric" min="1" value="${i.cantidad}"></label>
        <label class="mini-l">Costo unit. *<input class="input mini" data-f="costo" data-k="${k}" type="number" inputmode="decimal" min="0" step="0.01" value="${i.costo}"></label>
        <label class="mini-l">Lote *<input class="input mini" data-f="lote" data-k="${k}" value="${esc(i.lote || '')}"></label><label class="mini-l">Vence *<input class="input mini" data-f="vence" data-k="${k}" type="date" value="${esc(i.vence || '')}"></label>
        <button class="btn ghost" data-del="${k}" style="padding:8px 12px" aria-label="Quitar">${ico('trash')}</button></div>`).join('') || '<div class="empty">Agregue artículos</div>'}</div>
      <div class="card" style="margin-top:12px"><div class="sec" style="margin:0"><h2>Total</h2><div class="big" id="c-tot">${bs(tot())}</div></div><div class="err" id="c-e"></div><button class="btn block" id="c-go">Registrar compra</button></div></div></div>`);
  bindShell();
  const leer = () => { d.nro = $('#c-nro').value; d.fecha = $('#c-fecha').value; d.desc = +$('#c-desc').value || 0; d.glosa = $('#c-glosa').value; saveDraft(d); $('#c-tot').textContent = bs(tot()); };
  ['#c-nro', '#c-fecha', '#c-desc', '#c-glosa'].forEach(s => ($(s).oninput = leer));
  app.querySelectorAll('[data-f]').forEach(inp => (inp.oninput = () => { const i = d.items[+inp.dataset.k]; const f = inp.dataset.f; i[f] = (f === 'cantidad' || f === 'costo') ? +inp.value || 0 : inp.value; saveDraft(d); $('#c-tot').textContent = bs(tot()); }));
  app.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => { d.items.splice(+b.dataset.del, 1); saveDraft(d); viewCompraNueva(); }));
  $('#b-add').onclick = e => { e.preventDefault(); leer(); elegirProducto(p => { d.items.push({ id: p.id, nombre: nomP(p.Nombre_comercial, p.Concentracion), cantidad: 1, costo: 0, lote: '', vence: '' }); saveDraft(d); viewCompraNueva(); }); };
  $('#b-prov').onclick = () => { leer(); elegirProveedor(p => { d.prov = p; saveDraft(d); viewCompraNueva(); }); };
  $('#c-go').onclick = async () => {
    leer(); const e = $('#c-e'); e.textContent = '';
    if (!d.prov) return (e.textContent = 'Seleccione un proveedor.');
    if (!d.items.length) return (e.textContent = 'Agregue al menos un artículo.');
    if (d.items.some(i => !(i.cantidad >= 1) || !(i.costo >= 0))) return (e.textContent = 'Revise cantidades y costos.');
    if (d.items.some(i => !String(i.lote || '').trim() || !i.vence)) return (e.textContent = 'Cada artículo necesita número de lote y fecha de vencimiento.');
    $('#c-go').disabled = true;
    try {
      const r = await apiPost('/compras/registro/guardar', {
        id_proveedor: d.prov.id, nit_proveedor: d.prov.numero_documento, razon_social: d.prov.nombre_fiscal, nro_factura: d.nro || null,
        fecha_factura: d.fecha || null, glosa: d.glosa || null, descuento: d.desc || 0, total: tot(),
        articulos: d.items.map(i => ({ id: i.id, cantidad: i.cantidad, precioUnit: i.costo, numero_lote: i.lote || null, vencimiento: i.vence || null })),
      });
      store.del('compra'); toast(r.message || 'Compra registrada'); location.hash = '#/compras'; render();
    } catch (er) { e.textContent = msgError(er); $('#c-go').disabled = false; }
  };
}

function hoja(titulo, ph, buscar, fila, alElegir) {
  const ov = document.createElement('div'); ov.className = 'sheet';
  ov.innerHTML = `<div class="sheet-in"><div class="search" style="top:0"><input class="input" id="hq" placeholder="${ph}" autocomplete="off"><button class="btn ghost" id="hx">${ico('x')}</button></div><div id="hl" class="list"></div></div>`;
  document.body.appendChild(ov); $('#hx', ov).onclick = () => ov.remove();
  let seq = 0; // evita que una respuesta lenta pise a una más reciente
  const run = async () => {
    const mi = ++seq;
    $('#hl', ov).innerHTML = loading;
    try {
      const lista = await buscar($('#hq', ov).value.trim());
      if (mi !== seq) return;
      $('#hl', ov).innerHTML = lista.length ? lista.map((x, k) => `<div class="row" data-k="${k}">${fila(x)}</div>`).join('') : '<div class="empty">Sin resultados</div>';
      $('#hl', ov).querySelectorAll('[data-k]').forEach(r => (r.onclick = () => { ov.remove(); alElegir(lista[+r.dataset.k]); }));
    } catch (e) { $('#hl', ov).innerHTML = errBox(msgError(e)); }
  };
  $('#hq', ov).oninput = debounce(run); run(); $('#hq', ov).focus();
}
const elegirProducto = cb => hoja('Producto', 'Buscar producto', async q => (await api('/productos?q=' + encodeURIComponent(q))).data,
  p => `<div class="main"><div class="t">${esc(nomP(p.Nombre_comercial, p.Concentracion))}</div><div class="s">${esc(p.Presentacion || '')} · stock ${num(p.stock)}</div></div>`, cb);
const elegirProveedor = cb => hoja('Proveedor', 'Nombre o NIT del proveedor', async q => { const j = await api('/proveedores/buscar?q=' + encodeURIComponent(q)); return Array.isArray(j) ? j : j.proveedores || []; },
  p => `<div class="main"><div class="t">${esc(p.nombre_fiscal)}</div><div class="s">${esc(p.tipo_documento || '')} ${esc(p.numero_documento || '')}</div></div>`, cb);

/* ============================ MÁS / PROVEEDORES ============================ */
function viewMas() {
  const it = (h, ic, t, s) => `<a class="row" href="#/${h}"><span class="menu-ic">${ico(ic)}</span><div class="main"><div class="t">${t}</div><div class="s">${s}</div></div><span class="chev">${ico('right')}</span></a>`;
  $('#app').innerHTML = shell('mas', 'Más', `<p class="sub" style="margin:0 0 12px">${esc(state.user?.nombre || '')} · ${esc(state.user?.rol || '')}</p><div class="list cols">
    ${it('ventas', 'receipt', 'Facturas', 'Historial, PDF, anular')}${it('cotizaciones', 'edit', 'Cotizaciones', 'Crear, ver y facturar')}${it('notas', 'undo', 'Notas de crédito', 'Devolución con nota')}${it('devoluciones', 'box', 'Devoluciones', 'Registrar y autorizar')}
    ${it('caja', 'cash', 'Caja', 'Abrir y cerrar sesión')}${it('clientes', 'users', 'Clientes', 'Directorio')}
    ${it('proveedores', 'truck', 'Proveedores', 'Directorio de compras')}${it('alertas', 'bell', 'Alertas', `${state.alertas || 0} pendientes`)}${it('config', 'sliders', 'Configuración', 'Tema, colores y tamaño de texto')}${it('movimientos', 'box', 'Movimientos de inventario', 'Ingresos y salidas')}${it('finanzas', 'cash', 'Finanzas', 'Por cobrar, por pagar, flujo de caja')}${it('caja-chica', 'cash', 'Caja chica', 'Solicitar, aprobar, gastos')}${it('reportes', 'receipt', 'Reportes', 'Ventas, inventario, vencimientos')}${it('usuarios', 'users', 'Usuarios', 'Altas, roles y estado')}${it('roles', 'shield', 'Roles y permisos', 'Qué puede hacer cada rol')}${it('contabilidad', 'receipt', 'Contabilidad', 'Libro diario, mayor, balance')}${it('siat', 'shield', 'SIAT y contingencias', 'Estado, paquetes, eventos')}${it('servidor', 'db', 'Servidor y licencia', 'Dispositivo, base de datos')}</div>
    <div class="card" style="margin-top:16px"><dl class="kv"><dt>Versión</dt><dd>${APP_VERSION}</dd><dt>Servidor</dt><dd>${esc(store.get('server') || location.origin)}</dd></dl>
    <button class="btn ghost block" id="m-upd">Buscar actualizaciones</button><button class="btn ghost block" id="m-out" style="color:var(--c-bad)">Cerrar sesión</button></div>`);
  bindShell(); $('#m-upd').onclick = () => checkUpdate(true); $('#m-out').onclick = () => confirm('¿Cerrar sesión?') && logout();
}

/* ============================ CONFIGURACIÓN ============================ */
function viewConfig() {
  const p = prefs();
  const seg = (k, opts, v) => `<div class="seg" role="group">${opts.map(([val, ic, l]) => `<button type="button" data-k="${k}" data-v="${val}" aria-pressed="${v === val}" class="${v === val ? 'on' : ''}"><span class="ic">${ic}</span>${l}</button>`).join('')}</div>`;
  $('#app').innerHTML = shell('config', 'Configuración', `<button class="back" onclick="location.hash='#/mas'">${ico('left')} Volver</button>
    <div class="cfg-sec"><h2>Apariencia</h2>
      <div class="card cfg-item"><label>Tema</label><p class="hint">Elija el que sea más cómodo para sus ojos. «Automático» sigue el modo de su teléfono.</p>
        ${seg('tema', [['auto', ico('auto'), 'Automático'], ['light', ico('sun'), 'Claro'], ['dark', ico('moon'), 'Oscuro']], p.tema)}</div>
      <div class="card cfg-item"><label>Color principal</label><p class="hint">Se aplica a botones, enlaces y elementos activos.</p>
        <div class="swatches" role="group">${ACENTOS.map(([k, n, c]) => `<button type="button" class="swatch ${p.acento === k ? 'on' : ''}" data-k="acento" data-v="${k}" style="background:${c}" title="${n}" aria-label="${n}" aria-pressed="${p.acento === k}">${p.acento === k ? ico('check') : ''}</button>`).join('')}</div></div>
      <div class="card cfg-item"><label>Tamaño del texto</label><p class="hint">Aumente el tamaño si le cuesta leer.</p>
        ${seg('tam', [['normal', '<span style="font-size:1rem">Aa</span>', 'Normal'], ['large', '<span style="font-size:1.25rem">Aa</span>', 'Grande'], ['xlarge', '<span style="font-size:1.5rem">Aa</span>', 'Extra']], p.tam)}</div></div>
    <div class="cfg-sec"><h2>Tipografía y espacio</h2>
      <div class="card cfg-item"><label>Tipo de letra</label><p class="hint">Se usan fuentes ya instaladas en el dispositivo, por lo que funciona sin conexión.</p>
        <div class="seg fonts wrap" role="group">${[['sistema', 'Sistema'], ['clasica', 'Clásica'], ['legible', 'Legible'], ['serif', 'Serif']].map(([v, l]) => `<button type="button" data-k="fuente" data-v="${v}" aria-pressed="${p.fuente === v}" class="${p.fuente === v ? 'on' : ''}"><span class="sample">Aa</span>${l}</button>`).join('')}</div></div>
      <div class="card cfg-item"><label>Densidad</label><p class="hint">Compacta muestra más información por pantalla.</p>
        ${seg('dens', [['normal', ico('rows'), 'Cómoda'], ['compact', ico('rowsc'), 'Compacta']], p.dens)}</div></div>
    <div class="cfg-sec"><h2>Aplicación</h2><div class="card cfg-item"><dl class="kv"><dt>Versión</dt><dd>${APP_VERSION}</dd><dt>Servidor</dt><dd>${esc(store.get('server') || location.origin)}</dd></dl>
      <button class="btn ghost block" id="m-upd">Buscar actualizaciones</button></div></div>`);
  bindShell();
  document.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => { setPref(b.dataset.k, b.dataset.v); viewConfig(); }));
  $('#m-upd').onclick = () => checkUpdate(true);
}

function viewProveedores() {
  viewLista({ tab: 'proveedores', title: 'Proveedores', path: '/proveedores', ph: 'Nombre o NIT', empty: 'No hay proveedores',
    row: p => `<div class="row"><div class="main"><div class="t">${esc(p.nombre_fiscal)}</div><div class="s">${esc(p.tipo_documento || '')} ${esc(p.numero_documento || '')}${p.contacto ? ' · ' + esc(p.contacto) : ''}</div></div>${p.telefono ? `<a class="btn ghost" style="padding:8px 12px" href="tel:${esc(p.telefono)}" aria-label="Llamar">${ico('phone')}</a>` : ''}</div>` });
}

window.RUTAS = {
  vender: viewVender, carrito: viewCarrito, caja: viewCaja, compras: viewCompras, 'compra-nueva': viewCompraNueva, mas: viewMas, proveedores: viewProveedores, config: viewConfig,
};
