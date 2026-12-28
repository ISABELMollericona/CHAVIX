/* ============================================
   CHAVIX – jspreadsheet Helper Global
   ============================================ */

window.CHAVIXTable = (function () {
    'use strict';

    var RESIZE_API = '/api/column-resize/';
    var _tableInstances = {}; // Guardar instancias para acceso por key
    var _allTableEls = [];    // Contenedores de todas las tablas creadas (para reajuste móvil)
    var _reflowing = false;   // true mientras el reajuste móvil aplica setWidth (no persistir)

    function getCsrf() {
        var m = document.querySelector('meta[name="csrf-token"]');
        return m ? m.getAttribute('content') : '';
    }

    /* ── Persistencia resize ─────────────────────────────────────────────── */

    function loadSaved(key) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return {};
            var arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return {};
            var map = {};
            arr.forEach(function(item) { if (item && item.k) map[item.k] = item.w; });
            return map;
        } catch(e) { return {}; }
    }

    function persistSaved(key, map) {
        var payload = Object.keys(map).map(function(k) { return { k: k, w: map[k] }; });
        // 1) localStorage — inmediato
        try { localStorage.setItem(key, JSON.stringify(payload)); } catch(e) {}
        // 2) SQLite — async
        fetch(RESIZE_API + encodeURIComponent(key), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-TOKEN': getCsrf() },
            credentials: 'same-origin',
            body: JSON.stringify({ columnas: payload })
        }).catch(function() {});
    }

    function syncApiToLocalStorage(key) {
        fetch(RESIZE_API + encodeURIComponent(key), {
            method: 'GET',
            headers: { 'Accept': 'application/json', 'X-CSRF-TOKEN': getCsrf() },
            credentials: 'same-origin'
        })
        .then(function(r) { return r.json(); })
        .then(function(json) {
            if (!json.ok || !Array.isArray(json.data) || !json.data.length) return;
            try { localStorage.setItem(key, JSON.stringify(json.data)); } catch(e) {}
        })
        .catch(function() {});
    }

    /* ── create ──────────────────────────────────────────────────────────── */

    function create(container, opts) {
        var el = (typeof container === 'string')
            ? document.querySelector(container)
            : container;

        if (!el) { console.error('[CHAVIXTable] Contenedor no encontrado:', container); return null; }

        el.innerHTML = '';

        var columns = (opts.columns || []).map(function(col) { return Object.assign({}, col); });

        var key = opts.persistColumnWidthsKey || null;

        /* ── Restore síncrono desde localStorage ── */
        if (key) {
            var saved = loadSaved(key);
            columns.forEach(function(col, idx) {
                if (col.hidden) return;
                var k = col.title || ('col_' + idx);
                if (saved[k] > 0) {
                    col.width = saved[k];
                }
            });
        }

        /* ── Móvil/tablet (<1024): ancho mínimo legible; la tabla hace scroll horizontal ── */
        if (window.innerWidth < 1024) {
            columns.forEach(function(col) {
                if (col.hidden) return;
                if (!(col.width > 0) || col.width < 90) col.width = 90;
            });
        }

        /* ── Altura contenedor ── */
        var containerHeight = '400px';
        if (el.parentElement) {
            var ph = el.parentElement.offsetHeight || el.parentElement.clientHeight;
            if (ph > 0) containerHeight = (ph - 2) + 'px';
        }

        /* ── Config jspreadsheet ── */
        var config = {
            data: (opts.data && opts.data.length) ? opts.data : [[]],
            columns: columns,
            defaultColWidth: 120,
            tableOverflow: true,
            tableWidth: '100%',
            tableHeight: opts.tableHeight || containerHeight,
            rowResize: false,
            columnDrag: false,
            columnResize: (opts.columnResize !== false),
            allowInsertRow: false,
            allowDeleteRow: false,
            allowInsertColumn: false,
            allowDeleteColumn: false,
            allowRenameColumn: false,
            contextMenu: false,
            columnSorting: true,
            parseFormulas: (opts.parseFormulas !== false), // false: un texto que empieza con "=" se muestra tal cual
            editable: (opts.editable === true),
            search: false, /* el buscador de la librería no se usa: cada pantalla pone el suyo */
            pagination: opts.pagination ? (opts.pageSize || 20) : false,
            text: {
                noRecordsFound: opts.emptyText || 'SIN DATOS',
                search: 'BUSCAR...',
                showingPage: 'Página {0} de {1}',
                show: 'Mostrar',
                entries: 'registros'
            }
        };

        /* ── Callbacks ── */
        if (opts.onSelection)    config.onselection    = opts.onSelection;
        if (opts.onChange)       config.onchange       = opts.onChange;
        if (opts.onAfterChanges) config.onafterchanges = opts.onAfterChanges;
        if (opts.onDblClick)     config.ondblclick     = opts.onDblClick;
        if (opts.updateTable)    config.updateTable    = opts.updateTable;

        /* ── onresizecolumn ─────────────────────────────────────────────────
           MEJORADO: Maneja correctamente índices visuales vs reales
           jspreadsheet v4 llama: onresizecolumn(el, colIdx, width)
             colIdx = índice visual (entre columnas VISIBLES)
             width  = nuevo ancho en px (número)
           
           PROBLEMA: Cuando hay columnas ocultas, el mapeo se pierde
           SOLUCIÓN: Usar titles de columnas en lugar de índices
           ----------------------------------------------------------------- */
        var externalResize = opts.onResizeColumn || null;

        config.onresizecolumn = function(jspEl, colIdx, width) {
            if (_reflowing) return; // reajuste automático móvil: no es un resize del usuario
            // 1) Callback externo (ventas_facturacion usa esto)
            if (typeof externalResize === 'function') {
                try { externalResize.call(this, jspEl, colIdx, width); } catch(e) {}
            }

            // 2) Persistencia por key
            if (!key) return;
            
            try {
                var px = parseInt(width) || 0;
                if (px <= 0) return;

                // colIdx = data-x del th que jspreadsheet resizeó.
                // Leer el título directamente del th[data-x=colIdx] en el DOM:
                // así el mapeo es correcto sin importar si jspreadsheet incluye
                // o no columnas hidden al asignar data-x.
                var thead = jspEl.querySelector('thead');
                if (!thead) return;

                var colTitle = null;
                var cells = thead.querySelectorAll('th[data-x="' + colIdx + '"], td[data-x="' + colIdx + '"]');
                if (cells.length > 0) {
                    colTitle = cells[0].textContent.trim() || null;
                }

                if (!colTitle) return;

                var map = loadSaved(key);
                map[colTitle] = px;
                persistSaved(key, map);
                console.log('[CHAVIXTable] ✓ Resize guardado: ' + colTitle + ' (data-x:' + colIdx + ') → ' + px + 'px');
            } catch(e) {
                console.error('[CHAVIXTable] Error en onresizecolumn:', e);
            }
        };

        /* ── Crear tabla ── */
        var instance = jspreadsheet(el, config);

        /* ── Ocultar columna de índice ── */
        if (instance && typeof instance.hideIndex === 'function') {
            instance.hideIndex();
        }

        el._jspreadsheet = instance;
        if (_allTableEls.indexOf(el) === -1) _allTableEls.push(el);

        // Guardar instancia para acceso futuro
        if (key) {
            _tableInstances[key] = { el: el, instance: instance, columns: columns };
        }

        /* ── Sync API→localStorage en background (para dispositivos nuevos) ── */
        if (key) {
            syncApiToLocalStorage(key);
        }

        /* ── Columnas sin título (acciones): jspreadsheet pone una letra (G, J…); se deja vacío ── */
        try {
            columns.forEach(function(col, idx) {
                if (col.hidden || (col.title !== undefined && col.title !== '' && col.title !== null)) return;
                var th = el.querySelector('thead td[data-x="' + idx + '"]');
                if (th) th.textContent = '';
            });
        } catch (e) { /* no bloquea la tabla */ }

        /* ── Altura contenedor post-render ── */
        setTimeout(function() {
            if (el.parentElement) {
                var cs = window.getComputedStyle(el.parentElement);
                if (cs.height && cs.height !== 'auto') {
                    el.style.height = cs.height;
                    el.style.overflowY = 'hidden';
                }
            }
        }, 50);

        return instance;
    }

    /* ── destroy ─────────────────────────────────────────────────────────── */

    function destroy(container) {
        var el = (typeof container === 'string')
            ? document.querySelector(container)
            : container;
        if (el && el._jspreadsheet && el._jspreadsheet.destroy) {
            el._jspreadsheet.destroy();
        }
        if (el) el.innerHTML = '';
    }

    /* ── calculateResponsiveWidths ───────────────────────────────────────── */

    function calculateResponsiveWidths(container, columns) {
        var el = (typeof container === 'string')
            ? document.querySelector(container)
            : container;
        if (!el) return columns;

        var containerWidth = el.offsetWidth;
        if (containerWidth <= 0) return columns;

        var total = 0;
        columns.forEach(function(col) { 
            if (!col.hidden) {
                total += (col.width || 120);
            }
        });
        if (containerWidth >= total) return columns;
        // Móvil/tablet: no comprimir; el contenedor hace scroll horizontal
        if (window.innerWidth < 1024) return columns;

        var scale = containerWidth / total;
        return columns.map(function(col) {
            var c = Object.assign({}, col);
            if (!col.hidden) {
                c.width = Math.max(40, Math.floor((col.width || 120) * scale));
            }
            return c;
        });
    }

    /* ── resizeColumns (no-op, mantenido por compatibilidad) ─────────────── */

    function resizeColumns() {}

    /* ── toggleColumnVisibility: Mostrar/ocultar columna y revalidar resize ── */
    function toggleColumnVisibility(key, columnTitle, visible) {
        if (!_tableInstances[key]) {
            console.warn('[CHAVIXTable] No se encontró instancia para key:', key);
            return;
        }

        var tableData = _tableInstances[key];
        var el = tableData.el;
        var columns = tableData.columns;

        // Actualizar estado hidden de la columna
        columns.forEach(function(col) {
            if (col.title === columnTitle) {
                col.hidden = !visible;
            }
        });

        // Recargar tabla con nuevas columnas
        if (tableData.instance && tableData.instance.data) {
            var currentData = tableData.instance.data;
            destroy(el);
            create(el, {
                columns: columns,
                data: currentData,
                columnResize: true,
                persistColumnWidthsKey: key,
                onResizeColumn: null // Ya se maneja internamente
            });
        }
    }

    /* ── Reajuste móvil/tablet al girar o redimensionar (solo <1024) ──────── */

    function reflowMobileTables() {
        if (window.innerWidth >= 1024) return; // escritorio: no tocar nada
        _allTableEls = _allTableEls.filter(function(el) { return el && el.isConnected; });
        _allTableEls.forEach(function(el) {
            var inst = el._jspreadsheet;
            if (!inst || typeof inst.setWidth !== 'function' || !inst.options || !inst.options.columns) return;
            // Celda en edición: no tocar
            if (inst.edition) return;
            var ae = document.activeElement;
            if (ae && el.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
            _reflowing = true;
            try {
                inst.options.columns.forEach(function(col, i) {
                    if (!col || col.hidden || col.type === 'hidden') return;
                    var w = parseInt(col.width) || 0;
                    if (w < 90) inst.setWidth(i, 90);
                });
            } catch (e) {
                console.error('[CHAVIXTable] Error reajustando columnas:', e);
            } finally {
                _reflowing = false;
            }
        });
    }

    if (!window.__chavixTableReflowBound) {
        window.__chavixTableReflowBound = true;
        var _reflowTimer = null;
        var onViewportChange = function() {
            clearTimeout(_reflowTimer);
            _reflowTimer = setTimeout(reflowMobileTables, 200);
        };
        window.addEventListener('resize', onViewportChange);
        window.addEventListener('orientationchange', onViewportChange);
    }

    return { 
        create: create, 
        destroy: destroy, 
        calculateResponsiveWidths: calculateResponsiveWidths, 
        resizeColumns: resizeColumns,
        toggleColumnVisibility: toggleColumnVisibility
    };

})();
