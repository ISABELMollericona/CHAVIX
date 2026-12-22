// El logo del menú lateral retrae el menú a una barra de iconos y lo vuelve a abrir (solo escritorio ≥1024px).
// Estado en sessionStorage: se recuerda al navegar y vuelve abierto al iniciar sesión de nuevo.
(function () {
  try {
    var KEY = 'chavix-aside-collapsed';
    var root = document.documentElement;
    function aplicar(c) {
      if (c) root.setAttribute('data-aside', 'collapsed'); else root.removeAttribute('data-aside');
      try { if (c) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch (e) {}
    }
    // En fase de captura: antes de que el logo navegue a Inicio.
    document.addEventListener('click', function (e) {
      if (window.innerWidth < 1024) return;
      var a = e.target.closest && e.target.closest('.sidebar-brand-link');
      if (!a) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      aplicar(root.getAttribute('data-aside') !== 'collapsed');
    }, true);
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (f && f.querySelector && f.querySelector('.sidebar-logout-btn')) { try { sessionStorage.removeItem(KEY); } catch (err) {} }
    }, true);
  } catch (e) { console.error('[chavix-aside-toggle]', e); }
})();
