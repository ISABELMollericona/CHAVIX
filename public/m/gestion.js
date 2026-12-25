'use strict';
/* CHAVIX Móvil — inventario manual (ingresos, salidas, descarte de lotes) y finanzas (cobrar, pagar, flujo de caja). */

const hoyLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/* Hoja de formulario genérica: campos = [{n, l, t:'text|number|date|select|textarea', v, opts:[[valor,texto]], req}] */
function hojaForm(titulo, campos, textoOk, onSubmit) {
  const ov = document.createElement('div'); ov.className = 'sheet';
  ov.innerHTML = `<div class="sheet-in"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h2>${esc(titulo)}</h2><button class="btn ghost" id="hf-x" style="padding:6px 12px">${ico('x')}</button></div>
    ${campos.map(c => `<label>${esc(c.l)}${c.req ? ' *' : ''}</label>${c.t === 'select' ? `<select class="input" data-n="${c.n}">${c.opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(c.v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`
      : c.t === 'textarea' ? `<textarea class="input" data-n="${c.n}" rows="2">${esc(c.v ?? '')}</textarea>`
        : `<input class="input" data-n="${c.n}" type="${c.t || 'text'}" ${c.t === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} value="${esc(c.v ?? '')}">`}`).join('')}
    <div class="err" id="hf-e"></div><button class="btn block" id="hf-ok">${esc(textoOk)}</button></div>`;
  document.body.appendChild(ov);
  $('#hf-x', ov).onclick = () => ov.remove();
  $('#hf-ok', ov).onclick = async () => {
    const d = {}; ov.querySelectorAll('[data-n]').forEach(i => { d[i.dataset.n] = i.value; });
    for (const c of campos) if (c.req && !String(d[c.n] ?? '').trim()) return ($('#hf-e', ov).textContent = `Falta: ${c.l}`);
    $('#hf-ok', ov).disabled = true;
    try { await onSubmit(d); ov.remove(); } catch (e) { $('#hf-e', ov).textContent = msgError(e); $('#hf-ok', ov).disabled = false; }
  };
}

/* ============================ INVENTARIO MANUAL ============================ */
const MOT_INGRESO = [['ajuste', 'Ajuste de inventario'], ['devolucion_proveedor', 'Devolución de proveedor'], ['donacion', 'Donación recibida'], ['merma', 'Reposición por merma']];
const MOT_SALIDA = [['ajuste', 'Ajuste de inventario'], ['descarte', 'Descarte'], ['donacion', 'Donación entregada'], ['merma', 'Merma']];
const RAZON_DESCARTE = [['vencimiento', 'Vencimiento'], ['dano', 'Daño'], ['merma', 'Merma'], ['robo', 'Robo / pérdida'], ['obsoleto', 'Obsoleto'], ['otro', 'Otro']];

function viewInvForm(tipo) {
  const app = $('#app'); const titulo = { ingreso: 'Ingreso de inventario', salida: 'Salida de inventario', descarte: 'Descartar lote' }[tipo];
  let prod = null, lotes = [];
  const pintar = () => {
    const escrito = [...app.querySelectorAll('input[id^="f-"], select[id^="f-"]:not(#f-lote)')].map(i => [i.id, i.value]);
    app.innerHTML = shell('movimientos', titulo, `<button class="back" onclick="location.hash='#/movimientos'">${ico('left')} Volver</button><div class="card" style="max-width:560px">
      <label>Producto *</label><div class="row" id="b-prod" style="margin:0"><div class="main"><div class="t">${esc(prod ? nomP(prod.Nombre_comercial, prod.Concentracion) : 'Seleccionar producto')}</div><div class="s">${prod ? 'Stock actual ' + num(prod.stock) : ''}</div></div><span class="chev">${ico('right')}</span></div>
      ${tipo !== 'ingreso' && prod ? `<label>Lote${tipo === 'descarte' ? ' *' : ' (opcional)'}</label><select class="input" id="f-lote">${tipo === 'salida' ? '<option value="">— Automático / sin lote —</option>' : ''}${lotes.map(l => `<option value="${l.id}">Lote ${esc(l.numero_lote)} · vence ${fecha(l.fecha_vencimiento)} · ${num(l.cantidad_actual)} u.</option>`).join('')}</select>` : ''}
      <label>Cantidad *</label><input class="input" id="f-cant" type="number" inputmode="numeric" min="1" step="1">
      ${tipo === 'ingreso' ? `<label>Motivo *</label><select class="input" id="f-mot">${MOT_INGRESO.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
        <label>N° de lote *</label><input class="input" id="f-lote-n"><label>Vencimiento del lote *</label><input class="input" id="f-venc" type="date"><label>Costo unitario (Bs)</label><input class="input" id="f-costo" type="number" inputmode="decimal" step="any" min="0">
        <label>Documento de referencia</label><input class="input" id="f-doc">` : ''}
      ${tipo === 'salida' ? `<label>Motivo *</label><select class="input" id="f-mot">${MOT_SALIDA.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><label>Documento de referencia</label><input class="input" id="f-doc"><label>Documento de autorización <small>(obligatorio si el medicamento es controlado)</small></label><input class="input" id="f-aut">` : ''}
      ${tipo === 'descarte' ? `<label>Razón *</label><select class="input" id="f-mot">${RAZON_DESCARTE.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><label>Documento de autorización *</label><input class="input" id="f-doc">` : ''}
      <label>Observación</label><input class="input" id="f-obs" maxlength="500"><div class="err" id="f-e"></div><button class="btn block" id="f-go">Registrar</button></div>`);
    bindShell();
    escrito.forEach(([id, v]) => { const i = $('#' + id); if (i) i.value = v; });
    $('#b-prod').onclick = () => elegirProducto(async p => {
      prod = p; lotes = [];
      if (tipo !== 'ingreso') { try { lotes = (await api('/inventario/lotes/' + p.id)).lotes; } catch (e) { toast(msgError(e)); } }
      pintar();
    });
    $('#f-go').onclick = async () => {
      const e = $('#f-e'); e.textContent = '';
      const cant = parseInt($('#f-cant').value, 10);
      if (!prod) return (e.textContent = 'Seleccione el producto.');
      if (!(cant >= 1)) return (e.textContent = 'Indique una cantidad válida.');
      let ruta, body;
      if (tipo === 'ingreso') {
        if (!$('#f-lote-n').value.trim() || !$('#f-venc').value) return (e.textContent = 'El ingreso necesita número de lote y fecha de vencimiento.');
        ruta = '/inventario/ingreso'; body = { id_producto: prod.id, cantidad: cant, motivo: $('#f-mot').value, documento_referencia: $('#f-doc').value || null, observacion: $('#f-obs').value || null };
        body.numero_lote = $('#f-lote-n').value.trim(); body.fecha_vencimiento = $('#f-venc').value;
        if ($('#f-costo').value) body.costo_unitario = +$('#f-costo').value;
      } else if (tipo === 'salida') {
        const aut = $('#f-aut').value.trim();
        ruta = '/inventario/salida'; body = { id_producto: prod.id, cantidad: cant, motivo: $('#f-mot').value, documento_referencia: $('#f-doc').value || null, documento_autorizacion: aut || null,
          observacion: [$('#f-obs').value, aut && 'Autorización: ' + aut].filter(Boolean).join(' | ') || null };
        if ($('#f-lote').value) body.id_lote = +$('#f-lote').value;
      } else {
        if (!$('#f-lote').value) return (e.textContent = 'Elija el lote a descartar.');
        if (!$('#f-doc').value.trim()) return (e.textContent = 'Indique el documento de autorización.');
        ruta = '/inventario/descarte'; body = { id_lote: +$('#f-lote').value, cantidad: cant, razon: $('#f-mot').value, documento_autorizacion: $('#f-doc').value, observacion: $('#f-obs').value || null };
      }
      if (!confirm(`¿Registrar ${titulo.toLowerCase()} de ${cant} u. de ${nomP(prod.Nombre_comercial, prod.Concentracion)}?`)) return;
      $('#f-go').disabled = true;
      try { const r = await apiPost(ruta, body); toast(r.message || 'Registrado'); location.hash = '#/movimientos'; } catch (er) { e.textContent = msgError(er); $('#f-go').disabled = false; }
    };
  };
  pintar();
}

/* ============================ FINANZAS ============================ */
const MEDIOS = [['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['TARJETA', 'Tarjeta'], ['CHEQUE', 'Cheque']];

function viewFinanzas() {
  const app = $('#app'); const tab = store.get('tab_fin', 'cobrar');
  app.innerHTML = shell('finanzas', 'Finanzas', `<div class="tabs"><button data-t="cobrar">Por cobrar</button><button data-t="pagar">Por pagar</button><button data-t="flujo">Flujo de caja</button></div><div id="fin"></div>`);
  bindShell(); let seq = 0;
  const dibujar = async t => {
    const mi = ++seq; store.set('tab_fin', t); app.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $('#fin').innerHTML = loading;
    try { if (t === 'flujo') await flujo(mi); else await cuentas(t, mi); } catch (e) { if (mi === seq) $('#fin').innerHTML = errBox(e.message); }
  };
  const vivo = mi => mi === seq;

  async function cuentas(t, mi) {
    const cobrar = t === 'cobrar'; // CHAVIX filtra por fecha de creación con <= hoy (sin hora) y deja fuera lo creado hoy: se pide hasta mañana y desde el inicio.
    const man = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const j = await api((cobrar ? '/finanzas/cobrar' : '/finanzas/pagar') + `?fecha_desde=2000-01-01&fecha_hasta=${man}`); if (!vivo(mi)) return;
    const lista = (j.cuentas?.data || []); const tot = j.totales || {};
    $('#fin').innerHTML = `<div class="grid stats" style="margin-bottom:12px">${Object.entries(tot).slice(0, 4).map(([k, v]) => `<div class="card stat"><small>${esc(k.replace(/_/g, ' '))}</small><b>${typeof v === 'number' || /^[\d.]+$/.test(String(v)) ? bs(v) : esc(v)}</b></div>`).join('')}</div>
      <div class="list cols">${lista.map(c => { const quien = cobrar ? (c.cliente?.nombre || 'Cliente') : (c.proveedor?.nombre_fiscal || c.proveedor?.razon_social || 'Proveedor');
        const doc = cobrar ? (c.factura?.numero_factura || c.id_factura) : (c.compra?.nro_factura || c.id_compra);
        return `<div class="row" style="flex-wrap:wrap"><div class="main"><div class="t">${esc(quien)}</div><div class="s">Doc. ${esc(doc || '—')} · vence ${fecha(c.fecha_vencimiento)} · ${esc(c.estado)}</div></div>
          <div class="r"><b>${bs(c.monto_pendiente)}</b><span class="s">de ${bs(c.monto_original)}</span></div>
          ${+c.monto_pendiente > 0 ? `<button class="btn ghost" data-pagar="${c.id}" data-pend="${c.monto_pendiente}" style="flex:1 1 100%;padding:9px">${cobrar ? 'Registrar cobro' : 'Registrar pago'}</button>` : ''}</div>`; }).join('') || `<div class="empty">No hay cuentas ${cobrar ? 'por cobrar' : 'por pagar'}.</div>`}</div>`;
    $('#fin').querySelectorAll('[data-pagar]').forEach(b => (b.onclick = () => hojaForm(cobrar ? 'Registrar cobro' : 'Registrar pago', [
      { n: 'monto', l: 'Monto (Bs)', t: 'number', v: b.dataset.pend, req: true }, { n: 'medio_pago', l: 'Medio de pago', t: 'select', opts: MEDIOS, v: 'EFECTIVO' },
      { n: 'referencia_pago', l: 'Referencia' }, { n: 'numero_documento', l: 'N° de documento' }], 'Registrar', async d => {
      if (+d.monto > +b.dataset.pend + 0.005) throw new Error('El monto excede lo pendiente.');
      const r = await apiPost(cobrar ? '/finanzas/cobrar/pago' : '/finanzas/pagar/pago', { [cobrar ? 'id_cuenta_por_cobrar' : 'id_cuenta_por_pagar']: +b.dataset.pagar, monto: +d.monto, medio_pago: d.medio_pago, referencia_pago: d.referencia_pago || null, numero_documento: d.numero_documento || null });
      toast(r.message || 'Registrado'); dibujar(t);
    })));
  }

  async function flujo(mi) {
    const man = new Date(Date.now() + 864e5).toISOString().slice(0, 10); // incluye los movimientos de hoy en cualquier motor de base de datos
    const j = await api('/finanzas/flujo?fecha_hasta=' + man); if (!vivo(mi)) return; const m = j.movimientos || []; const r = j.resumen || {};
    $('#fin').innerHTML = `<div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn" id="fl-in" style="flex:1">＋ Ingreso</button><button class="btn ghost" id="fl-out" style="flex:1">− Salida</button></div>
      ${Object.keys(r).length ? `<div class="grid stats" style="margin-bottom:12px">${Object.entries(r).slice(0, 4).map(([k, v]) => `<div class="card stat"><small>${esc(k.replace(/_/g, ' '))}</small><b>${typeof v === 'object' ? '' : bs(v)}</b></div>`).join('')}</div>` : ''}
      <div class="list cols">${m.slice(0, 80).map(x => `<div class="row"><div class="main"><div class="t">${esc(x.deudor_acreedor || x.tipo_documento)}</div><div class="s">${esc(x.tipo_documento)} · ${fecha(x.fecha)} · ${esc(x.metodo_pago || '')}${x.glosa ? ' · ' + esc(x.glosa) : ''}</div></div>
        <div class="r"><b style="color:${+x.ingreso > 0 ? 'var(--c-good)' : 'var(--c-bad)'}">${+x.ingreso > 0 ? '+' : '−'}${bs(+x.ingreso > 0 ? x.ingreso : x.salida)}</b></div></div>`).join('') || '<div class="empty">Sin movimientos este mes.</div>'}</div>`;
    const manual = (ent) => hojaForm(ent ? 'Ingreso manual' : 'Salida manual', [{ n: 'fecha', l: 'Fecha', t: 'date', v: hoyLocal(), req: true }, { n: 'deudor_acreedor', l: ent ? 'Recibido de' : 'Pagado a', req: true }, { n: 'concepto', l: 'Concepto' },
      { n: 'glosa', l: 'Detalle', t: 'textarea' }, { n: 'metodo_pago', l: 'Método de pago', t: 'select', opts: [['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['QR', 'QR'], ['TARJETA', 'Tarjeta'], ['CHEQUE', 'Cheque']], v: 'EFECTIVO' }, { n: 'monto', l: 'Monto (Bs)', t: 'number', req: true }], 'Registrar', async d => {
      const r2 = await apiPost(ent ? '/finanzas/flujo/ingreso' : '/finanzas/flujo/salida', { ...d, monto: +d.monto, responsable: state.user?.nombre || null }); toast('Registrado'); dibujar('flujo'); return r2;
    });
    $('#fl-in').onclick = () => manual(true); $('#fl-out').onclick = () => manual(false);
  }
  app.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => dibujar(b.dataset.t)));
  dibujar(tab);
}

Object.assign(window.RUTAS, { 'inv-ingreso': () => viewInvForm('ingreso'), 'inv-salida': () => viewInvForm('salida'), 'inv-descarte': () => viewInvForm('descarte'), finanzas: viewFinanzas });
