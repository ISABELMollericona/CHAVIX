// GENERADO desde layout/aside.blade.php
(function(){try{

document.addEventListener('DOMContentLoaded', function() {
    // Seleccionar todos los links de navegación del sidebar (items principales y subitems)
    const navLinks = document.querySelectorAll('.sidebar-nav-item[href], .sidebar-sub-item[href]');
    
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            // Agregar timestamp a la URL para forzar "nueva" navegación/reload
            const url = new URL(this.href, window.location.origin);
            url.searchParams.set('_refresh', Date.now());
            window.location.href = url.toString();
        });
    });
    
    // También para los links del sidebar-brand (logo)
    const brandLink = document.querySelector('.sidebar-brand-link');
    if (brandLink) {
        brandLink.addEventListener('click', function(e) {
            const url = new URL(this.href, window.location.origin);
            url.searchParams.set('_refresh', Date.now());
            window.location.href = url.toString();
        });
    }
});

}catch(e){console.error('[chavix-aside]',e)}})();
(function(){try{

    // Variables globales para rastrear estado
    var sidebarInitialized = false;
    var clickEventListenerAdded = false;

    // Inicializar todas las funciones del sidebar
    function initSidebar() {
        // Remover listeners previos si existen
        if (clickEventListenerAdded) {
            // Los event listeners en document no se pueden remover fácilmente sin referencia
            // Así que agregamos un flag para evitar duplicados
        }

        // 1. Delegación de eventos para clicks en sidebar
        if (!clickEventListenerAdded) {
            document.addEventListener('click', handleSidebarClick, true);
            clickEventListenerAdded = true;
        }

        // 2. Collapse del sidebar
        setupCollapseButton();

        // 3. Observar cambios en el wrapper
        setupWrapperObserver();

        // 4. Actualizar estado activo
        updateActiveState();

        sidebarInitialized = true;
    }

    // Manejador centralizado de clicks
    function handleSidebarClick(e) {
        // Si clickeo en un elemento dentro de .sidebar-nav
        var nav = e.target.closest('.sidebar-nav');
        if (!nav) return;

        // Caso 1: Es un link (a)
        var link = e.target.closest('a.sidebar-nav-item, a.sidebar-sub-item');
        if (link) {
            // Dejar que navegue naturalmente
            return;
        }

        // Caso 2: Es un botón dropdown (div con role="button")
        var dropdownButton = e.target.closest('[role="button"].sidebar-nav-item');
        if (dropdownButton) {
            e.preventDefault();
            e.stopPropagation();
            var dropdown = dropdownButton.closest('.sidebar-dropdown');
            if (dropdown) {
                dropdown.classList.toggle('open');
            }
            return false;
        }
    }

    // Configurar botón de collapse
    function setupCollapseButton() {
        var collapseBtn = document.querySelector('.sidebar-collapse-btn');
        if (collapseBtn) {
            collapseBtn.onclick = function(e) {
                e.preventDefault();
                toggleSidebarDesktop();
            };
        }
    }

    // Observador del wrapper
    function setupWrapperObserver() {
        var wrapper = document.getElementById('sidebarWrapper');
        var icon = document.getElementById('collapseIcon');
        var logo = document.getElementById('sidebarLogo');
        
        if (wrapper && icon) {
            var observer = new MutationObserver(function() {
                updateSidebarUI();
            });
            observer.observe(wrapper, { attributes: true, attributeFilter: ['class'] });
            // Estado inicial
            updateSidebarUI();
        }
    }

    // Actualizar UI del sidebar
    function updateSidebarUI() {
        var wrapper = document.getElementById('sidebarWrapper');
        var icon = document.getElementById('collapseIcon');
        var logo = document.getElementById('sidebarLogo');

        if (wrapper && icon && logo) {
            if (wrapper.classList.contains('collapsed')) {
                icon.className = 'fas fa-angles-right';
                logo.src = "{{ asset('images/JOURNAL1_1.png') }}";
            } else {
                icon.className = 'fas fa-angles-left';
                logo.src = "{{ asset('images/JOURNAL.png') }}";
            }
        }
    }

    // Actualizar estado activo basado en la ruta
    function updateActiveState() {
        // Limpiar activos previos
        document.querySelectorAll('.sidebar-nav-item.active, .sidebar-sub-item.active').forEach(function(item) {
            item.classList.remove('active');
        });
        document.querySelectorAll('.sidebar-dropdown.open').forEach(function(item) {
            item.classList.remove('open');
        });

        // Obtener ruta actual
        var current = window.location.pathname;
        
        // Marcar link activo
        document.querySelectorAll('a.sidebar-nav-item, a.sidebar-sub-item').forEach(function(link) {
            var href = link.getAttribute('href');
            if (href === current || window.location.href.includes(href)) {
                link.classList.add('active');
                // Abrir dropdown si está dentro de uno
                var dropdown = link.closest('.sidebar-dropdown');
                if (dropdown) {
                    dropdown.classList.add('open');
                }
            }
        });
    }

    // Toggle sidebar desktop
    function toggleSidebarDesktop() {
        var wrapper = document.getElementById('sidebarWrapper');
        if (wrapper) {
            wrapper.classList.toggle('collapsed');
        }
    }

    // Inicializar cuando el DOM esté listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSidebar);
    } else {
        initSidebar();
    }

    // Observador para cambios dinámicos (Electron)
    var bodyObserver = new MutationObserver(function(mutations) {
        // Si el sidebar cambió, reinicializar estado activo
        var sidebarChanged = mutations.some(function(m) {
            return m.target.classList && (m.target.classList.contains('sidebar-nav') || m.target.classList.contains('CHAVIX-sidebar'));
        });
        
        if (sidebarChanged) {
            updateActiveState();
        }
    });

    // Esperar a que el sidebar exista antes de observar
    setTimeout(function() {
        var sidebar = document.querySelector('.CHAVIX-sidebar');
        if (sidebar) {
            bodyObserver.observe(document.body, { childList: true, subtree: true });
        }
    }, 500);

    // Re-inicializar estado activo cada vez que carga una página en Electron
    window.addEventListener('popstate', updateActiveState);
    window.addEventListener('hashchange', updateActiveState);

}catch(e){console.error('[chavix-aside]',e)}})();
(function(){try{

(function() {
    var REFRESH_INTERVAL = 5 * 60 * 1000; // 5 minutos
    var timer = null;

    function estadoClase(item) {
        if (!item || !item.vigente) return 'expirado';
        if (item.alerta) return 'alerta';
        return 'vigente';
    }

    function renderPanel(data) {
        var body = document.getElementById('siatPanelBody');
        var footer = document.getElementById('siatPanelFooter');
        if (!body) return;

        if (!data || !data.success) {
            body.innerHTML = '<div class="siat-panel-loading" style="color:#ef4444;opacity:1"><i class="fas fa-exclamation-triangle"></i> Sin datos SIAT</div>';
            return;
        }

        var html = '';

        // ── CUIS ──
        html += '<div class="siat-item">';
        html += '<div class="siat-item-label">';
        if (data.cuis) {
            var cc = estadoClase(data.cuis);
            html += '<span class="siat-dot ' + cc + '"></span>';
        }
        html += 'CUIS</div>';

        if (data.cuis) {
            var cc = estadoClase(data.cuis);
            html += '<div class="siat-item-code" title="' + (data.cuis.codigo || '') + '">' + (data.cuis.codigo || '-') + '</div>';
            var fechaLabel = 'Vence: ' + data.cuis.fecha_vigencia;
            if (!data.cuis.vigente) {
                fechaLabel = 'Expirado: ' + data.cuis.fecha_vigencia;
            } else if (data.cuis.alerta) {
                fechaLabel = 'Vence en ' + data.cuis.dias_restantes + ' día(s): ' + data.cuis.fecha_vigencia;
            } else {
                fechaLabel = 'Vence: ' + data.cuis.fecha_vigencia + ' (' + data.cuis.dias_restantes + 'd)';
            }
            html += '<div class="siat-item-date ' + cc + '">' + fechaLabel + '</div>';
        } else {
            html += '<div class="siat-item-unavailable">No disponible</div>';
        }
        html += '</div>';

        html += '<hr class="siat-divider">';

        // ── CUFD ──
        html += '<div class="siat-item">';
        html += '<div class="siat-item-label">';
        if (data.cufd) {
            var dc = estadoClase(data.cufd);
            html += '<span class="siat-dot ' + dc + '"></span>';
        }
        html += 'CUFD</div>';

        if (data.cufd) {
            var dc = estadoClase(data.cufd);
            html += '<div class="siat-item-code" title="' + (data.cufd.codigo || '') + '">' + (data.cufd.codigo || '-') + '</div>';
            var cufdLabel = '';
            if (!data.cufd.vigente) {
                cufdLabel = 'Expirado: ' + data.cufd.fecha_vigencia;
            } else if (data.cufd.alerta) {
                cufdLabel = 'Vence en ' + data.cufd.horas_restantes + 'h ' + (data.cufd.minutos_restantes % 60) + 'min';
            } else {
                cufdLabel = 'Vence: ' + data.cufd.fecha_vigencia;
            }
            html += '<div class="siat-item-date ' + dc + '">' + cufdLabel + '</div>';
        } else {
            html += '<div class="siat-item-unavailable">No disponible</div>';
        }
        html += '</div>';

        body.innerHTML = html;
        if (footer) footer.textContent = 'Act. ' + (data.timestamp || '');
    }

    function loadPanelData(showSpinner) {
        var btn = document.getElementById('siatPanelRefresh');
        if (showSpinner && btn) btn.classList.add('spinning');

        fetch('/api/siat/panel', { headers: { 'X-Requested-With': 'XMLHttpRequest' } })
            .then(function(r) { return r.json(); })
            .then(function(data) { renderPanel(data); })
            .catch(function() {
                var body = document.getElementById('siatPanelBody');
                if (body) body.innerHTML = '<div class="siat-panel-loading" style="color:#ef4444;opacity:1"><i class="fas fa-wifi"></i> Sin conexión</div>';
            })
            .finally(function() {
                if (btn) btn.classList.remove('spinning');
            });
    }

    function initSiatPanel() {
        var panel = document.getElementById('siatPanelAside');
        if (!panel) return;

        var btn = document.getElementById('siatPanelRefresh');
        if (btn) {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                loadPanelData(true);
            });
        }

        loadPanelData(false);
        timer = setInterval(function() { loadPanelData(false); }, REFRESH_INTERVAL);

        // Exponer globalmente para que los modales de renovación lo puedan llamar
        window.siatPanelRefresh = function() { loadPanelData(true); };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSiatPanel);
    } else {
        initSiatPanel();
    }
})();

}catch(e){console.error('[chavix-aside]',e)}})();