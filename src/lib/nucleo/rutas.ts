// Rutas del menú original (Laravel) → rutas reales de la app web. Cada módulo migrado eligió su propia URL.
export const RUTAS: Record<string, string> = {
  "/productos": "/inventario/productos", "/marca": "/inventario/marca", "/categoria": "/inventario/categoria",
  "/subcategoria": "/inventario/subcategoria", "/unidadmedida": "/inventario/unidadmedida", "/laboratorio": "/inventario/laboratorio",
  "/modulo/compras_pedidos": "/compras/pedidos", "/modulo/compras_registrodecompra": "/compras/registro",
  "/modulo/compras_proveedores": "/compras/proveedores", "/modulo/compras_informes_reportes": "/compras/informes",
  "/modulo/ventas_informes": "/reportes/informes-ventas",
  "/modulo/inventario_alertas": "/inventario/alertas", "/modulo/inventario_lotes": "/inventario/lotes",
  "/modulo/inventario_ingresos": "/inventario/ingresos", "/modulo/inventario_salidas": "/inventario/salidas",
  "/modulo/inventario_informesreportes": "/reportes/informes-inventario", "/modulo/inventario_traspasos": "/inventario/traspasos",
  "/modulo/analisis_movimientos-inventario": "/reportes/analisis/movimientos", "/modulo/analisis_clasificacion-abc": "/reportes/analisis/abc",
  "/modulo/reportes_dashboard": "/reportes/avanzados", "/modulo/reportes_ventas": "/reportes/ventas",
  "/modulo/reportes_inventario": "/reportes/inventario",
  "/modulo/contabilidad_plancuentas": "/finanzas/plan-cuentas", "/modulo/contabilidad_librodiario": "/finanzas/libro-diario",
  "/modulo/contabilidad_libromayor": "/finanzas/libro-mayor",
  "/modulo/finanzas_cobros-ingresos": "/finanzas/cobros-ingresos", "/modulo/finanzas_pagos-compras": "/finanzas/pagos-compras",
  "/modulo/finanzas_flujo-caja": "/finanzas/flujo-caja", "/modulo/finanzas_caja-chica": "/finanzas/caja-chica",
  "/modulo/impuestos": "/siat",
  "/modulo/ventas_sininternet": "/ventas/por-enviar",
  "/modulo/inventario_conteo": "/inventario/conteo", "/modulo/compras_pedidosugerido": "/compras/pedido-sugerido",
  "/modulo/compras_devoluciones": "/compras/devoluciones-proveedor", "/modulo/reportes_resumendiario": "/reportes/resumen-diario",
};

/** Reescribe los href del menú original a las rutas reales. */
export function reescribirHrefs(html: string): string {
  return html.replace(/href="([^"]+)"/g, (m, h: string) => (RUTAS[h] ? `href="${RUTAS[h]}"` : m));
}

/** Ruta actual → su equivalente en el menú original (para marcar activo/abierto y el título). */
export function rutaOriginal(pathname: string): string {
  const entradas = Object.entries(RUTAS).sort((a, b) => b[1].length - a[1].length);
  for (const [orig, nueva] of entradas) if (pathname === nueva || pathname.startsWith(nueva + "/")) return orig;
  return pathname;
}
