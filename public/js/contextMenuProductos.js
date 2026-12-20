/**
 * Sistema de Menú Contexto Reutilizable para Tablas de Productos
 * Compatible con: CHAVIXTable (jspreadsheet) y Tablas HTML simples
 * Uso: inicializarContextMenuProductosGlobal(idTabla, hoja, idMapeo, nombreVariableIdx)
 */

var contextMenuGlobal = {
  tablaIdActual: null,
  hoja: null,
  idMapeo: null,
  indexVariable: null,
  esJspreadsheet: false,
  productoData: null
};

function inicializarContextMenuProductosGlobal(idTabla, hoja, idMapeo, nombreVariableIdx, onEditCallback) {
  if (!nombreVariableIdx) nombreVariableIdx = 'selectedProductoIdx';

  var tablaContainer = document.getElementById(idTabla);
  if (!tablaContainer) {
    console.warn('[ContextMenu] Tabla con ID "' + idTabla + '" no encontrada');
    return;
  }

  contextMenuGlobal.tablaIdActual = idTabla;
  contextMenuGlobal.hoja = hoja;
  contextMenuGlobal.idMapeo = idMapeo;
  contextMenuGlobal.indexVariable = nombreVariableIdx;
  contextMenuGlobal.onEditCallback = onEditCallback || null;
  
  contextMenuGlobal.esJspreadsheet = hoja && typeof hoja.getValueFromCoords === 'function';

  crearMenuContextoProductos();

  // Función manejadora del contextmenu
  var manejarContextMenu = function(event) {
    // Verificar que el click ocurrió dentro de nuestra tabla
    var tablaContainer = document.getElementById(contextMenuGlobal.tablaIdActual);
    if (!tablaContainer || !tablaContainer.contains(event.target)) {
      return;
    }
    
    // No mostrar menú si se hizo click en un encabezado
    var header = event.target.closest('thead, .jexcel_corner, .jexcel_selectall');
    if (header) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    mostrarContextMenuProductos(event);
    return false;
  };

  // INTERCEPTAR EN DOCUMENT CON CAPTURE PARA ASEGURAR QUE SE EJECUTE ANTES
  document.addEventListener('contextmenu', manejarContextMenu, true);
  
  // También interceptar directamente en el contenedor de la tabla
  tablaContainer.addEventListener('contextmenu', function(event) {
    var header = event.target.closest('thead, .jexcel_corner, .jexcel_selectall');
    if (header) return;
    
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    mostrarContextMenuProductos(event);
    return false;
  }, true);

  // Táctil (<1024px): pulsación larga equivale al clic derecho
  if (window.innerWidth < 1024 && !tablaContainer._longPressCM) {
    tablaContainer._longPressCM = true;
    var lpTimer = null, lpX = 0, lpY = 0, lpFired = false;
    var lpCancel = function() { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };
    tablaContainer.addEventListener('touchstart', function(ev) {
      if (window.innerWidth >= 1024 || ev.touches.length !== 1) return;
      if (ev.target.closest('thead, .jexcel_corner, .jexcel_selectall')) return;
      var t = ev.touches[0]; lpX = t.clientX; lpY = t.clientY; lpFired = false;
      var tgt = ev.target;
      lpCancel();
      lpTimer = setTimeout(function() {
        lpTimer = null; lpFired = true;
        mostrarContextMenuProductos({ target: tgt, clientX: lpX, clientY: lpY, pageX: lpX + window.pageXOffset, pageY: lpY + window.pageYOffset, preventDefault: function(){}, stopPropagation: function(){} });
      }, 550);
    }, { passive: true });
    tablaContainer.addEventListener('touchmove', function(ev) {
      var t = ev.touches[0];
      if (t && (Math.abs(t.clientX - lpX) > 10 || Math.abs(t.clientY - lpY) > 10)) lpCancel();
    }, { passive: true });
    tablaContainer.addEventListener('touchend', function(ev) { lpCancel(); if (lpFired) { ev.preventDefault(); lpFired = false; } }, { passive: false });
    tablaContainer.addEventListener('touchcancel', lpCancel, { passive: true });
  }

  console.log('[ContextMenu] ✓ Inicializado para tabla:', idTabla, '(jspreadsheet:', contextMenuGlobal.esJspreadsheet, ')');

  // Agregar listener para click global para cerrar menú
  document.addEventListener('click', function() {
    ocultarContextMenuProductos();
  });
  
  // Cerrar con Escape
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      ocultarContextMenuProductos();
    }
  });
  
  // Cerrar al hacer scroll
  document.addEventListener('scroll', function() {
    ocultarContextMenuProductos();
  }, true);
}

function crearMenuContextoProductos() {
  if (document.getElementById('contextMenuProductos')) {
    return;
  }

  var menuHTML = '<div id="contextMenuProductos" class="context-menu-productos" style="display: none; position: fixed; background: #fff; border: 1px solid #c8ccd0; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.18), 0 2px 6px rgba(0,0,0,0.08); z-index: 100000; min-width: 200px; padding: 4px 0; font-family: Inter, system-ui, sans-serif;">' +
    '<div class="context-menu-item" onclick="editarProductoContextMenu()" style="padding: 10px 16px; font-size: 13px; color: #1e293b; cursor: pointer; display: flex; align-items: center; gap: 10px; transition: all 0.15s; margin: 2px 4px; border-radius: 5px;">' +
    '<i class="fas fa-edit" style="color: #0d6e8a; font-size: 14px; width: 18px; text-align: center;"></i> Editar Producto' +
    '</div>' +
    '<div class="context-menu-divider" style="height: 1px; background: #e9ecef; margin: 4px 8px;"></div>' +
    '<div class="context-menu-item" onclick="verDetallesProductoContextMenu()" style="padding: 10px 16px; font-size: 13px; color: #1e293b; cursor: pointer; display: flex; align-items: center; gap: 10px; transition: all 0.15s; margin: 2px 4px; border-radius: 5px;">' +
    '<i class="fas fa-eye" style="color: #6c757d; font-size: 14px; width: 18px; text-align: center;"></i> Ver Detalles' +
    '</div>' +
    '</div>' +
    '<style>' +
    '.context-menu-productos .context-menu-item:hover { background: linear-gradient(135deg, rgba(13,110,138,0.08), rgba(6,182,212,0.06)); color: #0d6e8a; }' +
    '.context-menu-productos .context-menu-item:active { background: rgba(13,110,138,0.12); }' +
    '</style>';

  document.body.insertAdjacentHTML('beforeend', menuHTML);
}

function mostrarContextMenuProductos(event) {
  var contextMenu = document.getElementById('contextMenuProductos');
  var tablaContainer = document.getElementById(contextMenuGlobal.tablaIdActual);

  if (!tablaContainer) {
    ocultarContextMenuProductos();
    return;
  }

  var target = event.target;
  var indiceVisual = -1;
  var celda = null;

  // Para jspreadsheet: buscar la fila
  if (contextMenuGlobal.esJspreadsheet && contextMenuGlobal.hoja) {
    // Buscar la celda TD dentro de jspreadsheet
    celda = target.closest('td');
    
    if (!celda || !tablaContainer.contains(celda)) {
      ocultarContextMenuProductos();
      return;
    }
    
    // Preferir el índice que jspreadsheet asigna a la fila; el orden del DOM
    // puede cambiar cuando se ordena o filtra la tabla.
    var row = celda.closest('tr');
    if (row) {
      var filaY = row.getAttribute('data-y');
      if (filaY !== null && /^\d+$/.test(filaY)) {
        indiceVisual = parseInt(filaY, 10);
      } else {
        var tbody = row.closest('tbody');
        if (tbody) {
          var filas = tbody.querySelectorAll('tr');
          for (var i = 0; i < filas.length; i++) {
            if (filas[i] === row) {
              indiceVisual = i;
              break;
            }
          }
        }
      }
    }

    if (indiceVisual < 0) {
      ocultarContextMenuProductos();
      return;
    }

  } else {
    // Para tablas HTML estándar
    celda = target.closest('td');

    if (!celda || !tablaContainer.contains(celda)) {
      ocultarContextMenuProductos();
      return;
    }

    var fila = celda.closest('tr');
    var filas = tablaContainer.querySelectorAll('tbody tr');

    for (var i = 0; i < filas.length; i++) {
      if (filas[i] === fila) {
        indiceVisual = i;
        break;
      }
    }

    if (indiceVisual < 0) {
      ocultarContextMenuProductos();
      return;
    }
  }

  // Procesar datos de acuerdo al tipo de tabla
  if (contextMenuGlobal.esJspreadsheet && contextMenuGlobal.hoja) {
    try {
      // Seleccionar la fila visualmente en jspreadsheet
      if (typeof contextMenuGlobal.hoja.updateSelectionFromCoords === 'function') {
        contextMenuGlobal.hoja.updateSelectionFromCoords(0, indiceVisual, contextMenuGlobal.hoja.headers ? contextMenuGlobal.hoja.headers.length - 1 : 0, indiceVisual);
      }
      
      var productoId = contextMenuGlobal.hoja.getValueFromCoords(0, indiceVisual);
      if ((productoId === null || productoId === undefined || productoId === '') &&
          contextMenuGlobal.hoja.data && contextMenuGlobal.hoja.data[indiceVisual]) {
        productoId = contextMenuGlobal.hoja.data[indiceVisual][0];
      }

      window.productoIdContexto = productoId || null;
      var indiceProducto = -1;
      if (productoId !== null && productoId !== undefined && productoId !== '' &&
          contextMenuGlobal.idMapeo &&
          Object.prototype.hasOwnProperty.call(contextMenuGlobal.idMapeo, productoId)) {
        indiceProducto = contextMenuGlobal.idMapeo[productoId];
      }

      // Si el mapeo quedó desactualizado, resolver por ID; nunca asumir que la
      // posición visual de la tabla es el índice del arreglo de productos.
      if ((typeof indiceProducto !== 'number' || indiceProducto < 0) &&
          Array.isArray(window.productosDataInit)) {
        indiceProducto = window.productosDataInit.findIndex(function(producto) {
          return producto && String(producto[0]) === String(productoId);
        });
      }
      if (typeof indiceProducto !== 'number' || indiceProducto < 0) {
        indiceProducto = -1;
      }
      window[contextMenuGlobal.indexVariable] = indiceProducto;
    } catch (e) {
      console.warn('[ContextMenu] Error al obtener ID del producto:', e);
      window[contextMenuGlobal.indexVariable] = -1;
    }
  } else {
    try {
      var idAttr = celda.getAttribute('data-id') || celda.getAttribute('data-product-id') || celda.closest('tr').getAttribute('data-pid') || celda.closest('tr').getAttribute('data-id') || celda.closest('tr').getAttribute('data-product-id');
      if (idAttr) {
        window['productoIdContexto'] = idAttr;
      }
      
      window[contextMenuGlobal.indexVariable] = indiceVisual;
      contextMenuGlobal.productoData = celda.closest('tr');
    } catch (e) {
      console.warn('[ContextMenu] Error al obtener datos de producto:', e);
      window[contextMenuGlobal.indexVariable] = indiceVisual;
    }
  }

  // Posicionar el menú teniendo en cuenta los bordes de la ventana
  contextMenu.style.display = 'block';
  
  var menuWidth = contextMenu.offsetWidth;
  var menuHeight = contextMenu.offsetHeight;
  var viewportWidth = window.innerWidth;
  var viewportHeight = window.innerHeight;
  
  var posX = event.clientX;
  var posY = event.clientY;
  
  // Ajustar si se sale por la derecha
  if (posX + menuWidth > viewportWidth - 10) {
    posX = viewportWidth - menuWidth - 10;
  }
  
  // Ajustar si se sale por abajo
  if (posY + menuHeight > viewportHeight - 10) {
    posY = viewportHeight - menuHeight - 10;
  }
  
  // Asegurar que no se posicione en negativo
  if (posX < 5) posX = 5;
  if (posY < 5) posY = 5;

  contextMenu.style.left = posX + 'px';
  contextMenu.style.top = posY + 'px';
  
  console.log('[ContextMenu] Menú mostrado en:', posX, posY, '| Producto idx:', window[contextMenuGlobal.indexVariable]);
}

function ocultarContextMenuProductos() {
  var contextMenu = document.getElementById('contextMenuProductos');
  if (contextMenu) {
    contextMenu.style.display = 'none';
  }
}

function editarProductoContextMenu() {
  ocultarContextMenuProductos();
  
  // Intentar con callback configurado
  if (contextMenuGlobal.onEditCallback && typeof contextMenuGlobal.onEditCallback === 'function') {
    contextMenuGlobal.onEditCallback(true);
    return;
  }

  // Intentar con openProductModal (acceso directo)
  if (typeof openProductModal === 'function') {
    openProductModal(true);
    return;
  }

  // Intentar con window.openProductModal (acceso explícito)
  if (typeof window.openProductModal === 'function') {
    window.openProductModal(true);
    return;
  }

  // Último recurso: buscar el botón "Editar" en la página y hacer click
  var btnEditar = document.querySelector('.prod-btn-primary[onclick*="openProductModal(true)"]') ||
                  document.querySelector('button[onclick*="openProductModal"]');
  if (btnEditar) {
    console.log('[ContextMenu] Usando botón Editar como fallback');
    btnEditar.click();
    return;
  }

  console.warn('[ContextMenu] No se encontró función de edición de producto');
  alert('No se pudo abrir el editor de producto. Intente usar el botón "Editar" directamente.');
}

function verDetallesProductoContextMenu() {
  ocultarContextMenuProductos();
  alert('Funcionalidad de ver detalles próximamente disponible');
}
