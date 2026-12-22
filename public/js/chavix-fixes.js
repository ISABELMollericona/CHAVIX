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
  } catch (e) { console.error('[chavix-fixes]', e); }
})();
