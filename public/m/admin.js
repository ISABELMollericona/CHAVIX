'use strict';
/* CHAVIX Móvil — usuarios, reportes y caja chica. */

const ESTADO_USR = e => (String(e) === '1' || String(e).toUpperCase() === 'ACTIVO' ? ['Activo', ''] : ['Inactivo', 'bad']);

/* ============================ USUARIOS ============================ */
function viewUsuarios() {
  viewLista({ tab: 'usuarios', title: 'Usuarios', path: '/usuarios', param: 'buscar', ph: 'Nombre, CI, correo o usuario', empty: 'No hay usuarios',
    extra: '<button class="btn block" id="u-nuevo" style="margin:0 0 12px">＋ Nuevo usuario</button>',
    row: u => { const [t, c] = ESTADO_USR(u.estado); return `<button class="row" data-u='${esc(JSON.stringify(u))}' style="text-align:left;width:100%"><div class="main"><div class="t">${esc((u.nombre + ' ' + (u.apellidos || '')).trim())}</div><div class="s">${esc(u.rol_nombre || '')} · ${esc(u.email || '')}</div></div><div class="r"><span class="badge ${c}">${t}</span></div></button>`; } });
  const abrir = u => formUsuario(u);
  $('#u-nuevo').onclick = () => abrir(null);
  $('#lst').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) abrir(JSON.parse(b.dataset.u)); });
}

async function formUsuario(u) {
  let roles = []; try { roles = await api('/usuarios/roles'); } catch (e) { return toast(msgError(e)); }
  const editar = !!u;
  hojaForm(editar ? 'Editar usuario' : 'Nuevo usuario', [
    { n: 'nombre', l: 'Nombre', v: u?.nombre, req: true }, { n: 'apellidos', l: 'Apellidos', v: u?.apellidos }, { n: 'ci', l: 'CI', v: u?.ci }, { n: 'username', l: 'Usuario (para ingresar)', v: u?.username },
    { n: 'email', l: 'Correo', t: 'email', v: u?.email, req: true }, { n: 'telefono', l: 'Teléfono', v: u?.telefono },
    { n: 'id_rol', l: 'Rol', t: 'select', req: true, opts: [['', '— Seleccionar rol —'], ...roles.map(r => [r.id, r.nombre])], v: u?.id_rol ?? '' },
    { n: 'estado', l: 'Estado', t: 'select', opts: [['1', 'Activo'], ['0', 'Inactivo']], v: u ? (ESTADO_USR(u.estado)[0] === 'Activo' ? '1' : '0') : '1' },
    { n: 'password', l: editar ? 'Nueva contraseña (opcional, mín. 8)' : 'Contraseña (si se deja vacía se usa el CI)', t: 'password' },
  ], editar ? 'Guardar cambios' : 'Crear usuario', async d => {
    const body = { ...d, id: u?.id }; if (!body.password) delete body.password; if (!editar) delete body.id;
    const r = await apiPost('/usuarios', body); toast(r.message || 'Guardado'); render();
  });
}

/* ============================ REPORTES ============================ */
function viewReportes() {
  const app = $('#app'); const tab = store.get('tab_rep', 'ventas');
  const man = new Date(Date.now() + 864e5).toISOString().slice(0, 10), hace = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  app.innerHTML = shell('reportes', 'Reportes', `<div class="tabs"><button data-t="ventas">Ventas</button><button data-t="inventario">Inventario</button><button data-t="venc">Vencimientos</button></div><div id="rep"></div>`);
  bindShell(); let seq = 0;
  const kpi = (l, v, cls = '') => `<div class="card stat ${cls}"><small>${l}</small><b>${v}</b></div>`;
  const dibujar = async t => {
    const mi = ++seq; store.set('tab_rep', t); app.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $('#rep').innerHTML = loading;
    try {
      if (t === 'ventas') {
        const d1 = store.get('rep_d1', hace), d2 = store.get('rep_d2', man);
        const j = await api(`/reportes/ventas?fecha_desde=${d1}&fecha_hasta=${d2}`); if (mi !== seq) return;
        const max = Math.max(1, ...(j.ventas_por_dia || []).map(x => +x.total));
        $('#rep').innerHTML = `<div style="display:flex;gap:8px;margin-bottom:12px"><div style="flex:1"><label>Desde</label><input class="input" type="date" id="r-d1" value="${d1}"></div><div style="flex:1"><label>Hasta</label><input class="input" type="date" id="r-d2" value="${d2}"></div></div>
          <div class="grid stats">${kpi('Ventas', bs(j.total_ventas), 'good')}${kpi('Facturas', num(j.cant_facturas))}${kpi('Promedio', bs(j.promedio_venta))}</div>
          <div class="two" style="margin-top:14px"><div><div class="sec" style="margin-top:0"><h2>Ventas por día</h2></div><div class="card">${(j.ventas_por_dia || []).map(x => `<div style="display:flex;align-items:center;gap:8px;margin:5px 0;font-size:13px"><span style="width:62px">${fecha(x.fecha)}</span><div style="flex:1;background:var(--line);border-radius:6px;height:10px"><div style="width:${(+x.total / max) * 100}%;background:var(--accent);height:10px;border-radius:6px"></div></div><b>${bs(x.total)}</b></div>`).join('') || '<div class="empty">Sin datos</div>'}</div></div>
          <div><div class="sec" style="margin-top:0"><h2>Productos más vendidos</h2></div><div class="list">${(j.top_productos || []).map(p => `<div class="row"><div class="main"><div class="t">${esc(p.nombre)}</div><div class="s">${num(p.cantidad)} u.</div></div><div class="r"><b>${bs(p.monto)}</b></div></div>`).join('')}</div>
          <div class="sec"><h2>Mejores clientes</h2></div><div class="list">${(j.top_clientes || []).map(c => `<div class="row"><div class="main"><div class="t">${esc(c.nombre)}</div><div class="s">${num(c.cantidad)} compras</div></div><div class="r"><b>${bs(c.total)}</b></div></div>`).join('')}</div></div></div>`;
        const re = () => { store.set('rep_d1', $('#r-d1').value); store.set('rep_d2', $('#r-d2').value); dibujar('ventas'); };
        $('#r-d1').onchange = re; $('#r-d2').onchange = re;
      } else if (t === 'inventario') {
        const j = await api('/reportes/inventario'); if (mi !== seq) return;
        $('#rep').innerHTML = `<div class="grid stats">${kpi('Productos', num(j.total_productos))}${kpi('Unidades en stock', num(j.total_items))}${kpi('Valor a costo', bs(j.valor_inventario), 'good')}${kpi('Valor a precio de venta', bs(j.valor_venta))}${kpi('Sin stock', num(j.sin_stock), 'bad')}${kpi('Stock bajo', num(j.stock_bajo), 'warn')}</div>`;
      } else {
        const j = await api('/reportes/caducidades'); if (mi !== seq) return; const p = j.productos || [];
        $('#rep').innerHTML = `<div class="grid stats" style="margin-bottom:12px">${kpi('Lotes vencidos', num(j.vencidos), 'bad')}${kpi('Por vencer', num(p.length), 'warn')}</div><div class="list cols">${p.map(x => `<div class="row"><div class="main"><div class="t">${esc(x.nombre || x.producto || x.Nombre_comercial || 'Producto')}</div><div class="s">Lote ${esc(x.numero_lote || '—')} · vence ${fecha(x.fecha_vencimiento)}</div></div><div class="r"><b>${num(x.cantidad ?? x.cantidad_actual)}</b></div></div>`).join('') || '<div class="empty">Sin lotes por vencer.</div>'}</div>`;
      }
    } catch (e) { if (mi === seq) $('#rep').innerHTML = errBox(e.message); }
  };
  app.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => dibujar(b.dataset.t)));
  dibujar(tab);
}

/* ============================ CAJA CHICA ============================ */
function viewCajaChica() {
  const app = $('#app'); const man = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  app.innerHTML = shell('caja-chica', 'Caja chica', `<button class="btn block" id="cc-nuevo" style="margin:0 0 12px">＋ Solicitar fondo</button><div id="cc">${loading}</div>`); bindShell();
  const pintar = async () => {
    try {
      const j = await api(`/finanzas/caja-chica?fecha_desde=2000-01-01&fecha_hasta=${man}`); const lista = j.cajaChica?.data || []; const t = j.totales || {};
      $('#cc').innerHTML = `<div class="grid stats" style="margin-bottom:12px">${Object.entries(t).map(([k, v]) => `<div class="card stat"><small>${esc(k)}</small><b>${bs(v)}</b></div>`).join('')}</div>
        <div class="list cols">${lista.map(c => `<div class="row" style="flex-wrap:wrap"><div class="main"><div class="t">${esc(c.beneficiario)} · ${esc(c.concepto)}</div><div class="s">${fecha(c.fecha_solicitud)} · ${esc(c.usuario?.nombre || '')}${c.numero_comprobante ? ' · ' + esc(c.numero_comprobante) : ''}</div></div>
          <div class="r"><b>${bs(c.monto_fondo)}</b><span class="badge ${c.estado === 'RECHAZADO' ? 'bad' : c.estado === 'PENDIENTE' ? 'warn' : ''}">${esc(c.estado)}</span></div>
          ${c.estado === 'PENDIENTE' ? `<div style="flex:1 1 100%;display:flex;gap:8px"><button class="btn" data-a="aprobar" data-id="${c.id}" style="flex:1;padding:9px">Aprobar</button><button class="btn ghost" data-a="rechazar" data-id="${c.id}" style="flex:1;padding:9px;color:var(--c-bad)">Rechazar</button></div>` : ''}
          ${c.estado === 'APROBADO' ? `<button class="btn ghost" data-a="gasto" data-id="${c.id}" data-fondo="${c.monto_fondo}" data-obs="${esc(c.observaciones || '')}" style="flex:1 1 100%;padding:9px">Registrar gasto</button>` : ''}</div>`).join('') || '<div class="empty">Sin solicitudes.</div>'}</div>`;
      $('#cc').querySelectorAll('[data-a]').forEach(b => (b.onclick = async () => {
        const id = b.dataset.id, a = b.dataset.a;
        if (a === 'gasto') return hojaForm('Registrar gasto', [{ n: 'monto_gasto', l: 'Monto gastado (Bs)', t: 'number', v: b.dataset.fondo, req: true }, { n: 'observaciones', l: 'Observaciones', v: b.dataset.obs }], 'Registrar', async d => {
          await apiPost(`/finanzas/caja-chica/${id}/gasto`, { monto_gasto: +d.monto_gasto, observaciones: d.observaciones || null }, 'PUT'); toast('Gasto registrado'); pintar(); });
        if (a === 'rechazar') return hojaForm('Rechazar solicitud', [{ n: 'observaciones', l: 'Motivo del rechazo', req: true }], 'Rechazar', async d => {
          await apiPost(`/finanzas/caja-chica/${id}/rechazar`, { observaciones: d.observaciones.trim() }, 'PUT'); toast('Solicitud rechazada'); pintar(); });
        if (!confirm('¿Aprobar esta solicitud?')) return;
        try { await apiPost(`/finanzas/caja-chica/${id}/${a}`, { observaciones: null }, 'PUT'); toast('Listo'); pintar(); } catch (e) { toast(msgError(e)); }
      }));
    } catch (e) { $('#cc').innerHTML = errBox(e.message); }
  };
  $('#cc-nuevo').onclick = () => hojaForm('Solicitar fondo de caja chica', [{ n: 'beneficiario', l: 'Beneficiario', req: true }, { n: 'concepto', l: 'Concepto', req: true }, { n: 'monto_fondo', l: 'Monto (Bs)', t: 'number', req: true }, { n: 'numero_comprobante', l: 'N° de comprobante' }, { n: 'observaciones', l: 'Observaciones' }], 'Solicitar', async d => {
    await apiPost('/finanzas/caja-chica', { ...d, monto_fondo: +d.monto_fondo, numero_comprobante: d.numero_comprobante || null, observaciones: d.observaciones || null }); toast('Solicitud enviada'); pintar(); });
  pintar();
}

Object.assign(window.RUTAS, { usuarios: viewUsuarios, reportes: viewReportes, 'caja-chica': viewCajaChica });
