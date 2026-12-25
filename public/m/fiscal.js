'use strict';
/* CHAVIX Móvil — roles y permisos, contabilidad y estado de SIAT / contingencias (solo consulta en SIAT). */

/* ============================ ROLES Y PERMISOS ============================ */
function viewRoles() {
  viewLista({ tab: 'roles', title: 'Roles', path: '/roles', ph: 'Buscar rol', empty: 'No hay roles',
    extra: '<button class="btn block" id="r-nuevo" style="margin:0 0 12px">＋ Nuevo rol</button>',
    row: r => `<a class="row" href="#/rol/${r.id}"><div class="main"><div class="t">${esc(r.nombre)}</div><div class="s">${num(r.usuarios_count)} usuario(s) · ${num(r.permisos_count)} permisos${r.descripcion ? ' · ' + esc(r.descripcion) : ''}</div></div><div class="r">${Number(r.estado) === 1 ? '' : '<span class="badge bad">Inactivo</span>'}</div></a>` });
  $('#r-nuevo').onclick = () => formRol(null);
}

function formRol(r) {
  hojaForm(r ? 'Editar rol' : 'Nuevo rol', [{ n: 'nombre', l: 'Nombre del rol', v: r?.nombre, req: true }, { n: 'descripcion', l: 'Descripción', v: r?.descripcion },
    { n: 'estado', l: 'Estado', t: 'select', opts: [['1', 'Activo'], ['0', 'Inactivo']], v: r ? String(r.estado) : '1' }], r ? 'Guardar' : 'Crear rol', async d => {
    const res = await apiPost('/roles', { ...d, id: r?.id || undefined }); toast(res.message || res.msg || 'Guardado'); render();
  });
}

async function viewRol(id) {
  const app = $('#app'); app.innerHTML = shell('roles', 'Permisos del rol', loading); bindShell();
  let j; try { j = await api(`/roles/${encodeURIComponent(id)}/permisos`); } catch (e) { app.innerHTML = shell('roles', 'Permisos del rol', errBox(e.message)); return bindShell(); }
  const rol = j.rol; const sel = new Set(); Object.values(j.grupos).flat().forEach(m => m.acciones.forEach(a => { if (a.activo) sel.add(a.id_permiso); }));
  const bloqueado = !rol.editable || rol.es_admin;
  app.innerHTML = shell('roles', rol.nombre, `<button class="back" onclick="location.hash='#/roles'">${ico('left')} Volver</button>
    ${rol.es_admin ? `<div class="aviso">${ico('shield')}<span>El rol de administrador tiene todos los permisos y no se modifica desde aquí.</span></div>` : !rol.editable ? `<div class="aviso">${ico('alert')}<span>No tiene privilegios para modificar este rol.</span></div>` : ''}
    <div style="display:flex;gap:8px;margin:12px 0"><button class="btn ghost" id="rl-edit" style="flex:1">Renombrar / estado</button><span class="s" style="align-self:center">${num(sel.size)} de ${num(j.total_permisos)} permisos</span></div>
    ${Object.entries(j.grupos).map(([g, mods]) => `<details class="card" style="margin-bottom:10px"><summary style="cursor:pointer;font-weight:700">${esc(g)} <span class="s">(${mods.length})</span></summary>${mods.map(m => `<div style="margin-top:12px"><div class="t" style="font-weight:600">${esc(m.nombre)}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px">${m.acciones.map(a => `<label class="chk" style="margin:0"><input type="checkbox" data-p="${a.id_permiso}" ${a.activo ? 'checked' : ''} ${bloqueado ? 'disabled' : ''}> ${esc(a.accion)}</label>`).join('')}</div></div>`).join('')}</details>`).join('')}
    ${bloqueado ? '' : '<div class="err" id="rl-e"></div><button class="btn block" id="rl-go">Guardar permisos</button>'}`);
  bindShell();
  $('#rl-edit').onclick = async () => {
    try { const actual = (await api('/roles')).find(x => x.id === rol.id); if (!actual) throw new Error('No se pudo leer el rol'); formRol(actual); } catch (e) { toast(msgError(e)); }
  };
  app.querySelectorAll('[data-p]').forEach(c => (c.onchange = () => { c.checked ? sel.add(+c.dataset.p) : sel.delete(+c.dataset.p); }));
  if ($('#rl-go')) $('#rl-go').onclick = async () => {
    if (!confirm(`¿Guardar los permisos del rol ${rol.nombre}? Afecta a sus ${rol.usuarios_count} usuario(s).`)) return;
    $('#rl-go').disabled = true;
    try { const r = await apiPost(`/roles/${id}/permisos`, { permisos: [...sel] }); toast(r.message || r.msg || 'Permisos guardados'); render(); } catch (e) { $('#rl-e').textContent = msgError(e); $('#rl-go').disabled = false; }
  };
}

/* ============================ CONTABILIDAD ============================ */
function viewContabilidad() {
  const app = $('#app'); const tab = store.get('tab_con', 'diario'); let seq = 0;
  const man = new Date(Date.now() + 864e5).toISOString().slice(0, 10), mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  app.innerHTML = shell('contabilidad', 'Contabilidad', `<div class="tabs" style="flex-wrap:wrap"><button data-t="diario">Libro diario</button><button data-t="plan">Plan de cuentas</button><button data-t="mayor">Libro mayor</button><button data-t="balance">Balance</button></div><div id="con"></div>`);
  bindShell();
  const rango = (d1, d2) => `<div style="display:flex;gap:8px;margin-bottom:12px"><div style="flex:1"><label>Desde</label><input class="input" type="date" id="c-d1" value="${d1}"></div><div style="flex:1"><label>Hasta</label><input class="input" type="date" id="c-d2" value="${d2}"></div></div>`;
  const dibujar = async t => {
    const mi = ++seq; store.set('tab_con', t); app.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#con').innerHTML = loading;
    try {
      const d1 = store.get('con_d1', mes), d2 = store.get('con_d2', man);
      const fechas = () => { store.set('con_d1', $('#c-d1').value); store.set('con_d2', $('#c-d2').value); dibujar(t); };
      if (t === 'plan') {
        const j = await api('/contabilidad/plan'); if (mi !== seq) return;
        $('#con').innerHTML = `<div class="list cols">${(j.cuentas || []).map(c => `<div class="row"><div class="main"><div class="t">${esc(c.codigo)} · ${esc(c.nombre)}</div><div class="s">${esc(c.tipo || '')} ${c.naturaleza ? '· ' + esc(c.naturaleza) : ''}</div></div></div>`).join('') || '<div class="empty">No hay cuentas registradas.</div>'}</div>`;
      } else if (t === 'diario') {
        const j = await api(`/contabilidad/diario?fecha_desde=${d1}&fecha_hasta=${d2}`); if (mi !== seq) return;
        $('#con').innerHTML = rango(d1, d2) + `<div class="list cols">${(j.asientos || []).map(a => `<a class="row" href="#/asiento/${a.id}"><div class="main"><div class="t">Asiento ${esc(a.numero_asiento)} · ${esc(a.tipo_asiento || '')}</div><div class="s">${fecha(a.fecha)} · ${esc(a.glosa || '')}</div></div><div class="r">${a.total_debe != null ? `<b>${bs(a.total_debe)}</b>` : ''}${badgeDe(a.estado || '', /ANUL/.test(a.estado) ? 'bad' : /BORRADOR|PEND/.test(a.estado) ? 'warn' : '')}</div></a>`).join('') || '<div class="empty">No hay asientos en este período.</div>'}</div>`;
        $('#c-d1').onchange = fechas; $('#c-d2').onchange = fechas;
      } else if (t === 'balance') {
        const j = await api(`/contabilidad/balance?fecha_desde=${d1}&fecha_hasta=${d2}`); if (mi !== seq) return;
        const b = j.balance || []; const sum = k => b.reduce((a, x) => a + +x[k], 0);
        $('#con').innerHTML = rango(d1, d2) + (b.length ? `<div class="grid stats" style="margin-bottom:12px"><div class="card stat"><small>Total debe</small><b>${bs(sum('total_debe'))}</b></div><div class="card stat"><small>Total haber</small><b>${bs(sum('total_haber'))}</b></div></div>` : '')
          + `<div class="list cols">${b.map(x => `<div class="row"><div class="main"><div class="t">${esc(x.codigo)} · ${esc(x.nombre)}</div><div class="s">Debe ${bs(x.total_debe)} · Haber ${bs(x.total_haber)}</div></div><div class="r"><b>${bs(+x.saldo_deudor || +x.saldo_acreedor)}</b><span class="s">${+x.saldo_deudor ? 'deudor' : +x.saldo_acreedor ? 'acreedor' : ''}</span></div></div>`).join('') || '<div class="empty">Sin movimientos contables en este período.</div>'}</div>`;
        $('#c-d1').onchange = fechas; $('#c-d2').onchange = fechas;
      } else {
        const plan = (await api('/contabilidad/plan')).cuentas || []; if (mi !== seq) return;
        const cta = store.get('con_cta', plan[0]?.id || '');
        $('#con').innerHTML = rango(d1, d2) + `<label>Cuenta</label><select class="input" id="c-cta">${plan.map(c => `<option value="${c.id}" ${String(c.id) === String(cta) ? 'selected' : ''}>${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join('') || '<option value="">Sin cuentas</option>'}</select><div id="may" style="margin-top:12px"></div>`;
        const cargar = async () => {
          const id = $('#c-cta').value; if (!id) return ($('#may').innerHTML = '<div class="empty">No hay cuentas en el plan.</div>'); store.set('con_cta', id);
          try { const j = await api(`/contabilidad/mayor?id_cuenta=${id}&fecha_desde=${$('#c-d1').value}&fecha_hasta=${$('#c-d2').value}`);
            $('#may').innerHTML = `<div class="list cols">${(j.movimientos || []).map(m => `<div class="row"><div class="main"><div class="t">${fecha(m.fecha)} · Asiento ${esc(m.numero_asiento)}</div><div class="s">${esc(m.glosa_detalle || m.glosa || '')}</div></div><div class="r"><b>${+m.debe ? 'D ' + bs(m.debe) : 'H ' + bs(m.haber)}</b></div></div>`).join('') || '<div class="empty">Sin movimientos de esta cuenta.</div>'}</div>`;
          } catch (e) { $('#may').innerHTML = errBox(e.message); }
        };
        $('#c-cta').onchange = cargar; $('#c-d1').onchange = cargar; $('#c-d2').onchange = cargar; cargar();
      }
    } catch (e) { if (mi === seq) $('#con').innerHTML = errBox(e.message); }
  };
  app.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => dibujar(b.dataset.t)));
  dibujar(tab);
}

async function viewAsiento(id) {
  const app = $('#app'); app.innerHTML = shell('contabilidad', 'Asiento', loading); bindShell();
  try {
    const { asiento: a } = await api('/contabilidad/diario/' + encodeURIComponent(id)); const det = a.detalles || [];
    app.innerHTML = shell('contabilidad', 'Asiento ' + (a.numero_asiento ?? id), `<button class="back" onclick="location.hash='#/contabilidad'">${ico('left')} Volver</button><div class="two">
      <div class="card"><dl class="kv"><dt>Fecha</dt><dd>${fecha(a.fecha)}</dd><dt>Tipo</dt><dd>${esc(a.tipo_asiento || '—')}</dd><dt>Estado</dt><dd>${esc(a.estado || '—')}</dd><dt>Glosa</dt><dd>${esc(a.glosa || '—')}</dd></dl>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">${/APROB|ANUL/.test(a.estado || '') ? '' : '<button class="btn" id="as-ap">Aprobar</button>'}${/ANUL/.test(a.estado || '') ? '' : '<button class="btn ghost" id="as-an" style="color:var(--c-bad)">Anular</button>'}</div><div class="err" id="as-e"></div></div>
      <div><div class="sec" style="margin-top:0"><h2>Detalle</h2></div><div class="list">${det.map(d => `<div class="row"><div class="main"><div class="t">${esc(d.cuenta ? (d.cuenta.codigo + ' · ' + d.cuenta.nombre) : 'Cuenta ' + d.id_cuenta)}</div><div class="s">${esc(d.glosa_detalle || '')}</div></div><div class="r"><b>${+d.debe ? 'D ' + bs(d.debe) : 'H ' + bs(d.haber)}</b></div></div>`).join('') || '<div class="empty">Sin detalle</div>'}</div></div></div>`);
    bindShell();
    const acc = (sel, ruta, txt) => { const b = $(sel); if (b) b.onclick = async () => { if (!confirm(txt)) return; try { const r = await apiPost(`/contabilidad/diario/${id}/${ruta}`, {}); toast(r.message || 'Listo'); viewAsiento(id); } catch (e) { $('#as-e').textContent = msgError(e); } }; };
    acc('#as-ap', 'aprobar', '¿Aprobar este asiento?'); acc('#as-an', 'anular', '¿Anular este asiento?');
  } catch (e) { app.innerHTML = shell('contabilidad', 'Asiento', errBox(e.message)); bindShell(); }
}

/* ============================ SIAT ============================ */
async function viewSiat() {
  const app = $('#app'); app.innerHTML = shell('siat', 'SIAT y contingencias', loading); bindShell();
  try {
    const [e, res] = await Promise.all([api('/siat/estado'), api('/siat/contingencias/resumen').catch(() => null)]);
    const vig = x => (x ? `<span class="badge ${x.vigente ? '' : 'bad'}">${x.vigente ? 'Vigente' : 'Vencido'}</span>` : '<span class="badge bad">Sin dato</span>');
    const kv = o => Object.entries(o || {}).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${num(v)}</dd>`).join('') || '<dt>—</dt><dd>sin datos</dd>';
    app.innerHTML = shell('siat', 'SIAT y contingencias', `<div class="aviso"><span>Esta pantalla solo consulta. Registrar eventos y generar, enviar o inactivar paquetes lo puede hacer un administrador con el código de 6 dígitos del correo (más abajo). Renovar CUIS/CUFD y cambiar la configuración siguen en la versión web.</span></div>
      <div class="two" style="margin-top:12px"><div class="card"><h2 style="margin-bottom:8px">Estado</h2><dl class="kv"><dt>Ambiente</dt><dd>${esc(e.ambiente_texto)}</dd><dt>Modo de venta</dt><dd>${esc(e.tipo_documento)}</dd><dt>Credenciales</dt><dd>${e.credenciales_cargadas ? 'Cargadas' : '<b style="color:var(--c-bad)">Faltan</b>'}</dd>
          <dt>CUIS</dt><dd>${vig(e.cuis)} ${esc(e.cuis?.codigo || '')}</dd><dt>CUFD</dt><dd>${vig(e.cufd)} ${esc(e.cufd?.codigo || '')}</dd><dt>CUFD vence</dt><dd>${fechaHora(e.cufd?.vence)}</dd><dt>Facturas pendientes de envío</dt><dd>${num(e.facturas_pendientes)}</dd></dl></div>
        <div class="card"><h2 style="margin-bottom:8px">Facturas por estado</h2><dl class="kv">${kv(e.facturas_por_estado_siat)}</dl><h2 style="margin:14px 0 8px">Paquetes (contingencia)</h2><dl class="kv">${kv(e.paquetes_por_estado)}</dl>
          ${res ? `<h2 style="margin:14px 0 8px">Resumen</h2><dl class="kv"><dt>Pendientes</dt><dd>${num(res.pendientes)}</dd><dt>En paquete</dt><dd>${num(res.en_paquete)}</dd><dt>Enviadas</dt><dd>${num(res.enviadas)}</dd><dt>Evento activo</dt><dd>${esc(res.evento_activo || 'Ninguno')}</dd></dl>` : ''}</div></div>
      <div id="si-acc"></div><div class="sec"><h2>Eventos recientes</h2></div><div class="list cols" id="si-ev">${loading}</div><div class="sec"><h2>Paquetes</h2></div><div class="list cols" id="si-pq">${loading}</div>`);
    bindShell();
    const accionesListas = accionesSiat(); // los botones de cada paquete dependen de si las acciones están habilitadas
    api('/siat/contingencias/eventos').then(j => { $('#si-ev').innerHTML = (j.eventos || []).slice(0, 12).map(x => `<div class="row"><div class="main"><div class="t">${esc(x.nombre || x.descripcion || 'Evento ' + x.codigo_evento)}</div><div class="s">${esc(x.fecha_inicio || '')}${x.codigo_recepcion ? ' · recep. ' + esc(x.codigo_recepcion) : ''}</div></div><div class="r">${badgeDe(x.estado_evento || '', /confirm/i.test(x.estado_evento) ? '' : 'warn')}</div></div>`).join('') || '<div class="empty">Sin eventos.</div>'; }).catch(er => ($('#si-ev').innerHTML = errBox(er.message)));
    const botonesPq = x => (window.__siatDesb > 0 && !/valid|acept|enviado/i.test(x.estado_paquete || '') ? `<div style="flex:1 1 100%;display:flex;gap:8px"><button class="btn ghost" data-pq="enviar" data-id="${x.id}" style="flex:1;padding:8px">Enviar a SIAT</button><button class="btn ghost" data-pq="inactivar" data-id="${x.id}" style="flex:1;padding:8px;color:var(--c-bad)">Inactivar</button></div>` : '');
    api('/siat/contingencias/paquetes').then(async j => { await accionesListas; $('#si-pq').innerHTML = (j.paquetes || []).slice(0, 12).map(x => `<div class="row" style="flex-wrap:wrap"><div class="main"><div class="t">Paquete #${esc(x.id)} · ${num(x.cantidad_facturas)} factura(s)</div><div class="s">${esc(x.fecha_generacion || '')}${x.mensaje_error ? ' · ' + esc(x.mensaje_error) : ''}</div></div><div class="r">${badgeDe(x.estado_paquete || '', /valid|acept/i.test(x.estado_paquete) ? '' : /observ|rechaz/i.test(x.estado_paquete) ? 'bad' : 'warn')}</div>${botonesPq(x)}</div>`).join('') || '<div class="empty">Sin paquetes.</div>';
      $('#si-pq').querySelectorAll('[data-pq]').forEach(b => (b.onclick = async () => {
        const env = b.dataset.pq === 'enviar';
        if (!confirm(env ? `¿Enviar el paquete #${b.dataset.id} a Impuestos Nacionales? Esta acción es fiscal.` : `¿Inactivar el paquete #${b.dataset.id}? Sus facturas quedarán libres para volver a empaquetarse.`)) return;
        b.disabled = true;
        try { const r = await apiPost(`/siat/accion/paquete/${b.dataset.id}` + (env ? '/enviar' : '/inactivar'), {}); if (r.success === false) throw new Error(r.error || r.message || 'SIAT respondió con error'); toast(r.message || 'Listo'); viewSiat(); } catch (er) { toast(msgError(er)); b.disabled = false; }
      })); }).catch(er => ($('#si-pq').innerHTML = errBox(er.message)));
  } catch (e) { app.innerHTML = shell('siat', 'SIAT y contingencias', errBox(e.message)); bindShell(); }
}

const MOTIVOS_SIAT = [['1', 'Corte de servicio de internet'], ['2', 'Inaccesibilidad al servicio web de Impuestos'], ['3', 'Zonas sin internet: punto de venta móvil'], ['4', 'Zonas sin internet: vendedores ambulantes'], ['5', 'Corte de energía eléctrica'], ['6', 'Virus informático o falla de software'], ['7', 'Cambio de infraestructura de sistema o hardware']];

/* Acciones de contingencia: solo administradores, con código de 6 dígitos por correo */
async function accionesSiat() {
  const box = $('#si-acc'); if (!box) return;
  let e; try { e = await api('/siat/acciones'); } catch { window.__siatDesb = 0; return; } // no administrador: no se muestra
  window.__siatDesb = e.desbloqueado;
  if (e.desbloqueado <= 0) {
    box.innerHTML = `<div class="card" style="margin-top:12px"><h2 style="margin-bottom:6px">Acciones de contingencia</h2><div class="aviso">${ico('key')}<span>Registrar eventos y generar, enviar o inactivar paquetes requiere un código de 6 dígitos que llega al correo de control <b>${esc(e.destino_codigo || '—')}</b>.</span></div>
      <button class="btn block" id="sa-pedir">${ico('mail')} Enviar código al correo</button><div class="ok-msg" id="sa-ok"></div><label for="sa-cod">Código de 6 dígitos *</label><input class="input cod" id="sa-cod" inputmode="numeric" maxlength="6" placeholder="······" autocomplete="one-time-code"><div class="err" id="sa-e"></div><button class="btn block" id="sa-hab">Habilitar acciones</button></div>`;
    $('#sa-pedir').onclick = async () => { $('#sa-pedir').disabled = true; try { const r = await apiPost('/siat/acciones/codigo', {}); $('#sa-ok').textContent = r.message; $('#sa-cod').focus(); } catch (er) { $('#sa-e').textContent = msgError(er); } setTimeout(() => { const b = $('#sa-pedir'); if (b) b.disabled = false; }, 15000); };
    $('#sa-hab').onclick = async () => { const c = $('#sa-cod').value.replace(/\D/g, ''); if (c.length !== 6) return ($('#sa-e').textContent = 'Escriba los 6 dígitos.'); try { await apiPost('/siat/acciones/verificar', { codigo: c }); toast('Acciones habilitadas'); viewSiat(); } catch (er) { $('#sa-e').textContent = msgError(er); } };
    return;
  }
  box.innerHTML = `<div class="card" style="margin-top:12px"><div class="aviso good">${ico('shield')}<span>Acciones habilitadas · quedan <b id="sa-t"></b>. <b>Son operaciones fiscales:</b> confirme cada una.</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn" id="sa-evento" style="flex:1">Registrar evento</button><button class="btn ghost" id="sa-paquete" style="flex:1">Generar paquete</button></div><button class="link" id="sa-bloq" style="margin-top:8px">Bloquear de nuevo</button><div class="err" id="sa-e2"></div></div>`;
  let seg = e.desbloqueado; const tick = () => { const t = $('#sa-t'); if (!t) return clearInterval(tm); t.textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`; if (--seg < 0) { clearInterval(tm); window.__siatDesb = 0; viewSiat(); } }; const tm = setInterval(tick, 1000); tick();
  $('#sa-bloq').onclick = async () => { await apiPost('/siat/acciones/bloquear', {}); viewSiat(); };
  $('#sa-evento').onclick = () => hojaForm('Registrar evento de contingencia', [{ n: 'codigo_motivo', l: 'Motivo', t: 'select', opts: MOTIVOS_SIAT, v: '1' }], 'Registrar evento', async d => {
    if (!confirm('¿Registrar el evento de contingencia en Impuestos Nacionales?')) throw new Error('Cancelado');
    const r = await apiPost('/siat/accion/evento', { codigo_motivo: +d.codigo_motivo }); if (r.success === false) throw new Error(r.error || r.message || 'SIAT respondió con error'); toast(r.message || 'Evento registrado'); viewSiat(); });
  $('#sa-paquete').onclick = () => hojaForm('Generar paquete', [{ n: 'cantidad', l: 'Máximo de facturas', t: 'number', v: '500' }], 'Generar', async d => {
    const r = await apiPost('/siat/accion/paquete', { cantidad: Math.max(1, Math.min(500, parseInt(d.cantidad, 10) || 500)) }); if (r.success === false) throw new Error(r.error || r.message || 'No se pudo generar el paquete'); toast(r.message || 'Paquete generado'); viewSiat(); });
}

Object.assign(window.RUTAS, { roles: viewRoles, rol: viewRol, contabilidad: viewContabilidad, asiento: viewAsiento, siat: viewSiat });
