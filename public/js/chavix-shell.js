// GENERADO desde menu.blade.php (scripts inline)
(function(){try{

        // ===== SIDEBAR TOGGLE (Desktop) =====
        window.toggleSidebarDesktop = function() {
            var wrapper = document.getElementById('sidebarWrapper');
            var isCollapsed = wrapper.classList.toggle('collapsed');
            localStorage.setItem('sidebar-collapsed', isCollapsed ? '1' : '0');
        }

        // ===== SIDEBAR TOGGLE (Mobile) =====
        window.openMobileSidebar = function() {
            var wrapper = document.getElementById('sidebarWrapper');
            var overlay = document.getElementById('sidebarOverlay');
            wrapper.classList.add('mobile-open');
            overlay.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
        window.closeMobileSidebar = function() {
            var wrapper = document.getElementById('sidebarWrapper');
            var overlay = document.getElementById('sidebarOverlay');
            wrapper.classList.remove('mobile-open');
            overlay.classList.remove('active');
            document.body.style.overflow = '';
        }

        // ===== RESTAURAR ESTADO DEL SIDEBAR =====
        document.addEventListener('DOMContentLoaded', function() {
            var wrapper = document.getElementById('sidebarWrapper');
            if (window.innerWidth > 1023) {
                if (localStorage.getItem('sidebar-collapsed') === '1') {
                    wrapper.classList.add('collapsed');
                }
            }

            
        });

        // ===== DROPDOWN DEL SIDEBAR =====
        window.toggleDropdown = function(elem) {
            var parent = elem.closest('.sidebar-dropdown');
            parent.classList.toggle('open');
            document.querySelectorAll('.sidebar-dropdown').forEach(function(drop) {
                if (drop !== parent) drop.classList.remove('open');
            });
        }

        // ===== CERRAR SIDEBAR AL HACER CLICK EN ENLACE (mobile) =====
        document.addEventListener('click', function(e) {
            if (window.innerWidth <= 1023 && e.target.closest('.sidebar-sub-item')) {
                closeMobileSidebar();
            }
        });

        // ===== CERRAR SIDEBAR CON OVERLAY O ESCAPE (< 1024px) =====
        document.addEventListener('click', function(e) {
            if (window.innerWidth < 1024 && e.target.id === 'sidebarOverlay') {
                closeMobileSidebar();
            }
        });
        document.addEventListener('keydown', function(e) {
            if (window.innerWidth < 1024 && e.key === 'Escape' && document.querySelector('#sidebarWrapper.mobile-open')) {
                closeMobileSidebar();
            }
        });

        // ===== HANDLE RESIZE =====
        window.addEventListener('resize', function() {
            if (window.innerWidth > 1023) {
                closeMobileSidebar();
            }
        });

        // ===== SISTEMA DE TEMAS =====
        window.applyTheme = function(themeName) {
            if (!themeName || themeName === 'default') {
                document.documentElement.removeAttribute('data-theme');
                localStorage.removeItem('CHAVIX-theme');
            } else {
                document.documentElement.setAttribute('data-theme', themeName);
                localStorage.setItem('CHAVIX-theme', themeName);
            }
            // Disparar evento para que otras vistas puedan reaccionar
            window.dispatchEvent(new CustomEvent('themeChanged', { detail: themeName || 'default' }));
        }
        window.getCurrentTheme = function() {
            return localStorage.getItem('CHAVIX-theme') || 'default';
        }

        // ===== SISTEMA DE TAMAÑO DE FUENTE =====
        window.applyFontSize = function(size) {
            if (!size || size === 'normal') {
                document.documentElement.removeAttribute('data-font-size');
                localStorage.removeItem('CHAVIX-font-size');
            } else {
                document.documentElement.setAttribute('data-font-size', size);
                localStorage.setItem('CHAVIX-font-size', size);
            }
            window.dispatchEvent(new CustomEvent('fontSizeChanged', { detail: size || 'normal' }));
        }
        window.getCurrentFontSize = function() {
            return localStorage.getItem('CHAVIX-font-size') || 'normal';
        }
    
}catch(e){console.error('[chavix-shell]',e)}})();
(function(){try{

        // Interceptar fetch para endpoints de 'es' en modo single-branch: devolver lista vacía.
        (function(){
            try {
                const _fetch = window.fetch.bind(window);
                window.fetch = function(resource, init){
                    try {
                        const url = (typeof resource === 'string') ? resource : (resource && resource.url) ? resource.url : '';
                        if (/\/es(\/|$)/.test(url)) {
                            return Promise.resolve(new Response(JSON.stringify([]), {status:200, headers: {'Content-Type':'application/json'}}));
                        }
                    } catch(e) { /* ignore */ }
                    return _fetch(resource, init);
                };
            } catch(e) { console.warn('No se pudo interceptar fetch para es.', e); }
        })();
    
}catch(e){console.error('[chavix-shell]',e)}})();
(function(){try{

    /**
     * Exporta datos a un archivo .xlsx real (no CSV).
     * @param {string[][]} filas  - Array de arrays: primera fila = cabecera, resto = datos
     * @param {string}     nombre - Nombre del archivo sin extensión
     * @param {string}     hoja   - Nombre de la hoja (opcional)
     */
    function exportarXLSX(filas, nombre, hoja) {
        hoja = hoja || 'Datos';
        var wb = XLSX.utils.book_new();
        var ws = XLSX.utils.aoa_to_sheet(filas);
        // Ancho automático de columnas
        var maxCols = filas[0] ? filas[0].length : 0;
        var colWidths = [];
        for (var c = 0; c < maxCols; c++) {
            var maxLen = 10;
            filas.forEach(function(row) {
                var cell = row[c] != null ? String(row[c]) : '';
                if (cell.length > maxLen) maxLen = cell.length;
            });
            colWidths.push({ wch: Math.min(maxLen + 2, 50) });
        }
        ws['!cols'] = colWidths;
        XLSX.utils.book_append_sheet(wb, ws, hoja);
        XLSX.writeFile(wb, nombre + '.xlsx');
    }
    
}catch(e){console.error('[chavix-shell]',e)}})();
(function(){try{

        // Convierte el valor a Date en hora local (Bolivia): "YYYY-MM-DD" es un día sin hora (no se desplaza);
        // una marca de tiempo sin zona se interpreta como UTC.
        const _aFechaBo = function(f) {
            if (f instanceof Date) return f;
            const s = String(f).trim();
            let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
            m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(:\d{2}(\.\d+)?)?)$/);
            if (m) return new Date(m[1] + 'T' + m[2] + 'Z');
            return new Date(s);
        };
        /**
         * Formatea una fecha ISO o timestamp al formato dd/mm/yyyy (Bolivia)
         * @param {string|Date} fecha - Fecha ISO (YYYY-MM-DD) o Date object
         * @returns {string} Fecha formateada (DD/MM/YYYY)
         */
        window.formatearFechaBolivia = function(fecha) {
            if (!fecha) return '';
            try {
                const date = _aFechaBo(fecha);
                if (isNaN(date.getTime())) return fecha; // Si no es válida, retorna el valor original
                
                const day = String(date.getDate()).padStart(2, '0');
                const month = String(date.getMonth() + 1).padStart(2, '0');
                const year = date.getFullYear();
                
                return `${day}/${month}/${year}`;
            } catch (e) {
                console.warn('Error formateando fecha:', fecha, e);
                return fecha;
            }
        };

        /**
         * Formatea una fecha ISO o timestamp al formato dd/mm/yyyy hh:mm:ss (Bolivia)
         * @param {string|Date} fecha - Fecha ISO o Date object
         * @returns {string} Fecha y hora formateadas
         */
        window.formatearFechaHoraBolivia = function(fecha) {
            if (!fecha) return '';
            try {
                const date = _aFechaBo(fecha);
                if (isNaN(date.getTime())) return fecha;
                
                const day = String(date.getDate()).padStart(2, '0');
                const month = String(date.getMonth() + 1).padStart(2, '0');
                const year = date.getFullYear();
                const hours = String(date.getHours()).padStart(2, '0');
                const minutes = String(date.getMinutes()).padStart(2, '0');
                const seconds = String(date.getSeconds()).padStart(2, '0');
                
                return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
            } catch (e) {
                console.warn('Error formateando fecha/hora:', fecha, e);
                return fecha;
            }
        };
    
}catch(e){console.error('[chavix-shell]',e)}})();
(function(){try{

    (function(){
        const container = document.getElementById('CHAVIX-toast-container');
        const icons = {
            success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12l2.5 2.5L16 9"/></svg>',
            error:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
            warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
            info:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
        };
        const titles = { success:'Éxito', error:'Error', warning:'Aviso', info:'Información' };

        function showToast(msg, type, duration) {
            type = type || 'info';
            duration = duration || 4000;
            // Detectar tipo automáticamente por palabras clave
            if (type === 'auto') {
                const lower = (msg||'').toLowerCase();
                if (/error|falló|fallo|no se pudo|no encontr|conexión|insuficiente/.test(lower)) type = 'error';
                else if (/guardad|registrad|correcta|exitosa|éxito|cerrada|abierta|confirmad|aprobad/.test(lower)) type = 'success';
                else if (/desarrollo|próximamente|obligatori|seleccion|agrega|cargue|ingres/.test(lower)) type = 'warning';
                else type = 'info';
            }

            const toast = document.createElement('div');
            toast.className = 'CHAVIX-toast toast-' + type;
            toast.style.setProperty('--toast-dur', duration + 'ms');
            toast.innerHTML = `
                <div class="CHAVIX-toast-icon">${icons[type]}</div>
                <div class="CHAVIX-toast-body">
                    <div class="CHAVIX-toast-title">${titles[type]}</div>
                    <div class="CHAVIX-toast-msg">${msg}</div>
                </div>
                <button class="CHAVIX-toast-close" aria-label="Cerrar" onclick="this.parentElement.classList.add('toast-out');setTimeout(()=>this.parentElement.remove(),300)"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
                <div class="CHAVIX-toast-progress"></div>
            `;
            container.appendChild(toast);

            // Limitar a 5 toasts visibles
            while (container.children.length > 5) container.removeChild(container.firstChild);

            // Auto-remover
            setTimeout(() => {
                if (toast.parentElement) {
                    toast.classList.add('toast-out');
                    setTimeout(() => toast.remove(), 300);
                }
            }, duration);
        }

        // ══ Sobrescribir alert() nativo ══
        window._originalAlert = window.alert;
        window.alert = function(msg) {
            if (typeof msg === 'string') msg = msg.replace(/\n/g, '<br>');
            showToast(msg, 'auto');
        };

        // ══ API global para uso directo ══
        window.CHAVIXToast = showToast;
        // Atajos: CHAVIXToast.success('msg'), etc.
        window.CHAVIXToast.success = function(m, d) { showToast(m, 'success', d); };
        window.CHAVIXToast.error   = function(m, d) { showToast(m, 'error', d); };
        window.CHAVIXToast.warning = function(m, d) { showToast(m, 'warning', d); };
        window.CHAVIXToast.info    = function(m, d) { showToast(m, 'info', d); };
    })();

    // ══ Sobrescribir confirm() con modal elegante ══
    (function(){
        const overlay = document.createElement('div');
        overlay.id = 'CHAVIX-confirm-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:999999;display:none;align-items:center;justify-content:center;backdrop-filter:blur(3px)';
        overlay.innerHTML = `
            <div style="background:#fff;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);padding:28px 24px 20px;max-width:380px;width:90%;text-align:center;animation:modalIn .3s cubic-bezier(.16,1,.3,1)">
                <div style="width:48px;height:48px;border-radius:50%;background:rgba(245,158,11,.1);display:flex;align-items:center;justify-content:center;margin:0 auto 14px">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                </div>
                <div id="CHAVIX-confirm-msg" style="font-size:14px;color:#1e293b;line-height:1.5;margin-bottom:20px;font-family:Inter,system-ui,sans-serif"></div>
                <div style="display:flex;gap:10px;justify-content:center">
                    <button id="CHAVIX-confirm-no" style="flex:1;padding:10px 16px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#475569;font-size:13px;font-weight:600;cursor:pointer;font-family:Inter,system-ui,sans-serif;transition:all .15s">Cancelar</button>
                    <button id="CHAVIX-confirm-yes" style="flex:1;padding:10px 16px;border-radius:8px;border:none;background:linear-gradient(135deg,#0d6e8a,#06b6d4);color:#fff;font-size:13px;font-weight:600;cursor:pointer;font-family:Inter,system-ui,sans-serif;transition:all .15s;box-shadow:0 2px 8px rgba(6,182,212,.3)">Confirmar</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);

        const btnYes = document.getElementById('CHAVIX-confirm-yes');
        const btnNo = document.getElementById('CHAVIX-confirm-no');
        const msgEl = document.getElementById('CHAVIX-confirm-msg');
        let resolver = null;

        btnYes.addEventListener('click', () => { overlay.style.display='none'; if(resolver) resolver(true); });
        btnNo.addEventListener('click', () => { overlay.style.display='none'; if(resolver) resolver(false); });
        overlay.addEventListener('click', (e) => { if(e.target===overlay){ overlay.style.display='none'; if(resolver) resolver(false); } });

        window.CHAVIXConfirm = function(msg) {
            return new Promise(resolve => {
                resolver = resolve;
                msgEl.innerHTML = (typeof msg === 'string') ? msg.replace(/\n/g, '<br>') : msg;
                overlay.style.display = 'flex';
            });
        };

        // Sobrescribir confirm() nativo — retorna Promise (necesita await)
        window.confirm = function(msg) {
            return window.CHAVIXConfirm(msg);
        };
    })();
    
}catch(e){console.error('[chavix-shell]',e)}})();
(function(){try{

    // Badge verde discreto "Borrador guardado" (esquina inferior derecha)
    function _autoSaveBadge() {
        let b = document.getElementById('_asBadge');
        if (!b) {
            b = document.createElement('div');
            b.id = '_asBadge';
            b.style.cssText = 'position:fixed;bottom:16px;right:16px;background:#1a7a3f;color:#fff;padding:5px 14px;border-radius:20px;font-size:0.78rem;font-weight:600;z-index:9900;opacity:0;transition:opacity 0.3s;pointer-events:none;';
            b.textContent = 'Borrador guardado';
            document.body.appendChild(b);
        }
        b.style.opacity = '1';
        clearTimeout(b._t);
        b._t = setTimeout(() => { b.style.opacity = '0'; }, 1800);
    }

    // Banner azul "Borrador restaurado" con botón Descartar
    function _autoSaveBanner(storageKey) {
        if (document.getElementById('_asBanner')) return;
        const banner = document.createElement('div');
        banner.id = '_asBanner';
        banner.style.cssText = 'position:fixed;top:58px;left:50%;transform:translateX(-50%);background:#1a5fa8;color:#fff;padding:9px 18px;border-radius:8px;font-size:0.87rem;font-weight:600;z-index:9901;box-shadow:0 4px 14px rgba(0,0,0,0.22);display:flex;align-items:center;gap:10px;';
        banner.innerHTML = '<span>&#128196; Tienes un borrador sin guardar de la sesión anterior</span>'
            + '<button onclick="if(\'' + storageKey + '\')localStorage.removeItem(\'' + storageKey + '\');this.closest(\'#_asBanner\').remove();" '
            + 'style="background:rgba(255,255,255,0.22);border:none;color:#fff;padding:3px 10px;border-radius:4px;cursor:pointer;font-size:0.82rem;">Descartar</button>';
        document.body.appendChild(banner);
        setTimeout(() => { if (banner.parentElement) banner.remove(); }, 10000);
    }
    
}catch(e){console.error('[chavix-shell]',e)}})();