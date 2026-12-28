// GENERADO desde layout/header.blade.php (scripts inline)
(function(){try{

// window.SIAT_CODIGO_PUNTO_VENTA lo define el layout con el PV activo.

}catch(e){console.error('[chavix-header]',e)}})();
(function(){try{

window.chavixBarra = '<style>.chx-bar{position:sticky;top:0;z-index:50;display:flex;gap:8px;justify-content:center;padding:8px;background:#1a2836;margin:0 0 8px}'
    + '.chx-bar button{border:0;border-radius:4px;padding:7px 20px;font:600 12px Arial,sans-serif;cursor:pointer;color:#fff}'
    + '.chx-bar .p{background:#28a745}.chx-bar .c{background:#6c757d}@media print{.chx-bar{display:none!important}}</style>'
    + '<div class="chx-bar"><button class="p" onclick="window.print()">Imprimir</button>'
    + '<button class="c" onclick="window.close();setTimeout(function(){if(!window.closed){history.length>1?history.back():(location.href=\x27/\x27)}},250)">Cerrar</button></div>'
    + '<script>document.addEventListener("keydown",function(e){if(e.key==="Escape")window.close()})<\/script>';

}catch(e){console.error('[chavix-header]',e)}})();
(function(){try{

window.chavixVista = (function () {
    var ov, frame, titleEl, box, actual = null;

    function construir() {
        if (ov) return;
        var st = document.createElement('style');
        st.textContent =
            '#chxVista{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:none;align-items:center;justify-content:center;padding:10px}' +
            '#chxVista .box{background:#fff;border-radius:12px;display:flex;flex-direction:column;width:100%;max-width:420px;height:92vh;max-height:92vh;overflow:hidden;box-shadow:0 15px 40px rgba(0,0,0,.4)}' +
            '#chxVista .hd{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;background:#1a2836;color:#fff;font:700 14px Arial,sans-serif}' +
            '#chxVista .hd button{background:none;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0 4px}' +
            '#chxVista iframe{flex:1;width:100%;border:0;background:#e9ecef}' +
            '#chxVista .ft{display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:center;padding:10px;background:#f5f6fa;border-top:1px solid #e0e0e0}' +
            '#chxVista .ft button{border:0;border-radius:6px;padding:9px 24px;font:600 13px Arial,sans-serif;color:#fff;cursor:pointer}' +
            '#chxVista .ft .p{background:#28a745}#chxVista .ft .d{background:#0d6efd}#chxVista .ft .c{background:#6c757d}#chxVistaMsg{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#1a2836;color:#fff;padding:10px 18px;border-radius:8px;font:600 13px Arial,sans-serif;z-index:100001;display:none;box-shadow:0 6px 20px rgba(0,0,0,.35)}';
        document.head.appendChild(st);
        ov = document.createElement('div');
        ov.id = 'chxVista';
        ov.innerHTML = '<div class="box"><div class="hd"><span id="chxVistaT">Vista previa</span>' +
            '<button type="button" aria-label="Cerrar" onclick="chavixVista.cerrar()">&times;</button></div>' +
            '<iframe id="chxVistaF" title="Vista previa de impresión"></iframe>' +
            '<div class="ft"><label id="chxImpWrap" style="display:none;align-items:center;gap:6px;font:600 12px Arial,sans-serif;color:#333">Impresora: <select id="chxImpSel" style="max-width:210px;padding:6px;border:1px solid #bbb;border-radius:6px;font-size:12px" onchange="chavixVista.guardarImpresora(this.value)"></select></label>' +
            '<button type="button" class="p" onclick="chavixVista.imprimir()">Imprimir</button>' +
            '<button type="button" class="d" onclick="chavixVista.pdf()">Descargar PDF</button>' +
            '<button type="button" class="c" onclick="chavixVista.cerrar()">Cerrar</button></div></div>';
        document.body.appendChild(ov);
        box = ov.querySelector('.box');
        frame = ov.querySelector('iframe');
        titleEl = ov.querySelector('#chxVistaT');
        ov.addEventListener('click', function (e) { if (e.target === ov) cerrar(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov.style.display === 'flex') cerrar(); });
        frame.addEventListener('load', alCargar);
    }

    // Oculta las barras propias del documento (el modal ya tiene Imprimir / Cerrar) y
    // escala el contenido para que SIEMPRE se vea completo, aunque la ventana sea chica.
    function alCargar() {
        var d, w;
        try { d = frame.contentDocument; w = frame.contentWindow; } catch (e) { return; }
        if (!d || !d.documentElement || !d.body || !d.body.innerHTML) return;
        if (!d.getElementById('chxVistaCss')) {
            var s = d.createElement('style');
            s.id = 'chxVistaCss';
            s.textContent = '.no-print,.chx-bar,.print-buttons,.electron-titlebar-standalone{display:none!important}@media print{html{zoom:1!important}}' + ((actual && actual.formato === 'thermal') ? 'td[data-l]:empty{display:none!important}' : '') + ((actual && actual.html && actual.formato !== 'thermal') ? 'table:not(.products-table){border-collapse:collapse!important}table:not(.products-table) th,table:not(.products-table) td{border:1px solid #5f6b78!important}' : '');
            (d.head || d.documentElement).appendChild(s);
        }
        // Fechas y cifras en una sola línea (no se parten en 3 renglones)
        try {
            d.querySelectorAll('td').forEach(function (td) {
                var t = (td.textContent || '').trim();
                if (/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/.test(t) || /^(Bs\.?\s*)?-?\d[\d.,]*$/.test(t)) td.style.whiteSpace = 'nowrap';
            });
        } catch (e) {}
        // Encabezados numéricos alineados a la derecha igual que sus valores
        try {
            d.querySelectorAll('table').forEach(function (t) {
                t.querySelectorAll('thead th').forEach(function (th, i) {
                    var tds = t.querySelectorAll('tbody tr td:nth-child(' + (i + 1) + ')');
                    if (!tds.length) return;
                    var todos = true;
                    tds.forEach(function (td) { if (w.getComputedStyle(td).textAlign !== 'right' && td.style.textAlign !== 'right') todos = false; });
                    if (todos) th.style.textAlign = 'right';
                });
            });
        } catch (e) {}
        encajar();
        setTimeout(encajar, 250);
        setTimeout(encajar, 900);
        setTimeout(encajar, 2200);
        try {
            w.addEventListener('beforeprint', function () { d.documentElement.style.zoom = ''; });
            w.addEventListener('afterprint', encajar);
        } catch (e) {}
    }

    function encajar() {
        var d;
        try { d = frame.contentDocument; } catch (e) { return; }
        if (!d || !d.documentElement) return;
        var de = d.documentElement;
        de.style.zoom = '';
        var cw = frame.clientWidth - 18; // deja lugar a la barra vertical
        var w = Math.max(de.scrollWidth, d.body ? d.body.scrollWidth : 0);
        if (w > cw) de.style.zoom = (cw / w).toFixed(4);
        // Verifica tras aplicar el zoom: si todavía hay desborde horizontal, reduce un poco más
        for (var i = 0; i < 6; i++) {
            var z = parseFloat(de.style.zoom) || 1;
            if (de.scrollWidth <= de.clientWidth + 1) break;
            de.style.zoom = (z * (de.clientWidth - 2) / de.scrollWidth).toFixed(4);
        }
    }

    var _impresoras = null;
    function claveImpresora() { return (actual && actual.formato === 'thermal') ? 'CHAVIX-impresora-ticket' : 'CHAVIX-impresora-carta'; }
    function guardarImpresora(v) { try { localStorage.setItem(claveImpresora(), v || ''); } catch (e) {} }
    // Aplicación de escritorio: deja elegir la impresora según el formato (carta ≠ ticket)
    function prepararImpresoras() {
        var api = window.electronAPI, wrap = document.getElementById('chxImpWrap'), sel = document.getElementById('chxImpSel');
        if (!api || typeof api.listPrinters !== 'function' || !wrap || !sel) return;
        var pintar = function (lista) {
            var guardada = ''; try { guardada = localStorage.getItem(claveImpresora()) || ''; } catch (e) {}
            var termico = actual && actual.formato === 'thermal';
            sel.innerHTML = '<option value="">(Predeterminada de Windows)</option>' + lista.map(function (p) {
                return '<option value="' + String(p.name).replace(/"/g, '&quot;') + '"' + (p.name === guardada ? ' selected' : '') + '>' + p.name + (p.isDefault ? ' ★' : '') + '</option>';
            }).join('');
            wrap.style.display = 'flex';
            // Aviso: documento en carta pero la impresora predeterminada es de tickets/etiquetas
            var def = lista.filter(function (p) { return p.isDefault; })[0];
            if (!termico && !guardada && def && /ZQ\d|ZPL|zebra|label|etiqueta|ticket|thermal|t[eé]rmic|POS|TM-|80\s?mm/i.test(def.name)) {
                mensaje('Tu impresora predeterminada (' + def.name + ') es de tickets: elige una impresora para hoja carta.', 6500);
            }
        };
        if (_impresoras) pintar(_impresoras);
        else api.listPrinters().then(function (l) { _impresoras = l || []; pintar(_impresoras); });
    }

    function abrir(o) {
        construir();
        actual = o;
        setTimeout(prepararImpresoras, 0);
        var termico = o.formato === 'thermal';
        box.style.maxWidth = termico ? '420px' : '920px';
        titleEl.textContent = o.titulo || 'Vista previa';
        ov.style.display = 'flex';
        if (o.url) { frame.removeAttribute('srcdoc'); frame.src = o.url; }
        else { frame.removeAttribute('src'); frame.srcdoc = o.html || ''; }
        window.removeEventListener('resize', encajar);
        window.addEventListener('resize', encajar);
    }

    function cerrar() {
        if (!ov) return;
        ov.style.display = 'none';
        frame.removeAttribute('srcdoc');
        frame.src = 'about:blank';
        actual = null;
    }

    function mensaje(t, ms) {
        var m = document.getElementById('chxVistaMsg');
        if (!m) { m = document.createElement('div'); m.id = 'chxVistaMsg'; document.body.appendChild(m); }
        m.textContent = t; m.style.display = 'block';
        clearTimeout(m._t); m._t = setTimeout(function () { m.style.display = 'none'; }, ms || 3500);
    }

    // HTML del documento tal como se ve (sin el zoom de ajuste a pantalla)
    function htmlDocumento() {
        var d = frame && frame.contentDocument;
        if (!d || !d.documentElement) return null;
        var de = d.documentElement, z = de.style.zoom;
        de.style.zoom = '';
        var html = '<!DOCTYPE html>' + de.outerHTML;
        de.style.zoom = z;
        return html;
    }
    function opcionesPapel(html) {
        var termico = actual && actual.formato === 'thermal';
        var horiz = !termico && /@page\s*\{[^}]*landscape/i.test(html || '');
        var impresora = '';
        try { impresora = localStorage.getItem(termico ? 'CHAVIX-impresora-ticket' : 'CHAVIX-impresora-carta') || ''; } catch (e) {}
        return { formato: termico ? 'thermal' : 'letter', landscape: horiz, deviceName: impresora };
    }
    function nombreArchivo() {
        var f = new Date().toISOString().slice(0, 10);
        return ((actual && actual.titulo) || 'documento') + ' ' + f;
    }

    // Imprimir: en la aplicación de escritorio va DIRECTO a la impresora (sin cuadro de diálogo)
    function imprimir() {
        if (!frame || !frame.contentWindow) return;
        var api = window.electronAPI;
        var html = htmlDocumento();
        if (api && typeof api.printSilent === 'function' && html) {
            mensaje('Enviando a la impresora…', 2500);
            api.printSilent(html, opcionesPapel(html)).then(function (r) {
                if (r && r.ok) { mensaje('Enviado a la impresora', 2500); return; }
                mensaje('No se pudo imprimir directo' + (r && r.error ? ' (' + r.error + ')' : ''), 4500);
            }).catch(function (e) { mensaje('No se pudo imprimir directo' + (e && e.message ? ': ' + e.message : ''), 4500); });
            return;
        }
        mensaje('La impresión silenciosa de Electron no está disponible.', 4500);
    }

    // Descargar PDF: guarda el archivo directamente (aplicación de escritorio)
    function pdf() {
        var api = window.electronAPI;
        var html = htmlDocumento();
        if (api && typeof api.savePdf === 'function' && html) {
            mensaje('Generando PDF…', 2500);
            api.savePdf(html, opcionesPapel(html), nombreArchivo()).then(function (r) {
                if (r && r.ok) mensaje('PDF guardado en: ' + r.ruta, 5000);
                else if (r && r.cancelado) mensaje('Descarga cancelada', 2000);
                else mensaje('No se pudo generar el PDF' + (r && r.error ? ': ' + r.error : ''), 5000);
            });
            return;
        }
        // Navegador: el diálogo de impresión permite elegir «Guardar como PDF»
        mensaje('Elige «Guardar como PDF» como impresora', 4000);
        frame.contentWindow.focus(); frame.contentWindow.print();
    }

    return { abrir: abrir, cerrar: cerrar, imprimir: imprimir, pdf: pdf, encajar: encajar, guardarImpresora: guardarImpresora };
})();

// Constructor genérico de listados/informes (carta u 80 mm) con el mismo estilo que el resto del sistema
window.chavixEmpresa = window.chavixEmpresa || { nombre: 'CHAVIX', nit: '', direccion: '', telefono: '' };
chavixVista.lista = function (o) {
    var esc = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var E = window.chavixEmpresa || {};
    var cab = o.cabeceras || [], filas = o.filas || [], res = o.resumen || {};
    var termico = o.formato === 'thermal';
    var ahora = new Date();
    var fecha = ahora.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + ahora.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
    var num = function (v) { return /^\s*(Bs\.?\s*)?-?\d[\d.,]*\s*$/.test(String(v)); };
    var meta = [E.nit ? 'NIT: ' + E.nit : '', E.direccion || '', E.telefono ? 'Telf: ' + E.telefono : ''].filter(Boolean);
    var resH = Object.keys(res).map(function (k) { return '<div class="ri"><span>' + esc(k) + '</span><b>' + esc(res[k]) + '</b></div>'; }).join('');
    var css, body;
    if (termico) {
        css = '*{margin:0;padding:0;box-sizing:border-box}body{font-family:"Courier New",monospace;font-size:10px;width:80mm;padding:4mm}.c{text-align:center}.b{font-weight:bold}.sep{border-top:1px dashed #000;margin:4px 0}.ri{display:flex;justify-content:space-between;gap:6px;padding:1px 0}.reg{padding:3px 0;border-bottom:1px dotted #888;page-break-inside:avoid}.reg .n{font-weight:bold}@page{size:80mm auto;margin:0}';
        body = (window.chavixBarra || '') + '<div class="c b" style="font-size:13px">' + esc(E.nombre) + '</div>' + meta.map(function (m) { return '<div class="c">' + esc(m) + '</div>'; }).join('') +
            '<div class="sep"></div><div class="c b">' + esc(o.titulo) + '</div><div class="c">' + fecha + '</div><div class="sep"></div>' + resH + '<div class="sep"></div>' +
            (filas.length ? filas.map(function (f) {
                var h = '<div class="reg"><div class="n">' + esc(f[0]) + (cab.length > 1 && f[1] ? ' — ' + esc(f[1]) : '') + '</div>';
                for (var i = 2; i < cab.length; i++) { if (f[i] === '' || f[i] == null) continue; h += '<div class="ri"><span>' + esc(cab[i]) + '</span><span>' + esc(f[i]) + '</span></div>'; }
                return h + '</div>';
            }).join('') : '<div class="c">Sin registros</div>') +
            '<div class="sep"></div><div class="c">' + filas.length + ' registro(s) — Sistema CHAVIX</div>';
    } else {
        // Formato carta (igual que la factura en carta): logo + negocio a la izquierda, identificación a la derecha, título centrado,
        // datos en dos columnas, tabla azul #355a93 con encabezado repetido, barras azules de totales y pie "Impreso". Sin QR ni firmas.
        var land = cab.length >= 7 || (o.secciones || []).some(function (s) { return (s.cabeceras || []).length >= 7; });
        var BARRA = /^(total|ingresos?|salidas?|egresos?|saldo|subtotal|descuento|importe)/i;
        var datos = Object.keys(res).filter(function (k) { return !BARRA.test(k); }), barrasK = Object.keys(res).filter(function (k) { return BARRA.test(k); });
        var barras = barrasK.map(function (k) { return [k, res[k]]; }).concat(o.barras || []);
        var suc = (E.sucursal == null || String(E.sucursal) === '0' || E.sucursal === '') ? 'Casa Matriz' : 'Sucursal ' + E.sucursal;
        var rz = E.razonSocial || E.nombre || '', nn = E.nombreNegocio || '';
        var lineas = ['<div><strong>' + esc(suc) + '</strong></div>'].concat([E.direccion, E.ciudad, E.telefono ? 'Telf: ' + E.telefono : ''].filter(Boolean).map(function (m) { return '<div>' + esc(m) + '</div>'; })).join('');
        var W = land ? '279.4mm' : '215.9mm', H = land ? '215.9mm' : '279.4mm';
        css = '*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:10px;background:#d6d6d6;color:#111}' +
            '@page{size:' + (land ? '11in 8.5in' : '8.5in 11in') + ';margin:12mm 15mm 10mm}' +
            '.page{background:#fff;width:' + W + ';min-height:' + H + ';margin:16px auto;padding:12mm 15mm 10mm;box-shadow:0 2px 16px rgba(0,0,0,.25);display:flex;flex-direction:column}.page>.body{flex:1}' +
            '.document-title{margin:8px 0 10px;font-size:16px;font-weight:700;text-align:center;text-transform:uppercase}' +
            '.doc-header{display:flex;justify-content:space-between;align-items:flex-start;gap:22px;margin-bottom:12px}.header-left{flex:1;display:flex;gap:12px;align-items:flex-start}.header-logo img{max-height:62px;max-width:72px;object-fit:contain}' +
            '.company-name{font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:1px}.company-meta{font-size:8px;line-height:1.35}' +
            '.header-right{width:205px;flex-shrink:0}.header-right>div{display:grid;grid-template-columns:90px 1fr;gap:5px;margin-bottom:4px;font-size:8px;line-height:1.25}.header-right span{overflow-wrap:anywhere}' +
            '.buyer-row{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:10px 0 12px;font-size:8px;line-height:1.65}.buyer-row span.v{overflow-wrap:anywhere}' +
            '.products-table{width:100%;border-collapse:collapse;margin-bottom:8px;font-size:8px}.products-table thead{display:table-header-group}' +
            '.products-table thead th{background:#355a93!important;color:#fff!important;padding:4px 5px;text-align:center;font-weight:700;font-size:7.5px;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}.products-table thead th.r{text-align:right}' +
            '.products-table tbody td{padding:2px 4px;border-bottom:1px dotted #222;vertical-align:top;overflow-wrap:anywhere}.products-table tbody tr{page-break-inside:avoid;break-inside:avoid}.r{text-align:right}.c{text-align:center}' +
            '.totals-wrap{display:flex;justify-content:flex-end;margin-bottom:8px;page-break-inside:avoid;break-inside:avoid}.totals-box{min-width:165px}' +
            '.t-row{display:flex;justify-content:space-between;gap:12px;padding:4px 8px;font-size:8px;margin-bottom:3px;background:#355a93;color:#fff;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}.t-row.total{font-size:9px;padding:5px 8px}' +
            '.footer-block{margin-top:24px;page-break-inside:avoid}.page-footer{border-top:1px solid #dee2e6;padding-top:3px;display:flex;justify-content:space-between;gap:12px;font-size:6px;color:#777}' +
            '@media print{body{background:#fff}.page{box-shadow:none;width:auto;min-height:' + (land ? '190mm' : '257mm') + ';margin:0;padding:0}}';
        var der = cab.map(function (_, i) { var n = 0, t = 0; filas.forEach(function (f) { if (f[i] !== '' && f[i] != null) { t++; if (num(f[i])) n++; } }); return t > 0 && n / t >= 0.8; });
        var tabla = function (cb, fl, dr) {
            return '<table class="products-table"><thead><tr>' + cb.map(function (h, i) { return '<th' + (dr[i] ? ' class="r"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
                (fl.length ? fl.map(function (f) { return '<tr>' + cb.map(function (h, i) { return '<td' + (dr[i] ? ' class="r"' : '') + '>' + esc(f[i]) + '</td>'; }).join('') + '</tr>'; }).join('')
                    : '<tr><td colspan="' + cb.length + '" class="c">Sin registros</td></tr>') + '</tbody></table>';
        };
        var mitad = Math.ceil(datos.length / 2);
        var fila2 = function (ks) { return '<div>' + ks.map(function (k) { return '<div><strong>' + esc(k).toUpperCase() + ':</strong> <span class="v">' + esc(res[k]) + '</span></div>'; }).join('') + '</div>'; };
        var logoH = E.logo ? '<div class="header-logo"><img src="' + esc(E.logo) + '" alt="Logo" onerror="this.parentNode.remove()"></div>' : '';
        body = (window.chavixBarra || '') + '<div class="page"><div class="body"><div class="doc-header"><div class="header-left">' + logoH + '<div class="company-meta"><div class="company-name">' + esc(rz) + '</div>' +
            (nn && nn !== rz ? '<div class="company-name">' + esc(nn) + '</div>' : '') + lineas + '</div></div>' +
            '<div class="header-right">' + (E.nit ? '<div><strong>NIT:</strong><span>' + esc(E.nit) + '</span></div>' : '') + '<div><strong>FECHA:</strong><span>' + fecha + '</span></div><div><strong>REGISTROS:</strong><span>' + filas.length + '</span></div></div></div>' +
            '<div class="document-title">' + esc(o.titulo) + '</div>' + (datos.length ? '<div class="buyer-row">' + fila2(datos.slice(0, mitad)) + fila2(datos.slice(mitad)) + '</div>' : '') +
            (o.tituloTabla ? '<div style="margin:10px 0 4px;font-size:9px;font-weight:700;text-transform:uppercase;color:#355a93">' + esc(o.tituloTabla) + '</div>' : '') +
            tabla(cab, filas, der) + (o.secciones || []).map(function (sc) {
                var d2 = (sc.cabeceras || []).map(function (_, i) { var n = 0, t = 0; (sc.filas || []).forEach(function (f) { if (f[i] !== '' && f[i] != null) { t++; if (num(f[i])) n++; } }); return t > 0 && n / t >= 0.8; });
                return '<div style="margin:10px 0 4px;font-size:9px;font-weight:700;text-transform:uppercase;color:#355a93">' + esc(sc.titulo) + '</div>' + tabla(sc.cabeceras || [], sc.filas || [], d2);
            }).join('') +
            (barras.length ? '<div class="totals-wrap"><div class="totals-box">' + barras.map(function (b, i) { return '<div class="t-row' + (i === barras.length - 1 ? ' total' : '') + '"><span>' + esc(b[0]).toUpperCase() + ':</span><span>' + esc(b[1]) + '</span></div>'; }).join('') + '</div></div>' : '') +
            '</div><div class="footer-block"><div class="page-footer"><span>' + esc(E.footer || '') + '</span><span>Impreso: ' + fecha + '</span></div></div></div>';
    }
    chavixVista.abrir({ titulo: o.titulo, formato: o.formato, html: '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>' + esc(o.titulo) + '</title><style>' + css + '</style></head><body>' + body + '</body></html>' });
};

// Los informes/listados siempre salen como TABLA en hoja carta (el térmico es solo para tickets/comprobantes)
window.chavixInforme = function (cb) { cb('letter'); };

// Reemplazo directo de window.open('', ...) + document.write(html): muestra el HTML en el modal
window.chavixVentana = function (titulo, formato) {
    var o = {
        h: '',
        document: {
            open: function () {},
            write: function (x) { o.h += x; },
            close: function () {
                chavixVista.abrir({ html: o.h, titulo: titulo, formato: formato || (/width:\s*80mm/.test(o.h) ? 'thermal' : 'letter') });
            }
        },
        focus: function () {}, print: function () {}, close: function () {}
    };
    return o;
};

}catch(e){console.error('[chavix-header]',e)}})();
(function(){try{

(function() {
    console.log('═══════════════════════════════════════════');
    console.log('[CHAVIX] Script de controles de ventana CARGADO');
    console.log('[CHAVIX] ¿electronAPI disponible?', !!window.electronAPI);
    if (window.electronAPI) {
        console.log('[CHAVIX] electronAPI métodos:', Object.keys(window.electronAPI));
        console.log('[CHAVIX] minimize:', typeof window.electronAPI.minimize);
        console.log('[CHAVIX] maximize:', typeof window.electronAPI.maximize);
        console.log('[CHAVIX] close:', typeof window.electronAPI.close);
    } else {
        console.warn('[CHAVIX] electronAPI NO disponible — modo navegador');
    }
    console.log('═══════════════════════════════════════════');

    var btnMin   = document.getElementById('chavix-btn-min');
    var btnMax   = document.getElementById('chavix-btn-max');
    var btnClose = document.getElementById('chavix-btn-close');
    var iconMax  = document.getElementById('chavix-icon-max');

    console.log('[CHAVIX] Botones encontrados:', {
        minimizar: !!btnMin,
        maximizar: !!btnMax,
        cerrar: !!btnClose
    });

    // ── Hover effects ──
    [btnMin, btnMax].forEach(function(btn) {
        if (!btn) return;
        btn.addEventListener('mouseenter', function() { btn.style.background = 'rgba(255,255,255,0.1)'; btn.style.color = '#fff'; });
        btn.addEventListener('mouseleave', function() { btn.style.background = 'none'; btn.style.color = '#8899aa'; });
    });
    if (btnClose) {
        btnClose.addEventListener('mouseenter', function() { btnClose.style.background = '#e81123'; btnClose.style.color = '#fff'; });
        btnClose.addEventListener('mouseleave', function() { btnClose.style.background = 'none'; btnClose.style.color = '#8899aa'; });
    }

    // ── MINIMIZAR ──
    if (btnMin) btnMin.addEventListener('click', function() {
        console.log('[CHAVIX] Click en MINIMIZAR');
        if (window.electronAPI && window.electronAPI.minimize) {
            console.log('[CHAVIX] → Llamando electronAPI.minimize()...');
            window.electronAPI.minimize();
            console.log('[CHAVIX] electronAPI.minimize() ejecutado');
        } else {
            console.log('[CHAVIX] → Sin electronAPI, usando fallback navegador (blur)');
            try { window.blur(); } catch(e) { console.error('[CHAVIX] Error:', e); }
        }
    });

    // ── MAXIMIZAR / RESTAURAR ──
    if (btnMax) btnMax.addEventListener('click', function() {
        console.log('[CHAVIX] Click en MAXIMIZAR');
        if (window.electronAPI && window.electronAPI.maximize) {
            console.log('[CHAVIX] → Llamando electronAPI.maximize()...');
            window.electronAPI.maximize();
            console.log('[CHAVIX] electronAPI.maximize() ejecutado');
        } else {
            console.log('[CHAVIX] → Sin electronAPI, usando Fullscreen API');
            try {
                if (!document.fullscreenElement) {
                    console.log('[CHAVIX] → Entrando a pantalla completa...');
                    document.documentElement.requestFullscreen();
                } else {
                    console.log('[CHAVIX] → Saliendo de pantalla completa...');
                    document.exitFullscreen();
                }
            } catch(e) {
                console.error('[CHAVIX] Error fullscreen:', e);
            }
        }
    });

    // Cambiar ícono cuando cambia fullscreen
    document.addEventListener('fullscreenchange', function() {
        console.log('[CHAVIX] Fullscreen cambió:', !!document.fullscreenElement);
        if (iconMax) {
            if (document.fullscreenElement) {
                iconMax.innerHTML = '<path d="M3 1h4v2H3v4H1V3a2 2 0 012-2zM9 1h-2v2h2v2h2V3a2 2 0 00-2-2zM1 7v2a2 2 0 002 2h2V9H3V7H1zM9 11h2V9h-2v-2H7v4h2z" fill="currentColor"/>';
            } else {
                iconMax.innerHTML = '<rect x="1" y="1" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" rx="1.5"/>';
            }
        }
    });

    // ── CERRAR ──
    if (btnClose) btnClose.addEventListener('click', async function() {
        console.log('[CHAVIX] Click en CERRAR');
        if (window.electronAPI && window.electronAPI.close) {
            console.log('[CHAVIX] → Llamando electronAPI.close()...');
            window.electronAPI.close();
        } else {
            console.log('[CHAVIX] → Sin electronAPI, cerrando sesión');
            // confirm() está sobrescrito y devuelve una Promise
            if (await confirm('¿Desea cerrar la sesión?')) {
                // La ruta de logout es POST (GET /logout devuelve 405)
                var f = document.createElement('form');
                f.method = 'POST';
                f.action = '/api/auth/logout';
                f.innerHTML = '';
                document.body.appendChild(f);
                f.submit();
            }
        }
    });

    // ═══════════════════════════════════════════════════════════════════
    // ══ INDICADOR DE CONEXIÓN CON IMPUESTOS (SIAT) ═══════════════════
    // ═══════════════════════════════════════════════════════════════════
    (function() {
        var statusDot = document.getElementById('siat-status-dot');
        var statusText = document.getElementById('siat-status-text');
        var indicator = document.getElementById('siat-connection-indicator');
        var estadoAnterior = null;
        var procesandoPendientes = false;

        // Al recuperar conexión con SIAT (veníamos de sin-internet/desconectado/verificando),
        // dispara de inmediato el envío de facturas offline pendientes en vez de esperar a
        // que corra el schedule programado (hasta 1 hora de espera). Evita duplicar el
        // disparo si ya hay uno en curso.
        function procesarPendientesSiAplica() {
            if (procesandoPendientes) return;
            procesandoPendientes = true;

            fetch('/api/siat/contingencias/procesar-pendientes', { method: 'POST' })
                .then(function(response) { return response.json(); })
                .then(function(data) {
                    console.log('[SIAT] Envío automático al recuperar conexión:', data);
                })
                .catch(function(error) {
                    console.warn('[SIAT] No se pudo procesar pendientes automáticamente:', error);
                })
                .finally(function() {
                    procesandoPendientes = false;
                });
        }

        function setStatus(estado) {
            console.log('[SIAT] Estableciendo estado:', estado);

            // "verificando" es un estado transitorio que precede a CADA chequeo (incluso
            // cuando ya estábamos conectados), así que no cuenta como "veníamos
            // desconectados". Solo dispara si el último estado ESTABLE fue de falla.
            if (estado === 'conectado' && (estadoAnterior === 'sin-internet' || estadoAnterior === 'desconectado' || estadoAnterior === 'contingencia')) {
                console.log('[SIAT] Conexión recuperada, procesando pendientes...');
                procesarPendientesSiAplica();
            }
            if (estado !== 'verificando') {
                estadoAnterior = estado;
            }

            switch(estado) {
                case 'sin-internet':
                    // Sin Internet
                    statusDot.style.background = '#ef4444';
                    statusDot.style.boxShadow = '0 0 8px rgba(239, 68, 68, 0.6)';
                    statusText.textContent = 'Sin Internet';
                    statusText.style.color = '#ef4444';
                    indicator.style.background = 'rgba(239, 68, 68, 0.1)';
                    indicator.title = 'No hay conexión a Internet';
                    break;
                    
                case 'conectado':
                    // Conectado
                    statusDot.style.background = '#22c55e';
                    statusDot.style.boxShadow = '0 0 8px rgba(34, 197, 94, 0.6)';
                    statusText.textContent = 'Conectado';
                    statusText.style.color = '#22c55e';
                    indicator.style.background = 'rgba(34, 197, 94, 0.1)';
                    indicator.title = 'Impuestos (SIAT) responde';
                    break;
                    
                case 'simulacion':
                    // Modo Inspección: SIAT se trata como inaccesible aunque responda
                    statusDot.style.background = '#f59e0b';
                    statusDot.style.boxShadow = '0 0 8px rgba(245, 158, 11, 0.6)';
                    statusText.textContent = 'Simulación';
                    statusText.style.color = '#f59e0b';
                    indicator.style.background = 'rgba(245, 158, 11, 0.1)';
                    indicator.title = 'Modo Inspección activo: se simula que Impuestos (SIAT) no responde; las facturas salen fuera de línea';
                    break;

                case 'contingencia':
                    // Contingencia real: se emite fuera de línea hasta enviar el paquete
                    statusDot.style.background = '#f59e0b';
                    statusDot.style.boxShadow = '0 0 8px rgba(245, 158, 11, 0.6)';
                    statusText.textContent = 'Contingencia';
                    statusText.style.color = '#f59e0b';
                    indicator.style.background = 'rgba(245, 158, 11, 0.1)';
                    indicator.title = 'Emitiendo fuera de línea: las facturas se envían por paquete al cerrar la contingencia';
                    break;

                case 'desconectado':
                    // � Desconectado de SIAT
                    statusDot.style.background = '#ef4444';
                    statusDot.style.boxShadow = '0 0 8px rgba(239, 68, 68, 0.6)';
                    statusText.textContent = 'Desconectado';
                    statusText.style.color = '#ef4444';
                    indicator.style.background = 'rgba(239, 68, 68, 0.1)';
                    indicator.title = 'Desconectado de Impuestos (SIAT)';
                    break;
                    
                case 'verificando':
                    // Verificando
                    statusDot.style.background = '#f59e0b';
                    statusDot.style.boxShadow = '0 0 8px rgba(245, 158, 11, 0.6)';
                    statusText.textContent = 'Verificando...';
                    statusText.style.color = '#f59e0b';
                    indicator.style.background = 'rgba(245, 158, 11, 0.1)';
                    indicator.title = 'Verificando conexión...';
                    break;
            }
        }

        function updateSiatStatus() {
            // 1. Primero verificar si hay conexión a Internet
            if (!navigator.onLine) {
                console.log('[SIAT] Sin conexión a Internet');
                setStatus('sin-internet');
                return;
            }

            console.log('[SIAT] Hay conexión a Internet, verificando SIAT...');
            setStatus('verificando');

            // 2. Luego verificar conexión a SIAT
            fetch('/api/siat/connection-status', { 
                signal: AbortSignal.timeout(20000) // el SIN puede tardar; 5 s daba falsos 'Desconectado'
            })
                .then(response => response.json())
                .then(data => {
                    console.log('[SIAT] Respuesta del servidor:', data);
                    
                    if (data.simulacion) {
                        setStatus('simulacion');
                    } else if (data.fuera_de_linea) {
                        setStatus('contingencia');
                    } else if (data.conectado) {
                        setStatus('conectado');
                    } else {
                        setStatus('desconectado');
                    }
                })
                .catch(error => {
                    console.error('[SIAT] Error al verificar conexión:', error);
                    
                    // Si falla el fetch, probablemente el servidor no responde
                    if (error.name === 'AbortError') {
                        console.log('[SIAT] Timeout: servidor no responde');
                    }
                    setStatus('desconectado');
                });
        }

        // 3. Escuchar cambios de conexión de Internet
        window.addEventListener('online', function() {
            console.log('[SIAT] Conexión a Internet restaurada');
            updateSiatStatus();
        });

        window.addEventListener('offline', function() {
            console.log('[SIAT] Conexión a Internet perdida');
            setStatus('sin-internet');
        });

        // 4. Verificar estado al cargar la página
        updateSiatStatus();

        // 5. Verificar cada 30 segundos
        setInterval(updateSiatStatus, 30000);
    })();

    // ═══ Renovar CUFD — modal flotante ═══
    window.renovarCufdManual = function(btn, pv) {
        var overlay = document.getElementById('cufd-modal-overlay');
        var body    = document.getElementById('cufd-modal-body');

        body.innerHTML =
            '<div style="text-align:center;padding:16px 0;">' +
            '<div style="width:32px;height:32px;border:3px solid #2a3f55;border-top-color:#22c55e;border-radius:50%;animation:spin .8s linear infinite;margin:0 auto 12px;"></div>' +
            '<p style="color:#c8d8e8;font-size:13px;margin:0;">Conectando con SIAT…</p>' +
            '</div>';
        overlay.style.display = 'flex';
        if (btn) { btn.disabled = true; }

        fetch('/siat/cufd?pv=' + encodeURIComponent(pv), {
            headers: { 'X-Requested-With': 'XMLHttpRequest' }
        })
        .then(function(r) { return r.json(); })
        .then(function(d) {
            if (btn) { btn.disabled = false; }
            if (d.success) {
                var vigencia = d.data && d.data.fecha_vigencia
                    ? new Date(d.data.fecha_vigencia).toLocaleString('es-BO')
                    : '—';
                body.innerHTML =
                    '<div style="text-align:center;">' +
                    '<div style="font-size:32px;margin-bottom:8px;"><i class="fa-solid fa-circle-check" style="color:#16a34a" aria-hidden="true"></i></div>' +
                    '<p style="color:#22c55e;font-weight:700;font-size:15px;margin:0 0 12px;">CUFD renovado exitosamente</p>' +
                    '</div>' +
                    '<div style="background:#0d1e2c;border-radius:8px;padding:12px 14px;font-size:12px;color:#8899aa;">' +
                    '<div style="margin-bottom:6px;"><span style="color:#4a90d9;font-weight:600;">CUFD:</span><br>' +
                    '<span style="color:#e0e8f0;word-break:break-all;font-size:11px;">' + (d.data.cufd || '—') + '</span></div>' +
                    '<div style="margin-bottom:6px;"><span style="color:#4a90d9;font-weight:600;">Código control:</span> ' +
                    '<span style="color:#e0e8f0;">' + (d.data.codigo_control || '—') + '</span></div>' +
                    '<div><span style="color:#4a90d9;font-weight:600;">Vigencia hasta:</span> ' +
                    '<span style="color:#e0e8f0;">' + vigencia + '</span></div>' +
                    '</div>' +
                    '<button onclick="document.getElementById(\'cufd-modal-overlay\').style.display=\'none\';if(window.siatPanelRefresh)window.siatPanelRefresh();location.reload();" ' +
                    'style="margin-top:16px;width:100%;background:#1a7a3f;color:#fff;border:none;padding:9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer;">' +
                    'Cerrar y recargar</button>';
            } else {
                body.innerHTML =
                    '<div style="text-align:center;">' +
                    '<div style="font-size:32px;margin-bottom:8px;"><i class="fa-solid fa-circle-xmark" style="color:#dc2626" aria-hidden="true"></i></div>' +
                    '<p style="color:#ef4444;font-weight:700;font-size:14px;margin:0 0 10px;">Error al renovar CUFD</p>' +
                    '<p style="color:#8899aa;font-size:12px;margin:0 0 16px;">' + (d.error || 'Error desconocido') + '</p>' +
                    '</div>' +
                    '<button onclick="document.getElementById(\'cufd-modal-overlay\').style.display=\'none\';" ' +
                    'style="width:100%;background:#2a3f55;color:#c8d8e8;border:none;padding:9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer;">' +
                    'Cerrar</button>';
            }
        })
        .catch(function(err) {
            if (btn) { btn.disabled = false; }
            body.innerHTML =
                '<div style="text-align:center;">' +
                '<div style="font-size:32px;margin-bottom:8px;"><i class="fa-solid fa-triangle-exclamation" style="color:#d97706" aria-hidden="true"></i></div>' +
                '<p style="color:#f59e0b;font-weight:700;font-size:14px;margin:0 0 10px;">Error de red</p>' +
                '<p style="color:#8899aa;font-size:12px;margin:0 0 16px;">' + err.message + '</p>' +
                '</div>' +
                '<button onclick="document.getElementById(\'cufd-modal-overlay\').style.display=\'none\';" ' +
                'style="width:100%;background:#2a3f55;color:#c8d8e8;border:none;padding:9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer;">' +
                'Cerrar</button>';
        });
    };

    // ═══════════════════════════════════════════════════════════════════
    // ══ CAMPANITA DE NOTIFICACIONES SIAT ═════════════════════════════
    // ═══════════════════════════════════════════════════════════════════
    (function() {
        var badge    = document.getElementById('chavix-notif-badge');
        var dropdown = document.getElementById('chavix-notif-dropdown');
        var body     = document.getElementById('chavix-notif-body');
        var btn      = document.getElementById('chavix-notif-btn');
        var isOpen   = false;
        var lastData = null;
        var autoRegistrando = false;
        var autoCicloEjecutado = false;

        // Auto-registrar evento cuando internet vuelve y hay pendientes
        window.addEventListener('online', function() {
            if (autoRegistrando) return;
            if (!lastData) return;
            // Modo Inspección SIAT: el evento y su motivo los elige la persona en el panel.
            if (lastData.modo_inspeccion) return;
            if (lastData.hay_evento_activo) return;
            if (!lastData.hay_pendientes) return;
            autoRegistrando = true;
            fetch('/api/siat/contingencias/registrar-evento', {
                method: 'POST',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ codigo_motivo: 1 })
            })
                .then(function(r) { return r.json(); })
                .then(function(d) {
                    autoRegistrando = false;
                    if (d.success) {
                        actualizarNotificaciones();
                    }
                })
                .catch(function() {
                    autoRegistrando = false;
                });
        });

        window.toggleNotifDropdown = function(e) {
            if (e) e.stopPropagation();
            isOpen = !isOpen;
            dropdown.style.display = isOpen ? 'block' : 'none';
            if (isOpen) {
                if (lastData) {
                    renderNotifDropdown(lastData);
                } else {
                    renderNotifDropdown(null);
                }
                actualizarNotificaciones();
            }
        };

        // Cerrar dropdown al hacer clic fuera
        document.addEventListener('click', function(e) {
            var container = document.getElementById('chavix-notif-container');
            if (container && !container.contains(e.target)) {
                isOpen = false;
                if (dropdown) dropdown.style.display = 'none';
            }
        });

        var NOTIF_MAP = {
            facturas_pendientes: { icon: '<i class="fas fa-file-invoice" style="color:#4a90d9;font-size:14px;"></i>', label: 'Facturas offline' },
            facturas_rechazadas: { icon: '<i class="fas fa-times-circle" style="color:#ef4444;font-size:14px;"></i>', label: 'Facturas rechazadas' },
            en_siat_pendiente:   { icon: '<i class="fas fa-layer-group" style="color:#4a90d9;font-size:14px;"></i>', label: 'Facturas listas' },
            paquetes_pendientes: { icon: '<i class="fas fa-box" style="color:#22c55e;font-size:14px;"></i>', label: 'Paquetes listos' },
            paquetes_error:      { icon: '<i class="fas fa-exclamation-circle" style="color:#ef4444;font-size:14px;"></i>', label: 'Paquetes con error' },
            evento_activo:       { icon: '<i class="fas fa-exclamation-triangle" style="color:#f59e0b;font-size:14px;"></i>', label: 'Evento activo' },
        };

        function renderNotifDropdown(data) {
            if (!body) return;
            if (!data) {
                body.innerHTML = '<div style="padding:16px 14px;text-align:center;color:#556677;font-size:12px;">Cargando...</div>';
                return;
            }

            var html = '';
            var items = [];
            var activos = data.activos || {};
            var descartadas = data.descartadas || [];

            function addItem(tipo, text, sub, accion) {
                if (descartadas.indexOf(tipo) !== -1) return;
                var info = NOTIF_MAP[tipo] || { icon: '', label: tipo };
                items.push({ tipo: tipo, icon: info.icon, text: text, sub: sub, accion: accion });
            }

            if (activos.evento_activo && data.evento) {
                addItem('evento_activo', 'Evento activo: ' + data.evento.nombre, 'Estado: ' + data.evento.estado);
            }

            if (data.facturas_pendientes > 0) {
                addItem('facturas_pendientes', data.facturas_pendientes + ' factura(s) offline pendiente(s)', 'Sin agrupar en paquete');
            }

            if (data.facturas_rechazadas > 0) {
                var estaOnline = navigator.onLine;
                addItem('facturas_rechazadas', data.facturas_rechazadas + ' factura(s) rechazada(s) por SIAT',
                    estaOnline ? '<span style="color:#22c55e;">Con conexión — Reenviar todo</span>' : '<span style="color:#ef4444;">Sin conexión</span>',
                    estaOnline ? 'reenviar' : null);
            }

            if (data.en_siat_pendiente > 0) {
                addItem('en_siat_pendiente', data.en_siat_pendiente + ' factura(s) listas para empaquetar', 'Disponibles en siat_facturas');
            }

            if (data.paquetes_pendientes > 0) {
                var subHtml = data.conectado
                    ? '<span style="color:#22c55e;">Con conexión</span>'
                    : '<span style="color:#ef4444;">Sin conexión</span>';
                addItem('paquetes_pendientes', data.paquetes_pendientes + ' paquete(s) listo(s) para enviar', subHtml, data.conectado ? 'enviar' : null);
            }

            if (data.paquetes_error > 0) {
                addItem('paquetes_error', data.paquetes_error + ' paquete(s) con error', 'Reintentables');
            }

            // Si hay facturas pendientes pero NO evento activo y no se auto-creó
            if (data.requiere_evento) {
                var estaOnline = navigator.onLine;
                items.push({
                    tipo: 'sin_evento',
                    icon: '<i class="fas fa-exclamation-triangle" style="color:#f59e0b;font-size:14px;"></i>',
                    text: 'Se requiere registrar Evento Significativo',
                    sub: estaOnline ? '<span style="color:#22c55e;">Con conexión — puede registrar ahora</span>' : '<span style="color:#ef4444;">Sin conexión</span>',
                    accion: estaOnline ? 'registrar-evento' : null
                });
            }

            // Banner de evento auto-creado
            if (data.evento_auto_creado) {
                html += '<div style="padding:8px 14px;background:rgba(34,197,94,0.1);border-bottom:1px solid rgba(34,197,94,0.2);display:flex;align-items:center;gap:8px;">' +
                        '<i class="fas fa-magic" style="color:#22c55e;font-size:13px;"></i>' +
                        '<span style="color:#22c55e;font-size:11px;font-weight:500;">Evento Significativo registrado automáticamente</span>' +
                        '</div>';
            }

            if (items.length === 0) {
                if (data.evento_auto_creado) {
                    html += '<div style="padding:20px 14px;text-align:center;">' +
                            '<div style="font-size:24px;margin-bottom:8px;"><i class="fa-solid fa-circle-check" style="color:#16a34a" aria-hidden="true"></i></div>' +
                            '<p style="color:#22c55e;font-size:13px;font-weight:600;margin:0 0 4px;">Evento registrado</p>' +
                            '<p style="color:#c8d8e8;font-size:11px;margin:0;">Las facturas offline se enviarán automáticamente</p>' +
                            '</div>';
                } else {
                    html += '<div style="padding:20px 14px;text-align:center;">' +
                            '<div style="font-size:24px;margin-bottom:8px;"><i class="fa-solid fa-circle-check" style="color:#16a34a" aria-hidden="true"></i></div>' +
                            '<p style="color:#22c55e;font-size:13px;font-weight:600;margin:0 0 4px;">Todo al día</p>' +
                            '<p style="color:#556677;font-size:11px;margin:0;">No hay facturas pendientes de envío</p>' +
                            '</div>';
                }
            } else {
                items.forEach(function(item) {
                    html += '<div class="notif-item" data-tipo="' + item.tipo + '" style="display:flex;align-items:flex-start;gap:10px;padding:8px 14px;border-bottom:1px solid rgba(255,255,255,0.04);">' +
                            '<div style="flex-shrink:0;margin-top:2px;">' + item.icon + '</div>' +
                            '<div style="flex:1;min-width:0;">' +
                            '<div style="color:#e0e8f0;font-size:12px;font-weight:500;line-height:1.3;">' + item.text + '</div>' +
                            '<div style="color:#556677;font-size:10px;margin-top:2px;">' + item.sub + '</div>' +
                            (item.accion === 'enviar'
                                ? '<button onclick="enviarPaquetesPendientes(this)" style="margin-top:4px;background:#1a7a3f;color:#fff;border:none;padding:4px 10px;border-radius:5px;font-size:10px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"><i class="fas fa-paper-plane"></i> Enviar ahora</button>'
                                : '') +
                             (item.accion === 'registrar-evento'
                                 ? '<button onclick="registrarEventoAuto(this)" style="margin-top:4px;background:#d97706;color:#fff;border:none;padding:4px 10px;border-radius:5px;font-size:10px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"><i class="fas fa-exclamation-triangle"></i> Registrar evento</button>'
                                 : '') +
                             (item.accion === 'reenviar'
                                 ? '<button onclick="reenviarFacturasRechazadas(this)" style="margin-top:4px;background:#d97706;color:#fff;border:none;padding:4px 10px;border-radius:5px;font-size:10px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"><i class="fas fa-paper-plane"></i> Reenviar todo</button>'
                                 : '') +
                            '</div>' +
                            '<button onclick="descartarTipoNotif(\'' + item.tipo + '\', this)" style="flex-shrink:0;background:none;border:none;color:#556677;cursor:pointer;padding:2px;border-radius:4px;font-size:13px;margin-top:2px;transition:color 0.15s,background 0.15s;" onmouseover="this.style.color=\'#22c55e\';this.style.background=\'rgba(34,197,94,0.1)\'" onmouseout="this.style.color=\'#556677\';this.style.background=\'none\'" title="Descartar">' +
                            '<i class="fas fa-check-circle"></i></button>' +
                            '</div>';
                });
            }

            body.innerHTML = html;
        }

        function actualizarNotificaciones() {
            fetch('/api/siat/contingencias/notificaciones', {
                signal: AbortSignal.timeout(8000)
            })
                .then(function(r) { return r.json(); })
                .then(function(d) {
                    if (!d.success) return;
                    var total = d.total || 0;

                    if (total > 0) {
                        badge.style.display = 'inline-block';
                        badge.textContent = total > 99 ? '99+' : total;
                    } else {
                        badge.style.display = 'none';
                    }

                    lastData = d;
                    if (isOpen) renderNotifDropdown(d);

                    // Auto-ciclo completo en primera carga: si hay pendientes, sin evento y con internet.
                    // NUNCA durante el Modo Inspección SIAT: ahí la persona decide en el panel de
                    // Configuraciones qué motivo usar (pasos 3 y 4). Sin este freno, abrir cualquier
                    // pantalla con una factura offline pendiente registraba solo un evento motivo 1 y
                    // mandaba el paquete a SIAT, así que la factura volvía VALIDADA y su QR resolvía
                    // en el portal del SIN antes de que nadie tocara nada. El servidor también lo
                    // bloquea (ContingenciasController::rechazarSiEsAutomaticoEnInspeccion).
                    if (!autoCicloEjecutado && !d.modo_inspeccion && navigator.onLine && d.hay_pendientes && !d.hay_evento_activo) {
                        autoCicloEjecutado = true;
                        if (!autoRegistrando) {
                            autoRegistrando = true;
                            fetch('/api/siat/contingencias/registrar-evento', {
                                method: 'POST',
                                headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json' },
                                body: JSON.stringify({ codigo_motivo: 1 })
                            })
                            .then(function(r) { return r.json(); })
                            .then(function() {
                                fetch('/api/siat/contingencias/procesar-pendientes', {
                                    method: 'POST',
                                    headers: { 'X-Requested-With': 'XMLHttpRequest' }
                                })
                                .then(function(r) { return r.json(); })
                                .then(function() {
                                    autoRegistrando = false;
                                    setTimeout(function() { actualizarNotificaciones(); }, 2000);
                                })
                                .catch(function() { autoRegistrando = false; });
                            })
                            .catch(function() { autoRegistrando = false; });
                        }
                    }
                })
                .catch(function(err) {
                    console.log('[Notificaciones] Error:', err);
                });
        }

        // Descartar notificaciones todas (servidor)
        window.descartarNotificaciones = function() {
            fetch('/api/siat/contingencias/descartar-todas', {
                method: 'POST',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            })
                .then(function(r) { return r.json(); })
                .then(function() {
                    if (badge) badge.style.display = 'none';
                    if (dropdown) dropdown.style.display = 'none';
                    isOpen = false;
                    if (lastData) {
                        lastData.total = 0;
                        lastData.activos = {};
                    }
                    actualizarNotificaciones();
                })
                .catch(function() {
                    // fallback visual
                    if (badge) badge.style.display = 'none';
                    if (dropdown) dropdown.style.display = 'none';
                    isOpen = false;
                });
        };

        // Descartar una notificación individual (servidor)
        window.descartarTipoNotif = function(tipo, btn) {
            fetch('/api/siat/contingencias/descartar-notificacion', {
                method: 'POST',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ tipo: tipo })
            })
                .then(function(r) { return r.json(); })
                .then(function() {
                    var item = btn ? btn.closest('.notif-item') : null;
                    if (item) {
                        item.style.transition = 'opacity 0.25s, transform 0.25s';
                        item.style.opacity = '0';
                        item.style.transform = 'translateX(15px)';
                        setTimeout(function() { actualizarNotificaciones(); }, 250);
                    } else {
                        actualizarNotificaciones();
                    }
                })
                .catch(function(err) {
                    console.log('[Notificaciones] Error al descartar:', err);
                });
        };

        // Registrar Evento Significativo manualmente (código 1: corte de internet)
        window.registrarEventoAuto = function(btn) {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Registrando...';
            }

            fetch('/api/siat/contingencias/registrar-evento', {
                method: 'POST',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ codigo_motivo: 1 })
            })
                .then(function(r) { return r.json(); })
                .then(function(d) {
                    if (d.success) {
                        if (btn) {
                            btn.innerHTML = '<i class="fas fa-check"></i> Registrado';
                            btn.style.background = '#22c55e';
                        }
                        actualizarNotificaciones();
                    } else {
                        if (btn) {
                            btn.innerHTML = '<i class="fas fa-exclamation-circle"></i> ' + (d.error || 'Error');
                            btn.style.background = '#ef4444';
                            btn.style.fontSize = '9px';
                            btn.disabled = false;
                        }
                    }
                })
                .catch(function(err) {
                    if (btn) {
                        btn.innerHTML = '<i class="fas fa-exclamation-circle"></i> Sin conexión';
                        btn.style.background = '#ef4444';
                        btn.style.fontSize = '9px';
                        btn.disabled = false;
                    }
                });
        };

        // Reenviar facturas rechazadas: registra evento + procesa pendientes + envía
        window.reenviarFacturasRechazadas = function(btn) {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...';
            }

            // 1) Registrar Evento Significativo
            fetch('/api/siat/contingencias/registrar-evento', {
                method: 'POST',
                headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigo_motivo: 1 })
            })
            .then(function(r) { return r.json(); })
            .then(function(d) {
                // 2) Generar paquetes y enviar
                return fetch('/api/siat/contingencias/procesar-pendientes', {
                    method: 'POST',
                    headers: { 'X-Requested-With': 'XMLHttpRequest' }
                });
            })
            .then(function(r) { return r.json(); })
            .then(function(d) {
                if (btn) btn.disabled = false;
                if (d.success) {
                    btn.innerHTML = '<i class="fas fa-check"></i> Enviado';
                    btn.style.background = '#22c55e';
                    setTimeout(function() { actualizarNotificaciones(); }, 1000);
                } else {
                    var errMsg = d.error || 'Error';
                    if (d.resultados && d.resultados.length > 0) {
                        var errores = d.resultados.filter(function(r) { return !r.success; }).map(function(r) { return r.error; }).filter(Boolean);
                        if (errores.length > 0) errMsg = errores[0];
                    }
                    btn.innerHTML = '<i class="fas fa-exclamation-circle"></i> ' + errMsg;
                    btn.style.background = '#ef4444';
                    btn.style.fontSize = '9px';
                }
            })
            .catch(function(err) {
                if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-exclamation-circle"></i> Error'; btn.style.background = '#ef4444'; btn.style.fontSize = '9px'; }
            });
        };

        // Enviar todos los paquetes pendientes a SIAT
        window.enviarPaquetesPendientes = function(btn) {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enviando...';
            }

            fetch('/api/siat/contingencias/procesar-pendientes', {
                method: 'POST',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            })
                .then(function(r) { return r.json(); })
                .then(function(d) {
                    if (btn) btn.disabled = false;
                    if (d.success) {
                        btn.innerHTML = '<i class="fas fa-check"></i> Enviado';
                        btn.style.background = '#22c55e';
                        setTimeout(function() { actualizarNotificaciones(); }, 1000);
                    } else {
                        btn.innerHTML = '<i class="fas fa-exclamation-circle"></i> Error';
                        btn.style.background = '#ef4444';
                    }
                })
                .catch(function(err) {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = '<i class="fas fa-exclamation-circle"></i> Error';
                        btn.style.background = '#ef4444';
                    }
                });
        };

        // Primera carga
        actualizarNotificaciones();

        // Polling cada 30 segundos
        setInterval(actualizarNotificaciones, 30000);
    })();

})();

}catch(e){console.error('[chavix-header]',e)}})();
(function(){try{

(function () {
    // Revisa cada 60 s si algo bloquea el envío de paquetes y muestra el número en la llave inglesa.
    var badge = document.getElementById('chavix-sol-badge');
    if (!badge) return;
    function revisar() {
        if (document.hidden) return;
        fetch('/api/siat/contingencias/diagnostico', { headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                if (!d || !d.resumen) return;
                var n = d.resumen.hallazgos;
                badge.textContent = n > 99 ? '99+' : n;
                badge.style.display = n > 0 ? 'block' : 'none';
            })
            .catch(function () {});
    }
    window.chavixActualizarSolucionador = revisar;
    revisar();
    setInterval(revisar, 60000);
})();

}catch(e){console.error('[chavix-header]',e)}})();