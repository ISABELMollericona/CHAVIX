// Exportar cualquier reporte o listado a Excel o a PDF (hoja carta).
// o = { titulo, nombre?, cabeceras, filas, resumen?: {etiqueta: valor}, secciones?: [{ titulo, cabeceras, filas, resumen? }] }
// El PDF usa la vista previa común (chavixVista.lista): botón «PDF» → «Guardar como PDF».
(function () {
    'use strict';

    function texto(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }

    // "Bs. 1.234,50" y "1234.50" van a Excel como número (para poder sumar). Códigos, NIT y teléfonos quedan como texto.
    function numero(v) {
        if (typeof v !== 'string') return v == null ? '' : v;
        var s = v.trim(), conBs = /^-?Bs\.?\s*/i.test(s), n = s.replace(/^(-?)Bs\.?\s*/i, '$1');
        if (/^-?\d{1,3}(\.\d{3})*,\d+$/.test(n)) return Number(n.replace(/\./g, '').replace(',', '.'));
        if (/^-?(0|[1-9]\d{0,8})(\.\d{1,2})?$/.test(n)) return Number(n);
        if (conBs && /^-?\d+(\.\d+)?$/.test(n)) return Number(n);
        return v;
    }

    function partes(o) {
        var lista = [];
        if (o.cabeceras && o.cabeceras.length) lista.push({ titulo: '', cabeceras: o.cabeceras, filas: o.filas || [] });
        return lista.concat(o.secciones || []);
    }
    function hayDatos(o) { return partes(o).some(function (p) { return p.filas && p.filas.length; }); }
    function avisar(m) { alert(m); }
    function hoy() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); }

    function excel(o) {
        var X = window.XLSX;
        if (!X) return avisar('La exportación todavía se está cargando, intente de nuevo.');
        if (!hayDatos(o)) return avisar('No hay datos para exportar.');
        var aoa = [[o.titulo]];
        Object.keys(o.resumen || {}).forEach(function (k) { aoa.push([k, numero(o.resumen[k])]); });
        var anchos = [];
        partes(o).forEach(function (p) {
            aoa.push([]);
            if (p.titulo) aoa.push([p.titulo]);
            var filas = [p.cabeceras].concat((p.filas || []).map(function (f) { return p.cabeceras.map(function (_, i) { return numero(f[i]); }); }));
            filas.forEach(function (f) {
                f.forEach(function (c, i) { anchos[i] = Math.max(anchos[i] || 10, Math.min(texto(c).length + 2, 50)); });
                aoa.push(f);
            });
        });
        var hoja = X.utils.aoa_to_sheet(aoa);
        hoja['!cols'] = anchos.map(function (w) { return { wch: w }; });
        var libro = X.utils.book_new();
        X.utils.book_append_sheet(libro, hoja, (o.titulo || 'Datos').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31));
        var base = (o.nombre || o.titulo || 'reporte').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        X.writeFile(libro, base + '_' + hoy() + '.xlsx');
    }

    function pdf(o) {
        var vista = window.chavixVista;
        if (!vista || !vista.lista) return avisar('La vista previa todavía se está cargando, intente de nuevo.');
        if (!hayDatos(o)) return avisar('No hay datos para exportar.');
        var p = partes(o), primera = p[0];
        var cabeza = function (s) { return { titulo: s.titulo, cabeceras: s.cabeceras, filas: (s.filas || []).map(function (f) { return s.cabeceras.map(function (_, i) { return texto(f[i]); }); }) }; };
        var resto = p.slice(1).map(cabeza), uno = cabeza(primera);
        vista.lista({
            formato: 'letter',
            titulo: primera.titulo && !resto.length ? o.titulo + ' - ' + primera.titulo : o.titulo,
            cabeceras: uno.cabeceras, filas: uno.filas, resumen: o.resumen || {}, secciones: resto,
            tituloTabla: primera.titulo && resto.length ? primera.titulo : ''
        });
    }

    window.chavixExportar = { excel: excel, pdf: pdf };
})();
