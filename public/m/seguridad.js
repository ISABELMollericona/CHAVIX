'use strict';
/* CHAVIX Móvil — licencia por dispositivo y configuración del servidor / base de datos. */

Object.assign(I, {
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
});

const fechaHora = s => { if (!s) return '—'; const d = new Date(String(s).replace(' ', 'T')); return isNaN(d) ? esc(s) : d.toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const pillEstado = e => { const u = String(e || '').toUpperCase(); return `<span class="badge ${u === 'ACTIVO' ? '' : u === 'PENDIENTE' ? 'warn' : 'bad'}">${esc(e)}</span>`; };

/* ---------- activación del dispositivo (pantalla pública) ---------- */
let verificando = false;
async function verificarDispositivo() {
  if (verificando) return; verificando = true;
  try {
    const e = await api('/dispositivo/estado', { method: 'POST', body: {} });
    if (e.obligatoria && !e.autorizado && location.hash !== '#/activar') { store.set('bloqueo', { code: e.code, message: e.mensaje }); location.hash = '#/activar'; } // el cambio de hash dibuja la pantalla
  } catch { /* sin conexión: se verá al iniciar sesión */ }
  verificando = false;
}
window.verificarDispositivo = verificarDispositivo;

let actSeq = 0;
async function viewActivar() {
  const mi = ++actSeq, app = $('#app'); await DEV.ready;
  let est = null, errConn = '';
  try { est = await api('/dispositivo/estado', { method: 'POST', body: {} }); } catch (e) { errConn = e.message; }
  if (mi !== actSeq || location.hash !== '#/activar') return; // llegó otra pantalla mientras tanto
  if (est && (!est.obligatoria || est.autorizado)) { store.del('bloqueo'); location.hash = state.token ? '#/inicio' : '#/login'; return render(); }

  const aviso = store.get('bloqueo')?.message || est?.mensaje || '';
  const bloqueado = est && est.estado === 'BLOQUEADO';
  app.innerHTML = `<div class="login"><div class="login-card" id="act">
    <div class="logo"><img src="icons/icon-192.png" alt=""><b>CHAVIX</b></div>
    <p class="sub">${bloqueado ? 'Dispositivo bloqueado' : 'Activar este dispositivo'}</p>
    ${errConn ? `<div class="err" style="margin-bottom:12px">${esc(errConn)}</div><button class="btn block" onclick="render()">Reintentar</button><button class="link" id="a-srv">Configurar servidor</button>` : `
    <div class="aviso">${ico('shield')}<span>${esc(aviso || 'Cada teléfono o tablet debe activarse una vez con un código que llega al correo de control.')}</span></div>
    <dl class="kv" style="margin:14px 0"><dt>Código del dispositivo</dt><dd><b>${esc(est.codigo)}</b></dd><dt>Estado</dt><dd>${pillEstado(est.estado)}</dd></dl>
    ${bloqueado ? '<p class="sub">Contacte al administrador para que lo desbloquee.</p>' : `
    <label for="a-nom">Nombre de este dispositivo</label><input class="input" id="a-nom" maxlength="60" value="${esc(DEV.nombre())}">
    <button class="btn block" id="a-pedir">${ico('mail')} Enviar código al correo (${esc(est.destino_codigo || '—')})</button>
    <div class="ok-msg" id="a-ok"></div>
    <label for="a-cod">Código de 6 dígitos *</label><input class="input cod" id="a-cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······">
    <div class="err" id="a-e"></div><button class="btn block" id="a-go">Activar</button>
    <p class="sub" style="margin-top:12px">También un administrador puede aprobarlo desde otra sesión (Más → Servidor y licencia) o con <code>php artisan chavix:movil-dispositivos</code>.</p>`}
    <button class="link" id="a-srv">Configurar servidor</button>`}
    <p class="sub" style="margin:10px 0 0;text-align:center">v${APP_VERSION}</p></div></div>`;
  $('#a-srv')?.addEventListener('click', () => { const v = prompt('Dirección del servidor (https://…)', store.get('server') || ''); if (v !== null) { v.trim() ? store.set('server', v.trim()) : store.del('server'); render(); } });
  if (!est || bloqueado) return;
  const info = () => { DEV.ponerNombre($('#a-nom').value); return DEV.info(); };

  $('#a-pedir').onclick = async () => {
    $('#a-pedir').disabled = true; $('#a-e').textContent = ''; $('#a-ok').textContent = '';
    try { const r = await api('/dispositivo/solicitar', { method: 'POST', body: { info: info() } }); $('#a-ok').textContent = r.message; $('#a-cod').focus(); }
    catch (e) { $('#a-e').textContent = e.message; }
    setTimeout(() => { const b = $('#a-pedir'); if (b) b.disabled = false; }, 15000);
  };
  $('#a-go').onclick = async () => {
    const cod = $('#a-cod').value.replace(/\D/g, '');
    if (cod.length !== 6) return ($('#a-e').textContent = 'Escriba los 6 dígitos del código.');
    $('#a-go').disabled = true; $('#a-e').textContent = '';
    try {
      await api('/dispositivo/activar', { method: 'POST', body: { codigo: cod, info: info() } });
      store.del('bloqueo'); toast('Dispositivo activado'); location.hash = state.token ? '#/inicio' : '#/login'; render();
    } catch (e) { $('#a-e').textContent = e.message; $('#a-go').disabled = false; }
  };
}

/* ---------- Servidor y licencia ---------- */
async function viewServidor() {
  const app = $('#app'); app.innerHTML = shell('servidor', 'Servidor y licencia', loading); bindShell();
  let me; try { me = await api('/dispositivo/mio'); } catch (e) { app.innerHTML = shell('servidor', 'Servidor y licencia', errBox(e.message)); return bindShell(); }
  app.innerHTML = shell('servidor', 'Servidor y licencia', `<button class="back" onclick="location.hash='#/mas'">${ico('left')} Volver</button>
    <div class="cfg-sec"><h2>Este dispositivo</h2><div class="card">
      <div class="aviso ${me.autorizado ? 'good' : 'bad'}">${ico(me.autorizado ? 'shield' : 'alert')}<span>${esc(me.autorizado ? 'Licencia del dispositivo en regla' : me.mensaje)}</span></div>
      <dl class="kv" style="margin-top:12px"><dt>Código</dt><dd><b>${esc(me.codigo)}</b></dd><dt>Estado</dt><dd>${pillEstado(me.estado)}</dd><dt>Activado</dt><dd>${fechaHora(me.activado_en)}</dd>
      <dt>Última validación</dt><dd>${fechaHora(me.ultima_validacion)}</dd><dt>Licencia por dispositivo</dt><dd>${me.obligatoria ? 'Obligatoria' : 'Desactivada'}</dd>
      <dt>Servidor</dt><dd>${esc(store.get('server') || location.origin)}</dd><dt>Versión de la app</dt><dd>${APP_VERSION}</dd></dl>
      <p class="hint" style="margin-top:10px">El código se calcula a partir de un identificador único que la app genera al instalarse (un navegador no puede leer la MAC real). Si se borran los datos de la app, habrá que activarla de nuevo.</p></div></div>
    <div id="adm"></div>`);
  bindShell();
  if (me.es_admin) { await dispositivosAdmin(); await bdAdmin(); }
}

async function dispositivosAdmin() {
  const box = $('#adm'); box.insertAdjacentHTML('beforeend', '<div class="cfg-sec" id="dv"><h2>Dispositivos autorizados</h2><div class="list" id="dv-l">' + loading + '</div></div>');
  const pintar = async () => {
    try {
      const j = await api('/dispositivos');
      const act = j.dispositivos.filter(d => d.estado === 'ACTIVO').length;
      $('#dv h2').textContent = `Dispositivos autorizados (${act}/${j.max})`;
      $('#dv-l').innerHTML = j.dispositivos.map(d => `<div class="row" style="flex-wrap:wrap"><div class="main"><div class="t">${esc(d.nombre || 'Sin nombre')} · <span class="mono">${esc(d.codigo)}</span></div>
        <div class="s">${esc(d.plataforma || '')} · último acceso ${fechaHora(d.ultimo_acceso)}${d.ultimo_usuario ? ' · ' + esc(d.ultimo_usuario) : ''}</div>${!d.licencia_ok ? `<div class="s" style="color:var(--c-bad)">Licencia: ${esc(d.licencia_msg)}</div>` : ''}</div>
        <div class="r">${pillEstado(d.estado)}</div>
        <div style="flex:1 1 100%;display:flex;gap:8px;flex-wrap:wrap">${d.estado === 'PENDIENTE' ? `<button class="btn" data-a="aprobar" data-id="${d.id}" style="padding:8px 12px">Aprobar</button>` : ''}
          ${d.estado === 'BLOQUEADO' ? `<button class="btn ghost" data-a="desbloquear" data-id="${d.id}" style="padding:8px 12px">Desbloquear</button>` : d.estado === 'ACTIVO' ? `<button class="btn ghost" data-a="bloquear" data-id="${d.id}" style="padding:8px 12px">Bloquear</button>` : ''}
          <button class="btn ghost" data-a="inactivar" data-id="${d.id}" style="padding:8px 12px;color:var(--c-bad)">Inactivar</button></div></div>`).join('') || '<div class="empty">Aún no hay dispositivos.</div>';
      $('#dv-l').querySelectorAll('[data-a]').forEach(b => (b.onclick = async () => {
        if (b.dataset.a === 'inactivar' && !confirm('¿Inactivar este dispositivo? Tendrá que activarse de nuevo.')) return;
        try { const r = await apiPost(`/dispositivos/${b.dataset.id}/${b.dataset.a}`, {}); toast(r.message || 'Listo'); pintar(); } catch (e) { toast(msgError(e)); }
      }));
    } catch (e) { $('#dv-l').innerHTML = errBox(e.message); }
  };
  pintar();
}

/* ---------- base de datos ---------- */
const MOTOR_IC = { mysql: 'db', pgsql: 'db', neon: 'db', sqlite: 'db', sqlsrv: 'db' };

async function bdAdmin() {
  const box = $('#adm'); box.insertAdjacentHTML('beforeend', '<div class="cfg-sec" id="bd"><h2>Base de datos del servidor</h2><div id="bd-c">' + loading + '</div></div>');
  let timer = null;
  const pintar = async () => {
    clearInterval(timer);
    let e; try { e = await api('/config/bd'); } catch (er) { $('#bd-c').innerHTML = errBox(er.message); return; }
    const a = e.actual;
    const nombreMotor = (e.motores.find(m => m.id === a.motor) || { nombre: a.driver }).nombre;
    let html = `<div class="card"><div class="aviso ${a.conectada ? 'good' : 'bad'}">${ico('db')}<span><b>${esc(nombreMotor)}</b> · ${a.conectada ? 'conectada' : 'sin conexión'}</span></div>
      <dl class="kv" style="margin-top:12px"><dt>Motor</dt><dd>${esc(a.driver)}</dd>${a.servidor ? `<dt>Servidor</dt><dd>${esc(a.servidor)}${a.puerto ? ':' + esc(a.puerto) : ''}</dd>` : ''}<dt>Base</dt><dd>${esc(a.base || '—')}</dd>${a.usuario ? `<dt>Usuario</dt><dd>${esc(a.usuario)}</dd>` : ''}</dl></div>`;

    if (e.desbloqueado <= 0) {
      html += `<div class="card" style="margin-top:12px"><div class="aviso">${ico('key')}<span>Para cambiar la base de datos se necesita un código de 6 dígitos que llega al correo de control <b>${esc(e.destino_codigo || '—')}</b>.</span></div>
        <button class="btn block" id="bd-pedir">${ico('mail')} Enviar código al correo</button><div class="ok-msg" id="bd-ok"></div>
        <label for="bd-cod">Código de 6 dígitos *</label><input class="input cod" id="bd-cod" inputmode="numeric" maxlength="6" placeholder="······" autocomplete="one-time-code"><div class="err" id="bd-e"></div>
        <button class="btn block" id="bd-hab">Habilitar cambios</button></div>`;
      $('#bd-c').innerHTML = html;
      $('#bd-pedir').onclick = async () => { $('#bd-pedir').disabled = true; try { const r = await apiPost('/config/bd/codigo', {}); $('#bd-ok').textContent = r.message; $('#bd-cod').focus(); } catch (er) { $('#bd-e').textContent = msgError(er); } setTimeout(() => { const b = $('#bd-pedir'); if (b) b.disabled = false; }, 15000); };
      $('#bd-hab').onclick = async () => {
        const c = $('#bd-cod').value.replace(/\D/g, ''); if (c.length !== 6) return ($('#bd-e').textContent = 'Escriba los 6 dígitos.');
        try { const r = await apiPost('/config/bd/verificar', { codigo: c }); toast(r.message); pintar(); } catch (er) { $('#bd-e').textContent = msgError(er); }
      };
      return;
    }

    // Desbloqueado: elegir motor y configurar
    let seg = e.desbloqueado;
    html += `<div class="card" style="margin-top:12px"><div class="aviso good">${ico('shield')}<span>Cambios habilitados · quedan <b id="bd-t"></b></span></div>
      <button class="link" id="bd-bloq" style="margin-top:6px">Bloquear de nuevo</button></div>
      <h3 style="margin:16px 2px 8px;font-size:15px">Elegir motor</h3><div class="engines" id="bd-m">${e.motores.map(m => `<button type="button" class="engine ${m.id === a.motor ? 'cur' : ''}" data-m="${m.id}">${ico(MOTOR_IC[m.id] || 'db')}<b>${esc(m.nombre)}</b><span>${esc(m.detalle)}</span>${m.id === a.motor ? '<i>actual</i>' : ''}</button>`).join('')}</div>
      <div id="bd-f"></div>${e.respaldos ? `<button class="btn ghost block" id="bd-rev" style="margin-top:14px">Restaurar la configuración anterior (${e.respaldos} respaldo${e.respaldos > 1 ? 's' : ''})</button>` : ''}`;
    $('#bd-c').innerHTML = html;
    const t = () => { $('#bd-t') && ($('#bd-t').textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`); if (--seg < 0) { clearInterval(timer); pintar(); } };
    t(); timer = setInterval(t, 1000);
    $('#bd-bloq').onclick = async () => { await apiPost('/config/bd/bloquear', {}); pintar(); };
    if ($('#bd-rev')) $('#bd-rev').onclick = async () => { if (!confirm('¿Volver a la configuración de base de datos anterior?')) return; try { const r = await apiPost('/config/bd/revertir', {}); alert(r.message); logout(); } catch (er) { toast(msgError(er)); } };

    $('#bd-m').querySelectorAll('[data-m]').forEach(b => (b.onclick = () => {
      $('#bd-m').querySelectorAll('.engine').forEach(x => x.classList.toggle('sel', x === b));
      const m = e.motores.find(x => x.id === b.dataset.m);
      $('#bd-f').innerHTML = `<div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px;font-size:15px">${esc(m.nombre)}</h3><p class="hint">${esc(m.detalle)}</p>
        ${m.campos.map(c => c.type === 'select' ? `<label>${esc(c.label)}</label><select class="input" data-c="${c.name}"><option>prefer</option><option>require</option><option>disable</option></select>`
          : `<label>${esc(c.label)}</label><input class="input" data-c="${c.name}" type="${c.type === 'number' ? 'text' : c.type}" ${c.type === 'number' ? 'inputmode="numeric"' : ''} autocomplete="off" value="${esc(c.default)}">`).join('')}
        <div class="err" id="bd-e2"></div><div class="ok-msg" id="bd-r"></div>
        <button class="btn block ghost" id="bd-probar">Probar conexión</button>
        <label class="chk" id="bd-cp" hidden><input type="checkbox" id="bd-copiar" checked> Copiar los datos actuales a la nueva base</label>
        <button class="btn block" id="bd-aplicar" hidden>Aplicar cambio</button></div>`;
      const datos = () => Object.fromEntries([...$('#bd-f').querySelectorAll('[data-c]')].map(i => [i.dataset.c, i.value]));
      $('#bd-probar').onclick = async () => {
        $('#bd-e2').textContent = ''; $('#bd-r').textContent = ''; $('#bd-probar').disabled = true; $('#bd-probar').textContent = 'Probando…';
        try {
          const r = await apiPost('/config/bd/probar', { motor: m.id, conexion: datos() });
          $('#bd-r').textContent = r.message + (r.version ? ` (${r.version})` : '');
          $('#bd-aplicar').hidden = false; $('#bd-cp').hidden = r.tipo !== 'vacia'; // copiar solo tiene sentido si la base nueva está vacía
        } catch (er) { $('#bd-e2').textContent = msgError(er); $('#bd-aplicar').hidden = true; $('#bd-cp').hidden = true; if (er.code === 'BD_BLOQUEADA') pintar(); }
        $('#bd-probar').disabled = false; $('#bd-probar').textContent = 'Probar conexión';
      };
      $('#bd-aplicar').onclick = async () => {
        const copiar = !$('#bd-cp').hidden && $('#bd-copiar').checked;
        if (!confirm(`¿Cambiar CHAVIX a ${m.nombre}?\n\n${copiar ? 'Se copiarán todos los datos actuales a la nueva base.' : 'Se usará la base tal como está.'}\nSe guardará un respaldo de la configuración para poder volver atrás.`)) return;
        $('#bd-aplicar').disabled = true; $('#bd-aplicar').textContent = 'Aplicando… (puede tardar)';
        try {
          const r = await apiPost('/config/bd/aplicar', { motor: m.id, conexion: datos(), copiar });
          const d = r.detalle || {};
          alert(r.message + (d.filas ? `\n${d.tablas} tablas, ${d.filas} filas copiadas.` : '') + (d.admin ? `\n\nBase nueva: usuario ${d.admin.usuario}, contraseña ${d.admin.clave} (anótela ahora).` : ''));
          logout();
        } catch (er) { $('#bd-e2').textContent = msgError(er); $('#bd-aplicar').disabled = false; $('#bd-aplicar').textContent = 'Aplicar cambio'; }
      };
    }));
  };
  pintar();
}

Object.assign(window.RUTAS, { activar: viewActivar, servidor: viewServidor });
