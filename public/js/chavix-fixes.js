// Funciones que las vistas llaman pero el layout original no definía (corrección de fallos conocidos).
(function () {
  try {
    if (typeof window.toggleMenuOpciones !== 'function') {
      // Menú ⋯ "Opciones" de Notas Crédito/Débito.
      window.toggleMenuOpciones = function () {
        var m = document.getElementById('menuOpciones');
        if (m) m.style.display = (m.style.display === 'none' || !m.style.display) ? 'block' : 'none';
      };
    }
    // Si tocaron el menú antes de que cargara el script del shell, se abre ahora.
    if (window.__abrirMenu) { window.__abrirMenu = 0; if (typeof window.openMobileSidebar === "function") window.openMobileSidebar(); }
    // Clics en botones del encabezado hechos antes de cargar sus scripts: se repiten ahora (sin evento, ya no vale el original).
    if (window.__pendiente && window.__pendiente.length) {
      var cola = window.__pendiente; window.__pendiente = [];
      cola.forEach(function (p) { var fn = window[p[0]]; if (typeof fn === 'function' && !fn.__stub && p[0] !== 'toggleNotifDropdown') { try { fn.apply(null, p[1]); } catch (e) {} } });
    }
  } catch (e) { console.error('[chavix-fixes]', e); }
})();
