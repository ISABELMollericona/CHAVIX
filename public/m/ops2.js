'use strict';
/* CHAVIX Móvil — cotizaciones, notas de crédito y devoluciones. Usa utilidades de app.js y ops.js. */

const MOTIVOS_DEV = [['DEFECTUOSO', 'Defectuoso'], ['CAMBIO_MARCA', 'Cambio de marca'], ['VENCIDO', 'Vencido'], ['DAÑO_EMPAQUE', 'Daño de empaque'],
  ['CANTIDAD_ERRONEA', 'Cantidad errónea'], ['NO_SOLICITADO', 'No solicitado'], ['OTRO', 'Otro']];
const badgeDe = (txt, tipo = '') => `<span class="badge ${tipo}">${esc(txt)}</span>`;

/* ---------- elegir una factura (para nota de crédito y devolución) ---------- */
const elegirFactura = cb => hoja('Factura', 'N° de factura, cliente o NIT',
  async q => (await api('/facturas?q=' + encodeURIComponent(q))).data.filter(f => !String(f.estado).toUpperCase().includes('ANUL')),
  f => `<div class="main"><div class="t">${esc(f.cliente)}</div><div class="s">N° ${esc(f.numero ?? f.id)} · ${fecha(f.fecha)}</div></div><div class="r"><b>${bs(f.total)}</b></div>`, cb);

/* ============================ COTIZACIONES ============================ */
const nuevaCot = () => ({ nit: '', nombre: '', glosa: '', desc: 0, pago: 'CONTADO', oferta: '', lugar: '', items: [] });
const getCot = () => ({ ...nuevaCot(), ...store.get('cotiz', {}) });

function viewCotizaciones() {
  viewLista({ tab: 'cotizaciones', title: 'Cotizaciones', path: '/cotizaciones', param: 'buscar', ph: 'Cliente, NIT o N° de cotización', empty: 'No hay cotizaciones',
    extra: `<a class="btn block" href="#/cotizacion-nueva" style="margin:0 0 12px">${ico('plus')} Nueva cotización</a>`,
    row: c => `<a class="row" href="#/cotizacion/${c.id}"><div class="main"><div class="t">${esc(c.nombre_cliente || 'Sin cliente')}</div><div class="s">${esc(c.nro_cotizacion)} · ${fecha(c.created_at)}</div></div><div class="r"><b>${bs(c.total)}</b>${badgeDe(c.estado || 'VIGENTE')}</div></a>` });
}

async function viewCotizacion(id) {
  const app = $('#app'); app.innerHTML = shell('cotizaciones', 'Cotización', loading); bindShell();
  try {
    const c = await api('/cotizaciones/' + encodeURIComponent(id));
    app.innerHTML = shell('cotizaciones', c.nro_cotizacion || 'Cotización', `<button class="back" onclick="location.hash='#/cotizaciones'">${ico('left')} Volver</button>
      <div class="two"><div class="card"><div class="big">${bs(c.total)}</div><div style="margin:6px 0 14px">${badgeDe(c.estado || 'VIGENTE')}</div>
        <dl class="kv"><dt>Cliente</dt><dd>${esc(c.nombre_cliente || '—')}</dd><dt>NIT / CI</dt><dd>${esc(c.nit_ci || '—')}</dd><dt>Fecha</dt><dd>${fecha(c.created_at)}</dd>
        <dt>Forma de pago</dt><dd>${esc(c.forma_pago || '—')}</dd><dt>Oferta válida</dt><dd>${esc(c.oferta_valida || '—')}</dd><dt>Entrega</dt><dd>${esc(c.lugar_entrega || '—')}</dd>
        <dt>Importe</dt><dd>${bs(c.importe)}</dd><dt>Descuento</dt><dd>${bs(c.descuento)}</dd></dl>${c.glosa ? `<p class="sub" style="margin:12px 0 0">${esc(c.glosa)}</p>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn" id="q-fact">${ico('receipt')} Facturar</button><button class="btn ghost" id="q-print">${ico('print')} Imprimir</button></div><div class="err" id="q-e"></div></div>
      <div><div class="sec" style="margin-top:0"><h2>Artículos</h2></div><div class="list">${(c.detalles || []).map(d => `<div class="row"><div class="main"><div class="t">${esc(d.nombre_producto || 'Producto #' + d.id_producto)}</div><div class="s">${num(d.cantidad)} × ${bs(d.precio_unitario)}</div></div><div class="r"><b>${bs(d.sub_total)}</b></div></div>`).join('')}</div></div></div>`);
    bindShell();
    $('#q-print').onclick = async () => { try { await abrirArchivo(`/cotizaciones/${c.id}/imprimir`, 'cotizacion.html'); } catch (e) { $('#q-e').textContent = msgError(e); } };
    $('#q-fact').onclick = () => cotizacionACarrito(c);
  } catch (e) { app.innerHTML = shell('cotizaciones', 'Cotización', errBox(e.message)); bindShell(); }
}

/* Pasa los artículos de la cotización al carrito de venta con los precios y el stock vigentes. */
async function cotizacionACarrito(c) {
  const btn = $('#q-fact'); btn.disabled = true; btn.textContent = 'Preparando…'; $('#q-e').textContent = '';
  try {
    const cart = cartVacio(); const omitidos = [];
    if (+c.descuento > 0) { cart.dt = 'BS'; cart.dv = +c.descuento; } // conserva el descuento de la cotización
    for (const d of c.detalles || []) {
      try {
        const { producto: p } = await api('/productos/' + d.id_producto);
        const cant = Math.min(+d.cantidad, Math.floor(+p.stock));
        if (cant < 1) { omitidos.push(p.nombre + ' (sin stock)'); continue; }
        if (cant < +d.cantidad) omitidos.push(`${p.nombre} (solo ${cant} de ${d.cantidad})`);
        cart.items.push({ id: p.id, nombre: nomP(p.nombre, p.concentracion), precio: +p.precio, cantidad: cant, stock: +p.stock });
      } catch { omitidos.push('Producto #' + d.id_producto); }
    }
    if (c.nit_ci) {
      try { const l = await api('/clientes/buscar?q=' + encodeURIComponent(c.nit_ci)); const cl = l.find(x => String(x.nit_ci) === String(c.nit_ci)); if (cl) cart.cliente = { id: cl.id, nombre: cl.nombre, nit: cl.nit_ci }; } catch { /* queda consumidor final */ }
    }
    if (!cart.items.length) throw new Error('Ningún artículo tiene stock disponible.');
    saveCart(cart);
    if (omitidos.length) alert('Ajustes al pasar al carrito:\n• ' + omitidos.join('\n• ') + '\n\nLos precios son los vigentes de hoy.');
    location.hash = '#/carrito';
  } catch (e) { $('#q-e').textContent = msgError(e); btn.disabled = false; btn.innerHTML = ico('receipt') + ' Facturar'; }
}

function viewCotizacionNueva() {
  const app = $('#app'); const d = getCot();
  const sub = () => r2(d.items.reduce((a, i) => a + i.cantidad * i.precio, 0)); const tot = () => r2(Math.max(0, sub() - (+d.desc || 0)));
  app.innerHTML = shell('cotizaciones', 'Nueva cotización', `<button class="back" onclick="location.hash='#/cotizaciones'">${ico('left')} Volver</button><div class="two">
    <div class="card"><label>Cliente</label><div class="row" id="b-cli" style="margin:0"><div class="main"><div class="t">${esc(d.nombre || 'Seleccionar cliente (opcional)')}</div><div class="s">${esc(d.nit || '')}</div></div><span class="chev">${ico('right')}</span></div>
      <label>Nombre del cliente</label><input class="input" id="k-nom" value="${esc(d.nombre)}"><label>NIT / CI</label><input class="input" id="k-nit" value="${esc(d.nit)}">
      <label>Forma de pago</label><input class="input" id="k-pago" value="${esc(d.pago)}"><label>Oferta válida</label><input class="input" id="k-of" placeholder="Ej. 7 días" value="${esc(d.oferta)}">
      <label>Lugar de entrega</label><input class="input" id="k-lug" value="${esc(d.lugar)}"><label>Descuento (Bs)</label><input class="input" id="k-desc" type="number" inputmode="decimal" min="0" step="0.01" value="${d.desc || ''}">
      <label>Glosa</label><input class="input" id="k-glo" value="${esc(d.glosa)}"></div>
    <div><div class="sec" style="margin-top:0"><h2>Artículos * (${d.items.length})</h2><a href="#" id="b-add">${ico('plus')} Agregar</a></div>
      <div class="list">${d.items.map((i, k) => `<div class="row" style="flex-wrap:wrap"><div class="main" style="flex:1 1 100%"><div class="t">${esc(i.nombre)}</div></div>
        <label class="mini-l">Cantidad *<input class="input mini" data-f="cantidad" data-k="${k}" type="number" inputmode="numeric" min="1" value="${i.cantidad}"></label><label class="mini-l">Precio *<input class="input mini" data-f="precio" data-k="${k}" type="number" inputmode="decimal" min="0" step="0.01" value="${i.precio}"></label>
        <button class="btn ghost" data-del="${k}" style="padding:8px 12px" aria-label="Quitar">${ico('trash')}</button></div>`).join('') || '<div class="empty">Agregue artículos</div>'}</div>
      <div class="card" style="margin-top:12px"><dl class="kv"><dt>Importe</dt><dd id="k-sub">${bs(sub())}</dd></dl><div class="sec" style="margin:10px 0 0"><h2>Total</h2><div class="big" id="k-tot">${bs(tot())}</div></div>
        <div class="err" id="k-e"></div><button class="btn block" id="k-go">Guardar cotización</button></div></div></div>`);
  bindShell();
  const leer = () => { d.nombre = $('#k-nom').value; d.nit = $('#k-nit').value; d.pago = $('#k-pago').value; d.oferta = $('#k-of').value; d.lugar = $('#k-lug').value; d.desc = +$('#k-desc').value || 0; d.glosa = $('#k-glo').value; store.set('cotiz', d); $('#k-sub').textContent = bs(sub()); $('#k-tot').textContent = bs(tot()); };
  ['#k-nom', '#k-nit', '#k-pago', '#k-of', '#k-lug', '#k-desc', '#k-glo'].forEach(s => ($(s).oninput = leer));
  app.querySelectorAll('[data-f]').forEach(inp => (inp.oninput = () => { d.items[+inp.dataset.k][inp.dataset.f] = +inp.value || 0; leer(); }));
  app.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => { leer(); d.items.splice(+b.dataset.del, 1); store.set('cotiz', d); viewCotizacionNueva(); }));
  $('#b-add').onclick = e => { e.preventDefault(); leer(); elegirProducto(p => { d.items.push({ id: p.id, nombre: nomP(p.Nombre_comercial, p.Concentracion), cantidad: 1, precio: +p.Precio_venta }); store.set('cotiz', d); viewCotizacionNueva(); }); };
  $('#b-cli').onclick = () => { leer(); elegirCliente(cl => { d.nombre = cl.nombre; d.nit = cl.nit_ci || ''; store.set('cotiz', d); viewCotizacionNueva(); }); };
  $('#k-go').onclick = async () => {
    leer(); const e = $('#k-e'); e.textContent = '';
    if (!d.items.length) return (e.textContent = 'Agregue al menos un artículo.');
    if (d.items.some(i => !(i.cantidad >= 1) || !(i.precio >= 0))) return (e.textContent = 'Revise cantidades y precios.');
    if (+d.desc > sub()) return (e.textContent = 'El descuento supera el importe.');
    $('#k-go').disabled = true;
    try {
      const r = await apiPost('/cotizaciones', { nit_ci: d.nit || null, nombre_cliente: d.nombre || null, glosa: d.glosa || null, descuento: +d.desc || 0, tipo_cambio: 6.96, forma_pago: d.pago || null,
        oferta_valida: d.oferta || null, lugar_entrega: d.lugar || null, articulos: d.items.map(i => ({ id_producto: i.id, cantidad: i.cantidad, precio_unitario: i.precio, sub_total: r2(i.cantidad * i.precio) })) });
      store.del('cotiz'); toast(r.message || 'Cotización guardada'); location.hash = '#/cotizacion/' + r.id;
    } catch (er) { e.textContent = msgError(er); $('#k-go').disabled = false; }
  };
}

/* ============================ NOTAS DE CRÉDITO ============================ */
function viewNotas() {
  viewLista({ tab: 'notas', title: 'Notas de crédito', path: '/notas?campo=nombre', param: 'buscar', ph: 'Nombre del cliente', empty: 'No hay notas',
    extra: `<a class="btn block" href="#/nota-nueva" style="margin:0 0 12px">${ico('plus')} Nueva nota de crédito</a>`,
    row: n => `<a class="row" href="#/nota/${n.id}"><div class="main"><div class="t">${esc(n.nombre_razon_social || 'Sin nombre')}</div><div class="s">Nota ${esc(n.nro_nota)} · Fact. ${esc(n.factura_no)} · ${fecha(n.fecha_nota)}</div></div><div class="r"><b>${bs(n.total_devolucion)}</b>${badgeDe(n.tipo || 'CREDITO')}</div></a>` });
}

async function viewNota(id) {
  const app = $('#app'); app.innerHTML = shell('notas', 'Nota', loading); bindShell();
  try {
    const n = await api('/notas/' + encodeURIComponent(id));
    if (n.error) throw new Error(n.error);
    const dev = (n.detalles || []).filter(d => d.seccion === 'DEVOLUCION');
    const anulada = String(n.estado_siat || '').toUpperCase() === 'ANULADA';
    app.innerHTML = shell('notas', 'Nota ' + (n.nro_nota ?? n.id), `<button class="back" onclick="location.hash='#/notas'">${ico('left')} Volver</button>
      <div class="two"><div class="card"><div class="big">${bs(n.total_devolucion)}</div><div style="margin:6px 0 14px">${badgeDe(anulada ? 'ANULADA' : (n.estado || 'ACTIVO'), anulada ? 'bad' : '')}</div>
        <dl class="kv"><dt>Cliente</dt><dd>${esc(n.nombre_razon_social || '—')}</dd><dt>NIT / CI</dt><dd>${esc(n.nit_ci_cex || '—')}</dd><dt>Factura</dt><dd>${esc(n.factura_no || '—')}</dd>
        <dt>Fecha nota</dt><dd>${fecha(n.fecha_nota)}</dd><dt>Tipo</dt><dd>${esc(n.tipo || 'CREDITO')}</dd></dl>${n.glosa_observacion ? `<p class="sub" style="margin:12px 0 0">${esc(n.glosa_observacion)}</p>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn ghost" id="n-print">${ico('print')} Imprimir</button>
        ${n.cuf ? (anulada ? '<button class="btn ghost" id="n-rev">Revertir anulación</button>' : '<button class="btn ghost" id="n-anu" style="color:var(--c-bad)">Anular</button>') : ''}</div><div class="err" id="n-e"></div></div>
      <div><div class="sec" style="margin-top:0"><h2>Artículos devueltos</h2></div><div class="list">${dev.map(d => `<div class="row"><div class="main"><div class="t">${esc(d.nombre_comercial)}</div><div class="s">${num(d.cantidad)} × ${bs(d.precio_unitario)}</div></div><div class="r"><b>${bs(d.sub_total)}</b></div></div>`).join('') || '<div class="empty">Sin artículos</div>'}</div></div></div>`);
    bindShell();
    $('#n-print').onclick = async () => { try { await abrirArchivo(`/notas/${n.id}/imprimir`, 'nota.html'); } catch (e) { $('#n-e').textContent = msgError(e); } };
    const accion = (sel, ruta, texto) => { const b = $(sel); if (b) b.onclick = async () => {
      const cod = prompt(texto + '\n1 = Factura mal emitida\n3 = Datos de emisión incorrectos\n4 = Factura devuelta', '1'); if (!['1', '3', '4'].includes(String(cod).trim())) return;
      if (!confirm('Esto se informa a Impuestos Nacionales. ¿Continuar?')) return;
      try { const r = await apiPost(`/notas/${n.id}/${ruta}`, { codigo_motivo: +cod, motivo: 'Desde app móvil' }); toast(r.message || 'Listo'); viewNota(id); } catch (e) { $('#n-e').textContent = msgError(e); } }; };
    accion('#n-anu', 'anular', 'Motivo de anulación de la nota:'); accion('#n-rev', 'revertir', 'Motivo de la reversión:');
  } catch (e) { app.innerHTML = shell('notas', 'Nota', errBox(e.message)); bindShell(); }
}

function viewNotaNueva() {
  const app = $('#app');
  app.innerHTML = shell('notas', 'Nueva nota de crédito', `<button class="back" onclick="location.hash='#/notas'">${ico('left')} Volver</button><div id="nn"><div class="card"><p class="sub">Elija la factura sobre la que se devuelve mercadería.</p><button class="btn block" id="b-fact">Seleccionar factura</button></div></div>`);
  bindShell();
  $('#b-fact').onclick = () => elegirFactura(async f => {
    $('#nn').innerHTML = loading;
    try {
      const [det, fa] = await Promise.all([api('/notas/factura/' + f.id), api('/facturas/' + f.id)]);
      const lineas = (det.detalles || []).map(d => ({ ...d, devolver: 0 }));
      if (!lineas.length) throw new Error('La factura no tiene artículos.');
      const totalFact = r2(lineas.reduce((a, d) => a + +d.sub_total, 0));
      $('#nn').innerHTML = `<div class="two"><div class="card"><dl class="kv"><dt>Factura</dt><dd>N° ${esc(fa.factura.numero ?? f.id)}</dd><dt>Cliente</dt><dd>${esc(fa.factura.cliente)}</dd><dt>NIT / CI</dt><dd>${esc(fa.factura.nit || '—')}</dd><dt>Total</dt><dd>${bs(totalFact)}</dd></dl>
        <label>Glosa / motivo</label><input class="input" id="nn-glo" placeholder="Ej. Producto devuelto por defecto"><div class="err" id="nn-e"></div></div>
        <div><div class="sec" style="margin-top:0"><h2>Cantidad a devolver *</h2></div><div class="list">${lineas.map((d, k) => `<div class="row" style="flex-wrap:wrap"><div class="main" style="flex:1 1 60%"><div class="t">${esc(d.nombre_comercial)}</div><div class="s">Vendido ${num(d.cantidad)} × ${bs(d.precio_unitario)}</div></div>
          <input class="input mini" data-k="${k}" type="number" inputmode="numeric" min="0" max="${d.cantidad}" step="1" value="0" aria-label="Cantidad a devolver"></div>`).join('')}</div>
        <div class="card" style="margin-top:12px"><div class="sec" style="margin:0"><h2>Total a devolver</h2><div class="big" id="nn-tot">${bs(0)}</div></div><button class="btn block" id="nn-go">Guardar nota</button></div></div></div>`;
      // importe cobrado por la cantidad devuelta (con el descuento de la línea)
      const imp = (d, c) => +d.cantidad ? r2(c * +d.sub_total / +d.cantidad) : 0;
      const tot = () => r2(lineas.reduce((a, d) => a + imp(d, d.devolver), 0));
      $('#nn').querySelectorAll('[data-k]').forEach(inp => (inp.oninput = () => { const d = lineas[+inp.dataset.k]; d.devolver = Math.max(0, Math.min(+d.cantidad, Math.floor(+inp.value || 0))); $('#nn-tot').textContent = bs(tot()); }));
      $('#nn-go').onclick = async () => {
        const e = $('#nn-e'); e.textContent = ''; const sel = lineas.filter(d => d.devolver > 0);
        if (!sel.length) return (e.textContent = 'Indique la cantidad de al menos un artículo.');
        if (!confirm(`¿Guardar nota de crédito por ${bs(tot())}? Los productos vuelven al inventario.`)) return;
        $('#nn-go').disabled = true;
        try {
          const r = await apiPost('/notas', {
            tipo: 'CREDITO', nit_ci_cex: fa.factura.nit || det.factura.nit || '0', nombre_razon_social: fa.factura.cliente, fecha_factura: String(fa.factura.fecha || '').slice(0, 10) || null, factura_no: String(det.factura.nro_factura ?? f.id),
            fecha_nota: hoyISO(), nota_no: '', glosa_observacion: $('#nn-glo').value, id_factura: f.id,
            importe_factura: totalFact, total_factura: totalFact, cantidad_factura: r2(lineas.reduce((a, d) => a + +d.cantidad, 0)),
            importe_devolucion: tot(), descuento_devolucion: 0, total_devolucion: tot(), cantidad_devolucion: sel.reduce((a, d) => a + d.devolver, 0),
            articulos_factura: lineas.map(({ devolver, ...d }) => d),
            articulos_devolucion: sel.map(({ devolver, ...d }) => ({ ...d, cantidad: devolver, sub_total: imp(d, devolver) })),
          });
          toast(r.message || 'Nota guardada'); location.hash = r.id ? '#/nota/' + r.id : '#/notas';
        } catch (er) { e.textContent = msgError(er); $('#nn-go').disabled = false; }
      };
    } catch (e) { $('#nn').innerHTML = errBox(msgError(e)); }
  });
}

/* ============================ DEVOLUCIONES ============================ */
const badgeDev = e => badgeDe(String(e).replace('_', ' '), /RECHAZ/.test(e) ? 'bad' : /PEND/.test(e) ? 'warn' : '');

function viewDevoluciones() {
  const app = $('#app'); let estado = store.get('dev_estado', ''); let page = 1;
  app.innerHTML = shell('devoluciones', 'Devoluciones', `<a class="btn block" href="#/devolucion-nueva" style="margin:0 0 12px">${ico('plus')} Registrar devolución</a>
    <div class="tabs" style="flex-wrap:wrap">${[['', 'Todas'], ['PENDIENTE_AUTORIZACION', 'Pendientes'], ['AUTORIZADA', 'Autorizadas'], ['RECHAZADA', 'Rechazadas']].map(([k, l]) => `<button data-e="${k}">${l}</button>`).join('')}</div>
    <div id="lst" class="list cols"></div><div id="more"></div>`);
  bindShell();
  async function cargar(reset) {
    if (reset) { page = 1; $('#lst').innerHTML = loading; $('#more').innerHTML = ''; }
    app.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.e === estado));
    try {
      const j = await api(`/devoluciones?estado=${estado}&page=${page}`);
      if (reset) $('#lst').innerHTML = '';
      if (reset && !j.data.length) $('#lst').innerHTML = '<div class="empty">No hay devoluciones</div>';
      $('#lst').insertAdjacentHTML('beforeend', j.data.map(d => `<div class="row" style="flex-wrap:wrap"><div class="main"><div class="t">${esc(nomP(d.producto?.Nombre_comercial || 'Producto #' + d.id_producto, d.producto?.Concentracion))}</div>
        <div class="s">${num(d.cantidad)} u. · ${esc(d.motivo)} · Fact. ${esc(d.factura?.numero_factura ?? d.id_factura)} · ${fecha(d.fecha_devolucion)}</div></div><div class="r">${badgeDev(d.estado)}</div>
        ${d.estado === 'PENDIENTE_AUTORIZACION' ? `<div style="flex:1 1 100%;display:flex;gap:8px"><button class="btn" data-aut="${d.id}" data-cant="${d.cantidad}" style="flex:1;padding:9px">Autorizar</button><button class="btn ghost" data-rec="${d.id}" style="flex:1;padding:9px;color:var(--c-bad)">Rechazar</button></div>` : ''}</div>`).join(''));
      $('#more').innerHTML = j.current_page < j.last_page ? '<button class="btn ghost more" id="b-more">Cargar más</button>' : '';
      if ($('#b-more')) $('#b-more').onclick = () => { page++; cargar(false); };
      $('#lst').querySelectorAll('[data-aut]').forEach(b => (b.onclick = async () => {
        const c = prompt('Cantidad a aprobar:', b.dataset.cant); if (!c) return;
        try { const r = await apiPost(`/devoluciones/${b.dataset.aut}/autorizar`, { cantidad_aprobada: +c }); toast(r.message || 'Devolución autorizada'); cargar(true); } catch (e) { toast(msgError(e)); } }));
      $('#lst').querySelectorAll('[data-rec]').forEach(b => (b.onclick = async () => {
        const m = prompt('Motivo del rechazo:'); if (!m) return;
        try { const r = await apiPost(`/devoluciones/${b.dataset.rec}/rechazar`, { motivo_rechazo: m }); toast(r.message || 'Devolución rechazada'); cargar(true); } catch (e) { toast(msgError(e)); } }));
    } catch (e) { $('#lst').innerHTML = errBox(e.message); }
  }
  app.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => { estado = b.dataset.e; store.set('dev_estado', estado); cargar(true); }));
  cargar(true);
}

function viewDevolucionNueva() {
  const app = $('#app');
  app.innerHTML = shell('devoluciones', 'Registrar devolución', `<button class="back" onclick="location.hash='#/devoluciones'">${ico('left')} Volver</button><div id="dn"><div class="card"><p class="sub">Elija la factura de la venta original.</p><button class="btn block" id="b-fact">Seleccionar factura</button></div></div>`);
  bindShell();
  $('#b-fact').onclick = () => elegirFactura(async f => {
    $('#dn').innerHTML = loading;
    try {
      const j = await api('/devoluciones/factura/' + f.id);
      const lineas = j.lineas.map(l => ({ ...l, cant: 0 }));
      $('#dn').innerHTML = `<div class="two"><div class="card"><dl class="kv"><dt>Factura</dt><dd>N° ${esc(j.numero ?? f.id)}</dd><dt>Cliente</dt><dd>${esc(f.cliente)}</dd></dl>
        <label>Motivo *</label><select class="input" id="dn-mot">${MOTIVOS_DEV.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
        <label>Observación (opcional)</label><input class="input" id="dn-obs"><div class="err" id="dn-e"></div><button class="btn block" id="dn-go">Registrar devolución</button></div>
        <div><div class="sec" style="margin-top:0"><h2>Cantidad a devolver *</h2></div><div class="list">${lineas.map((l, k) => `<div class="row" style="flex-wrap:wrap"><div class="main" style="flex:1 1 60%"><div class="t">${esc(l.nombre)}</div><div class="s">Vendido ${l.vendida} · disponible ${l.disponible}</div></div>
          <input class="input mini" data-k="${k}" type="number" inputmode="numeric" min="0" max="${l.disponible}" step="1" value="0" ${l.disponible < 1 ? 'disabled' : ''} aria-label="Cantidad a devolver"></div>`).join('')}</div></div></div>`;
      $('#dn').querySelectorAll('[data-k]').forEach(inp => (inp.oninput = () => { const l = lineas[+inp.dataset.k]; l.cant = Math.max(0, Math.min(l.disponible, Math.floor(+inp.value || 0))); }));
      $('#dn-go').onclick = async () => {
        const e = $('#dn-e'); e.textContent = ''; const sel = lineas.filter(l => l.cant > 0);
        if (!sel.length) return (e.textContent = 'Indique la cantidad de al menos un artículo.');
        $('#dn-go').disabled = true;
        try {
          const r = await apiPost('/devoluciones', { id_factura: f.id, observacion: $('#dn-obs').value, productos: sel.map(l => ({ id_producto: l.id_producto, cantidad: l.cant, motivo: $('#dn-mot').value })) });
          toast(r.message || 'Devolución registrada'); location.hash = '#/devoluciones';
        } catch (er) { e.textContent = msgError(er); $('#dn-go').disabled = false; }
      };
    } catch (e) { $('#dn').innerHTML = errBox(msgError(e)); }
  });
}

Object.assign(window.RUTAS, {
  cotizaciones: viewCotizaciones, cotizacion: viewCotizacion, 'cotizacion-nueva': viewCotizacionNueva,
  notas: viewNotas, nota: viewNota, 'nota-nueva': viewNotaNueva,
  devoluciones: viewDevoluciones, 'devolucion-nueva': viewDevolucionNueva,
});
