'use strict';
// Motor de envío de las ventas guardadas en este equipo (localStorage). Puede incluirse en cualquier
// pantalla del sistema: no depende del DOM de la venta y cargarlo dos veces no hace nada.
(() => {
  if (window.ChavixSync) return;

  const CAT = 'chavix-off-catalogo', COLA = 'chavix-off-cola', CERROJO = 'chavix-off-envio';
  const ESPERAS = [15, 30, 60, 120, 300]; // segundos entre reintentos mientras haya pendientes
  const DURA_CERROJO = 150000; // mayor que el envío más largo

  let enCurso = null, temporizador = null, intento = 0, conexion = null, ultimoError = null;

  const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch { return def; } };

  function pendientes() {
    const crudo = localStorage.getItem(COLA);
    if (!crudo) return [];
    try { const c = JSON.parse(crudo); if (Array.isArray(c)) return c; } catch { /* dañada */ }
    // Una cola ilegible se aparta antes de que la siguiente venta la sobrescriba.
    try { localStorage.setItem(COLA + '-danada-' + Date.now(), crudo); localStorage.removeItem(COLA); } catch { /* sin espacio */ }
    return [];
  }

  const emitir = (nombre, detail) => window.dispatchEvent(new CustomEvent(nombre, { detail }));
  const avisarCola = () => emitir('chavix:cola', { pendientes: pendientes().length });

  function guardarCola(cola) {
    localStorage.setItem(COLA, JSON.stringify(cola));
    avisarCola();
  }

  // Lanza si el equipo no tiene espacio: quien cobra debe saber que la venta no quedó guardada.
  function agregar(venta) {
    guardarCola([...pendientes(), venta]);
    intento = 0; programar();
  }
  const quitar = id => guardarCola(pendientes().filter(v => v.transaction_id !== id));
  const anotar = (id, error, error_codigo) => guardarCola(pendientes().map(v => (v.transaction_id === id ? { ...v, error, error_codigo } : v)));

  async function pedir(url, opciones, segundos) {
    const corte = new AbortController();
    const t = setTimeout(() => corte.abort(), segundos * 1000);
    try {
      const r = await fetch(url, { cache: 'no-store', ...opciones, signal: corte.signal });
      const j = await r.json().catch(() => ({}));
      return { status: r.status, ok: r.ok, j };
    } finally { clearTimeout(t); }
  }

  // navigator.onLine solo dice si hay red local: se pregunta al sistema.
  async function hayConexion() {
    let estado = 'sin_conexion';
    if (navigator.onLine !== false) {
      try {
        const r = await pedir('/api/salud', {}, 8);
        if (r.ok && r.j.ok) estado = null;
        else if (r.status === 401) estado = 'sesion';
      } catch { /* sin respuesta */ }
    }
    const volvio = conexion === false && estado !== 'sin_conexion';
    conexion = estado !== 'sin_conexion';
    if (volvio && !enCurso) setTimeout(reintentarYa, 0);
    emitir('chavix:conexion', { conectado: conexion });
    return estado;
  }

  // Descarga el catálogo y lo guarda. Devuelve el usuario con la sesión abierta, o por qué no se pudo.
  async function descargar() {
    let r;
    try { r = await pedir('/api/ventas/offline-datos', {}, 60); }
    catch { return { motivo: 'sin_conexion' }; }
    if (r.status === 401) return { motivo: 'sesion' };
    if ([502, 503, 504].includes(r.status)) return { motivo: 'sin_conexion' };
    if (!r.ok || !r.j.success) return { motivo: null, mensaje: r.j.message || r.j.error || 'El sistema no respondió bien (error ' + r.status + ').' };
    let guardado = true;
    try {
      localStorage.setItem(CAT, JSON.stringify({ fecha: new Date().toISOString(), usuario: r.j.usuario, sucursal: r.j.sucursal_id, productos: r.j.productos, clientes: r.j.clientes }));
    } catch { guardado = false; }
    return { usuario: r.j.usuario, guardado };
  }

  async function actualizarCatalogo() {
    const d = await descargar();
    ultimoError = d.usuario ? (d.guardado ? null : 'La memoria de este equipo está llena.') : (d.motivo || d.mensaje);
    return !ultimoError;
  }

  // Una sola pestaña envía a la vez.
  async function conCerrojo(tarea) {
    if (navigator.locks && navigator.locks.request) return navigator.locks.request(CERROJO, () => tarea(() => true));
    const yo = Date.now() + '-' + Math.random().toString(16).slice(2);
    const dueno = () => leer(CERROJO, null);
    const tomar = () => localStorage.setItem(CERROJO, JSON.stringify({ yo, vence: Date.now() + DURA_CERROJO }));
    const otro = dueno();
    if (otro && otro.vence > Date.now()) return null;
    tomar();
    await new Promise(ok => setTimeout(ok, 60)); // si dos pestañas escribieron a la vez, gana la última
    if (!dueno() || dueno().yo !== yo) return null;
    try {
      return await tarea(() => { if (!dueno() || dueno().yo !== yo) return false; tomar(); return true; });
    } finally {
      if (dueno() && dueno().yo === yo) localStorage.removeItem(CERROJO);
    }
  }

  async function enviarCola(sigoSiendoElUnico) {
    let enviadas = 0;
    const fin = motivo => ({ enviadas, pendientes: pendientes().length, motivo });
    if (!pendientes().length) return fin(null);

    const sinRed = await hayConexion();
    if (sinRed) return fin(sinRed);
    // Las ventas se registran a nombre de quien las cobró.
    const yo = await descargar();
    if (!yo.usuario) {
      if (yo.mensaje) for (const v of pendientes()) anotar(v.transaction_id, yo.mensaje, 'rechazada');
      return fin(yo.motivo);
    }

    let motivo = null;
    for (const v of pendientes()) {
      if (!sigoSiendoElUnico()) break;
      const id = v.transaction_id;
      if (!pendientes().some(x => x.transaction_id === id)) continue; // descartada mientras tanto
      if (v.usuario !== yo.usuario.id) {
        anotar(id, 'La cobró ' + (v.usuario_nombre || 'otra persona') + ': se enviará cuando esa persona inicie sesión en este equipo.', 'otro_usuario');
        continue;
      }
      const { detalle, lineas, usuario, usuario_nombre, error, error_codigo, cliente_texto, cliente_nuevo, ...cuerpo } = v;
      let r;
      try {
        // Cliente dado de alta sin internet: primero se registra en el sistema.
        if (cliente_nuevo) {
          const c = await pedir('/api/clientes/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cliente_nuevo, id: undefined }) }, 60);
          const real = c.j.cliente || c.j.cliente_existente;
          if (!real) {
            if (c.status === 401) { motivo = 'sesion'; break; }
            if ([502, 503, 504].includes(c.status)) { motivo = 'sin_conexion'; break; }
            anotar(id, c.j.message || c.j.error || 'No se pudo registrar el cliente.', 'rechazada'); continue;
          }
          cuerpo.id_cliente = real.id;
        }
        r = await pedir('/api/ventas/emitir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }, 100); }
      catch { motivo = 'sin_conexion'; break; } // si llegó a registrarse, el reintento dará "duplicada"
      const j = r.j, mensaje = j.message || j.error;
      if (r.ok && j.success) { quitar(id); enviadas++; }
      else if (j.code === 'DUPLICATE_TRANSACTION') {
        if (j.estado === 'procesada') { quitar(id); enviadas++; }
        else if (j.estado === 'en_proceso') anotar(id, 'El sistema la está registrando; se volverá a comprobar sola.', 'en_proceso');
        else anotar(id, 'El sistema ya la recibió: búsquela en el Historial de ventas y, si está, descártela aquí.', 'rechazada');
      }
      else if (r.status === 401) { motivo = 'sesion'; break; }
      else if (j.code === 'NO_OPEN_CASH' || j.code === 'CASH_OTHER_BRANCH') { anotar(id, mensaje, 'caja'); motivo = 'caja'; break; }
      else if ([502, 503, 504].includes(r.status)) { motivo = 'sin_conexion'; break; }
      else anotar(id, mensaje || 'El sistema no la aceptó (error ' + r.status + ').', 'rechazada');
    }
    if (enviadas) await descargar(); // existencias al día
    return fin(motivo);
  }

  function sincronizar() {
    if (enCurso) return enCurso;
    clearTimeout(temporizador); temporizador = null;
    enCurso = (async () => {
      let res;
      try { res = await conCerrojo(enviarCola); }
      catch (e) { console.error('ChavixSync', e); }
      // null: otra pestaña está enviando.
      return res || { enviadas: 0, pendientes: pendientes().length, motivo: null };
    })().then(res => {
      enCurso = null;
      if (res.enviadas) intento = 0;
      programar();
      emitir('chavix:sync', res);
      return res;
    });
    return enCurso;
  }

  // Reintento con espera creciente, solo mientras haya ventas sin enviar.
  function programar() {
    clearTimeout(temporizador); temporizador = null;
    if (!pendientes().length) { intento = 0; return; }
    // Sin conexión se pregunta seguido (es una consulta mínima) para enviar apenas vuelva.
    const cortado = conexion === false;
    const s = cortado ? 10 : ESPERAS[Math.min(intento, ESPERAS.length - 1)];
    temporizador = setTimeout(() => { if (!cortado) intento++; sincronizar(); }, s * 1000);
  }

  const reintentarYa = () => { intento = 0; if (pendientes().length) sincronizar(); };

  window.ChavixSync = {
    pendientes, sincronizar, actualizarCatalogo, agregar, descartar: quitar, hayConexion,
    get conectado() { return conexion; },
    get ultimoError() { return ultimoError; },
  };

  window.addEventListener('online', reintentarYa);
  window.addEventListener('focus', reintentarYa); // vuelve de iniciar sesión o de abrir la caja
  window.addEventListener('storage', e => { if (e.key === COLA) { avisarCola(); if (!temporizador && !enCurso) programar(); } });
  setTimeout(() => { avisarCola(); reintentarYa(); }, 0); // al abrir, con los demás scripts ya cargados
})();
