'use strict';
// Facturación sin internet: la pantalla es la misma; aquí solo se responde lo que normalmente responde el
// sistema (clientes) y se guarda la venta en el equipo para enviarla sola cuando vuelva la conexión.
(() => {
  if (window.__chavixPos) return;
  window.__chavixPos = true;

  const NUEVOS = 'chavix-off-clientes-nuevos';
  const real = window.fetch.bind(window);
  const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch { return def; } };
  const sin = () => navigator.onLine === false || (window.ChavixSync && window.ChavixSync.conectado === false);
  const plano = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const copia = () => leer('chavix-off-catalogo', {});
  const nuevos = () => leer(NUEVOS, {});
  const clientes = () => [...(copia().clientes || []), ...Object.values(nuevos())];

  // ── Clientes ────────────────────────────────────────────────────────
  function responder(url, cuerpo) {
    const u = new URL(url, location.href);
    if (u.pathname === '/api/clientes/buscar') {
      const q = plano(u.searchParams.get('q'));
      return clientes().filter(c => plano(c.nombre).includes(q) || plano(c.nit_ci).includes(q)).slice(0, 20);
    }
    if (u.pathname === '/api/clientes/buscar-por-ci') {
      const c = clientes().find(x => plano(x.nit_ci) === plano(cuerpo.nit_ci));
      if (!c) return { found: false };
      if (cuerpo.tipo_documento && c.tipo_documento && c.tipo_documento !== cuerpo.tipo_documento) {
        return { found: false, conflicto_tipo_documento: true, mensaje: 'Este número ya está registrado con otro tipo de documento (' + c.tipo_documento + ').' };
      }
      return { found: true, cliente: c };
    }
    if (u.pathname === '/api/clientes/registrar') {
      const todos = nuevos();
      const id = -Date.now(); // provisional: el sistema le pone el número verdadero al enviar la venta
      todos[id] = { id, tipo_documento: cuerpo.tipo_documento, nit_ci: cuerpo.nit_ci, nombre: String(cuerpo.nombre || '').toUpperCase(), correo: cuerpo.correo || '', complemento: cuerpo.complemento || '' };
      localStorage.setItem(NUEVOS, JSON.stringify(todos));
      return { success: true, cliente: todos[id] };
    }
    return null;
  }

  window.fetch = function (recurso, opciones) {
    const url = typeof recurso === 'string' ? recurso : recurso && (recurso.url || String(recurso));
    if (!/\/api\/clientes\/(buscar|buscar-por-ci|registrar)(\?|$)/.test(url || '')) return real(recurso, opciones);
    const local = () => {
      let cuerpo = {};
      try { cuerpo = JSON.parse((opciones && opciones.body) || '{}'); } catch { /* sin cuerpo */ }
      return Response.json(responder(url, cuerpo));
    };
    if (sin()) return Promise.resolve(local());
    return real(recurso, opciones).then(r => ([502, 503, 504].includes(r.status) ? local() : r), local);
  };

  // ── Venta ───────────────────────────────────────────────────────────
  function lineasDe(data) {
    const porId = new Map((copia().productos || []).map(p => [p.id, p.nombre + (p.concentracion ? ' ' + p.concentracion : '')]));
    return data.productos.map(x => ({ nombre: porId.get(Number(x.id)) || 'Producto ' + x.id, cantidad: Number(x.cantidad), precio: Number(x.precio) }));
  }

  function comprobante(v) {
    const t = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const E = window.chavixEmpresa || {};
    return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Comprobante</title><style>'
      + '@page{size:80mm auto;margin:0}body{width:72mm;margin:0 auto;padding:4mm;font:12px Arial,sans-serif;color:#000;background:#fff}'
      + 'h1{font-size:15px;margin:0 0 4px;text-align:center}p{margin:4px 0;text-align:center}table{width:100%;border-collapse:collapse;border-top:1px dashed #000}'
      + 'td{padding:2px 0;vertical-align:top}.d{text-align:right;white-space:nowrap}.g{font-size:15px;font-weight:700}</style></head><body class="thermal">'
      + '<h1>' + t(E.nombre || 'CHAVIX') + '</h1><p class="g">PENDIENTE DE ENVÍO</p><p>Comprobante provisional. No es factura.</p>'
      + '<p>' + t(new Date(v.fecha_venta_offline).toLocaleString('es-BO')) + '<br>Atendió: ' + t(v.usuario_nombre) + '<br>Cliente: ' + t(v.cliente_texto) + '</p>'
      + '<table>' + v.lineas.map(l => '<tr><td>' + t(l.cantidad + ' × ' + l.nombre) + '</td><td class="d">' + (l.precio * l.cantidad).toFixed(2) + '</td></tr>').join('') + '</table>'
      + '<table><tr class="g"><td>TOTAL Bs</td><td class="d">' + v.total.toFixed(2) + '</td></tr></table>'
      + '<p>Código: ' + t(String(v.transaction_id).slice(-8).toUpperCase()) + '</p></body></html>';
  }

  function guardar(data) {
    const nuevo = nuevos()[data.id_cliente];
    const lineas = lineasDe(data);
    const { _token, ...cuerpo } = data;
    const venta = {
      ...cuerpo, total: Number(data.total), fecha_venta_offline: new Date().toISOString(),
      lineas, detalle: lineas.map(l => l.cantidad + ' × ' + l.nombre).join(', '),
      usuario: window.USER_ID, usuario_nombre: window.USER_NAME,
      cliente_texto: (nuevo && nuevo.nombre) || data.nombre_cliente || 'CONSUMIDOR FINAL',
      ...(nuevo ? { cliente_nuevo: nuevo } : {}),
    };
    window.ChavixSync.agregar(venta); // lanza si el equipo no tiene espacio
    navigator.serviceWorker && navigator.serviceWorker.controller &&
      navigator.serviceWorker.controller.postMessage({ tipo: 'chavix:vendido', productos: data.productos });
    return venta;
  }

  // En la ventana del comprobante, lo que necesita internet (PDF, XML, correo) se esconde.
  function marcarTicket(pendiente) {
    const m = document.getElementById('modalTicket');
    if (!m) return;
    if (!document.getElementById('chavix-pos-css')) {
      const s = document.createElement('style');
      s.id = 'chavix-pos-css';
      s.textContent = '#modalTicket.chavix-pendiente .modal-ticket-download,#modalTicket.chavix-pendiente #correoTicketEstado,#modalTicket.chavix-pendiente #siatInfoBar,#modalTicket.chavix-pendiente [onclick^="verXmlSiat"]{display:none!important}';
      document.head.appendChild(s);
    }
    m.classList.toggle('chavix-pendiente', pendiente);
    const titulo = document.getElementById('modal-ticket-title-text');
    if (pendiente && titulo) titulo.textContent = 'Venta guardada (se enviará sola)';
  }

  function conectar() {
    const $ = window.jQuery;
    if (!$ || !$.ajaxTransport) return false;
    $.ajaxTransport('+*', opciones => {
      if (opciones.url !== '/api/ventas/emitir') return undefined;
      return {
        async send(cabeceras, listo) {
          const json = (estado, objeto) => listo(estado, estado < 300 ? 'OK' : 'Error', { text: JSON.stringify(objeto) }, 'Content-Type: application/json');
          const data = JSON.parse(opciones.data);
          const marco = document.getElementById('ticketIframe');
          if (marco) marco.removeAttribute('srcdoc');
          marcarTicket(false);
          if (!sin()) {
            const corte = new AbortController();
            const reloj = setTimeout(() => corte.abort(), 95000);
            try {
              const r = await real(opciones.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: opciones.data, signal: corte.signal });
              if (![502, 503, 504].includes(r.status)) return json(r.status, await r.json().catch(() => ({})));
            } catch (e) {
              if (e.name === 'AbortError') return json(504, { message: 'El sistema tardó demasiado. Revise el Historial de ventas antes de repetir la venta.' });
            } finally { clearTimeout(reloj); }
          }
          // Sin conexión: se guarda aquí. Si el sistema llegó a registrarla, el reenvío la reconoce por su código.
          let venta;
          try { venta = guardar(data); }
          catch { return json(507, { message: 'No se pudo guardar en este equipo. Anote la venta a mano y avise al encargado.' }); }
          if (marco) marco.srcdoc = comprobante(venta);
          json(200, { success: true, offline: true, factura_id: 'pendiente', numero_factura: 'PENDIENTE', tipo_documento: data.es_nota_venta ? 'nota_venta' : 'factura' });
          marcarTicket(true); // después de que la pantalla puso su propio título
        },
        abort() {},
      };
    });
    return true;
  }
  if (!conectar()) { const t = setInterval(() => conectar() && clearInterval(t), 200); }
})();
