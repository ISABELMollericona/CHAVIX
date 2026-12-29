'use strict';
// Aviso de conexión en todas las pantallas del sistema: registra /sw.js, comprueba la conexión real,
// evita que un guardado se pierda sin avisar y, al volver internet, envía lo pendiente.
(() => {
  if (window.__chavixConexion) return;
  window.__chavixConexion = true;

  const PANTALLA = '/ventas/por-enviar';
  const VENTA = '/modulo/ventas_facturacion';
  const CADA_CATALOGO = 15 * 60 * 1000;
  const SIAT = '/api/siat/contingencias/procesar-pendientes';
  const ESTUVO_SIN = 'chavix-conexion-estuvo-sin';
  const NO_GUARDADO = 'Sin internet: no se guardó. Lo que escribió sigue en pantalla; vuelva a guardar cuando aparezca "Conexión restablecida".';
  const DUDOSO = 'Se cortó la conexión mientras se guardaba. Lo que escribió sigue en pantalla; cuando vuelva internet, revise si quedó registrado antes de guardar otra vez.';
  const esElectron = /Electron/i.test(navigator.userAgent);
  const fetchReal = window.fetch.bind(window);

  let conectado = true, sesionVencida = false, motivo = null, comprobando = null, reloj = null;
  let ultimoGesto = 0;
  const editados = new Set();

  const leer = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const escribir = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sin espacio */ } };

  function pendientes() {
    try {
      const p = window.ChavixSync && window.ChavixSync.pendientes();
      return Array.isArray(p) ? p.length : Number(p) || 0;
    } catch { return 0; }
  }

  // ── Lo escrito y todavía en pantalla ────────────────────────────────
  const conDatos = () => [...editados].some(e => e.isConnected && (e.isContentEditable ? e.textContent.trim() : e.value));
  function anotarEdicion(ev) {
    const t = ev.target;
    if (!ev.isTrusted || !t || !t.matches) return;
    if (t.matches('input:not([type=search]):not([type=checkbox]):not([type=radio]), textarea, [contenteditable=""], [contenteditable=true]')) editados.add(t);
  }
  window.addEventListener('input', anotarEdicion, true);
  ['pointerdown', 'keydown'].forEach(n => window.addEventListener(n, () => { ultimoGesto = Date.now(); }, true));

  // En Electron un "beforeunload" bloquea en silencio (hasta el cierre de la ventana): allí solo se pregunta.
  if (!esElectron) {
    window.addEventListener('beforeunload', ev => {
      if ((!conectado || sesionVencida) && conDatos()) { ev.preventDefault(); ev.returnValue = ''; }
    });
  }
  const puedeSalir = () => !esElectron || !conDatos() || confirm('Lo que escribió en esta pantalla se perderá. ¿Salir de todos modos?');
  const ir = url => { if (puedeSalir()) location.href = url; };

  if (esElectron) {
    window.addEventListener('click', ev => {
      const a = ev.target.closest && ev.target.closest('a[href]');
      if (!a || conectado || a.target === '_blank' || /^(#|javascript:)/i.test(a.getAttribute('href'))) return;
      if (!puedeSalir()) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    }, true);
  }

  // ── Pantalla ────────────────────────────────────────────────────────
  const visible = window.top === window.self;
  let barra = null, aviso = null, relojAviso = null;

  const nodo = (tag, estilo, texto) => {
    const e = document.createElement(tag);
    e.style.cssText = estilo;
    if (texto != null) e.textContent = texto;
    return e;
  };
  const boton = (texto, alPulsar) => {
    const b = nodo('button', 'border:0;border-radius:6px;padding:8px 14px;background:#fff;color:#1a2836;font:600 14px Arial,sans-serif;cursor:pointer', texto);
    b.type = 'button';
    b.onclick = alPulsar;
    return b;
  };
  const caja = estilo => {
    const d = nodo('div', 'position:fixed;left:50%;transform:translateX(-50%);z-index:2147483000;display:none;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;width:max-content;max-width:calc(100vw - 24px);padding:10px 16px;border-radius:10px;color:#fff;font:600 14px Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:auto;' + estilo);
    d.setAttribute('data-chavix-conexion', '');
    document.body.appendChild(d);
    return d;
  };

  function avisar(texto, color, segundos) {
    if (!visible || !document.body) return;
    if (!aviso || !aviso.isConnected) { aviso = caja('top:12px'); aviso.setAttribute('role', 'alert'); }
    aviso.style.background = color || '#b71c1c';
    aviso.replaceChildren(nodo('span', 'max-width:520px', texto), boton('Entendido', () => { aviso.style.display = 'none'; }));
    aviso.style.display = 'flex';
    clearTimeout(relojAviso);
    if (segundos) relojAviso = setTimeout(() => { aviso.style.display = 'none'; }, segundos * 1000);
  }

  let pintado = '';
  function pintar() {
    if (!visible || !document.body) return;
    const n = pendientes();
    const clave = [conectado, sesionVencida, motivo, n].join('|');
    if (barra && barra.isConnected && clave === pintado) return;
    pintado = clave;
    if (!barra || !barra.isConnected) { barra = caja(window.innerWidth < 1100 ? 'bottom:78px' : 'bottom:12px'); /* sin tapar el botón Cobrar */ barra.setAttribute('role', 'status'); }
    const porEnviar = n ? (n === 1 ? '1 venta por enviar' : n + ' ventas por enviar') : '';
    let texto = '', color = '#b71c1c';
    const botones = [];
    if (!conectado) {
      texto = 'Sin internet: puede seguir vendiendo' + (porEnviar ? ' · ' + porEnviar : '');
      if (location.pathname !== VENTA) botones.push(boton('Ir a Facturación', () => ir(VENTA)));
    } else if (sesionVencida) {
      color = '#e65100';
      texto = 'Su sesión venció' + (porEnviar ? ' · ' + porEnviar + ' (no se pierden)' : '');
      botones.push(boton('Iniciar sesión', () => ir('/login')));
    } else if (n) {
      color = '#1a2836';
      texto = porEnviar + (motivo === 'caja' ? ': abra una caja para enviarlas' : '');
      botones.push(boton('Enviar ahora', sincronizar));
      if (location.pathname !== PANTALLA) botones.push(boton('Ver ventas', () => ir(PANTALLA)));
    }
    barra.style.background = color;
    barra.replaceChildren(nodo('span', '', texto), ...botones);
    barra.style.display = texto ? 'flex' : 'none';
  }

  function sesion(vencida) {
    if (sesionVencida === vencida) return;
    sesionVencida = vencida;
    pintar();
  }

  // ── Conexión real ───────────────────────────────────────────────────
  // navigator.onLine solo dice si hay red local: se pregunta al sistema.
  async function responde() {
    if (navigator.onLine === false) return false;
    const corte = new AbortController();
    const t = setTimeout(() => corte.abort(), 8000);
    try {
      const r = await fetchReal('/api/salud', { cache: 'no-store', signal: corte.signal });
      // Un portal de wifi responde 200 con su propia página: eso no es el sistema.
      if (r.ok) return (await r.json()).ok === true;
      return r.status < 500;
    } catch { return false; } finally { clearTimeout(t); }
  }

  function comprobar() {
    if (comprobando) return comprobando;
    clearTimeout(reloj);
    comprobando = (async () => {
      let hay = await responde();
      if (!hay && conectado && navigator.onLine !== false) {
        await new Promise(ok => setTimeout(ok, 2000)); // un tropiezo aislado no es un corte
        hay = await responde();
      }
      const antes = conectado;
      conectado = hay;
      if (!hay) escribir(ESTUVO_SIN, '1');
      pintar();
      if (hay && (!antes || leer(ESTUVO_SIN))) await alVolver();
    })().catch(e => console.warn('[conexion]', e)).finally(() => {
      comprobando = null;
      reloj = setTimeout(comprobar, conectado ? 20000 : 5000);
    });
    return comprobando;
  }

  async function sincronizar() {
    if (!window.ChavixSync || !pendientes()) return;
    try { await window.ChavixSync.sincronizar(); } catch (e) { console.warn('[conexion]', e); }
  }

  async function alVolver() {
    escribir(ESTUVO_SIN, null);
    avisar('Conexión restablecida.', '#2e7d32', 6);
    await sincronizar();
    // El servidor no envía nada en Modo Inspección y usa un candado contra envíos dobles.
    // Sin permiso responde 403 y se ignora.
    window.fetch(SIAT, { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).catch(() => {});
    mantener(true);
  }

  // ── Copias para trabajar sin internet ───────────────────────────────
  async function mantener(ya) {
    if (!conectado || sesionVencida || document.hidden) return;
    let copia = null;
    try { copia = JSON.parse(leer('chavix-off-catalogo')); } catch { /* dañada */ }
    const ajena = copia && ((copia.usuario && window.USER_ID && copia.usuario.id !== window.USER_ID) ||
      (window.SUCURSAL_ID && copia.sucursal !== window.SUCURSAL_ID));
    // Se anota el intento, no solo el éxito: sin permiso de ventas no se insiste en cada pantalla.
    const marca = (window.USER_ID || '') + ':' + (window.SUCURSAL_ID || '');
    const [quien, sucursal, cuando] = String(leer('chavix-conexion-catalogo') || '').split(':');
    const reciente = quien + ':' + sucursal === marca && Date.now() - Number(cuando) < CADA_CATALOGO;
    const vieja = !copia || !(Date.now() - Date.parse(copia.fecha) < CADA_CATALOGO);
    if (!ya && (reciente || (!vieja && !ajena))) return;
    escribir('chavix-conexion-catalogo', marca + ':' + Date.now());

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage({ tipo: 'chavix:precargar', urls: performance.getEntriesByType('resource').map(x => x.name).filter(n => /\.(js|css|woff2?|png|jpe?g|svg)(\?|$)/.test(n)) })).catch(() => {});
    }
    if (window.ChavixSync) {
      try {
        await window.ChavixSync.actualizarCatalogo();
        if (window.ChavixSync.ultimoError === 'sesion') sesion(true);
      } catch (e) { console.warn('[conexion]', e); }
    }
  }

  // ── Guardados sin conexión ──────────────────────────────────────────
  function frenar(ev) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    avisar(NO_GUARDADO);
    comprobar();
  }
  window.addEventListener('submit', ev => { if (!conectado || navigator.onLine === false) frenar(ev); }, true);
  const enviarFormulario = HTMLFormElement.prototype.submit; // submit() no dispara el evento
  HTMLFormElement.prototype.submit = function () {
    if (!conectado || navigator.onLine === false) { avisar(NO_GUARDADO); comprobar(); return; }
    enviarFormulario.call(this);
  };

  function analizar(url, metodo) {
    try {
      const u = new URL(url, location.href);
      const api = u.origin === location.origin && u.pathname.startsWith('/api/');
      // Estas las resuelve /offline/pos.js en el equipo cuando no hay internet.
      const local = /^\/api\/(ventas\/emitir|clientes\/(buscar-por-ci|registrar))$/.test(u.pathname);
      return { api, ruta: u.pathname, guarda: api && !local && !/^(GET|HEAD|OPTIONS)$/i.test(metodo || 'GET') };
    } catch { return { api: false, guarda: false }; }
  }

  // Solo se avisa de lo que la persona acaba de pedir, no de los envíos automáticos de fondo.
  function fallo(ruta) {
    if (ruta !== '/api/presencia' && Date.now() - ultimoGesto < 15000) avisar(conectado && navigator.onLine !== false ? DUDOSO : NO_GUARDADO);
    comprobar();
  }

  async function revisar(r, ruta) {
    if (r.status === 401) {
      try { if ((await r.clone().json()).codigo === 'NOT_AUTHENTICATED') sesion(true); } catch { /* no es JSON */ }
    } else if (r.ok && ruta !== '/api/salud' && !ruta.startsWith('/api/auth/')) sesion(false);
  }

  let siatEnCurso = null;
  window.fetch = function (recurso, opciones) {
    const pedido = typeof Request !== 'undefined' && recurso instanceof Request ? recurso : null;
    const { api, ruta, guarda } = analizar(pedido ? pedido.url : recurso, (opciones && opciones.method) || (pedido && pedido.method));
    if (!api) return fetchReal(recurso, opciones);
    // La cabecera y este aviso pueden pedir a la vez el envío a Impuestos: se hace una sola llamada.
    const esSiat = guarda && ruta === SIAT && !(opciones && opciones.body);
    if (esSiat && siatEnCurso) return siatEnCurso.then(r => r.clone());
    const llamada = fetchReal(recurso, opciones).then(r => {
      revisar(r, ruta);
      if (guarda && [502, 503, 504].includes(r.status)) fallo(ruta);
      return r;
    }, error => {
      if (guarda && !(error && error.name === 'AbortError')) fallo(ruta);
      throw error;
    });
    if (!esSiat) return llamada;
    siatEnCurso = llamada;
    const soltar = () => { siatEnCurso = null; };
    llamada.then(soltar, soltar);
    return llamada.then(r => r.clone());
  };

  // Algunas pantallas antiguas guardan con $.ajax (XMLHttpRequest).
  const abrirXhr = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (metodo, url, ...resto) {
    const { guarda, ruta } = analizar(url, metodo);
    if (guarda) {
      this.addEventListener('error', () => fallo(ruta));
      this.addEventListener('timeout', () => fallo(ruta));
    }
    return abrirXhr.call(this, metodo, url, ...resto);
  };

  // ── Arranque ────────────────────────────────────────────────────────
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(async () => {
      await navigator.serviceWorker.ready;
      // El service worker antiguo solo cubría /offline/. Se retira; las ventas guardadas no se tocan.
      for (const r of await navigator.serviceWorker.getRegistrations()) {
        if (new URL(r.scope).pathname === '/offline/') await r.unregister();
      }
    }).catch(e => console.warn('[conexion] No se pudo registrar el service worker', e));
  }

  window.addEventListener('chavix:cola', pintar);
  window.addEventListener('chavix:sync', ev => {
    const r = ev.detail || {};
    motivo = r.motivo || null;
    if (r.motivo === 'sesion') sesion(true);
    if (r.motivo === 'sin_conexion') comprobar();
    if (r.enviadas) avisar(r.enviadas === 1 ? '1 venta enviada al sistema.' : r.enviadas + ' ventas enviadas al sistema.', '#2e7d32', 6);
    pintar();
  });
  window.addEventListener('online', comprobar);
  window.addEventListener('offline', comprobar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) comprobar(); });

  comprobar().then(() => { pintar(); mantener(false); });
  // También repone la barra si sync.js terminó de cargar después o la pantalla redibujó el cuerpo.
  setInterval(() => { pintar(); mantener(false); }, 10000);
})();
