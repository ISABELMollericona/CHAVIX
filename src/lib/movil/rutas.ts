import { NextResponse, after } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { movilTokens } from "@/db/schema";
import { firmarSesion, COOKIE_SESION } from "@/lib/auth/session";
import { bearer, dispositivoAutorizado, json, msg, sha256 } from "./base";
import { getPermisosDeUsuario } from "./permisos";
import * as h from "./handlers";
import { desconectar, registrarPresencia } from "@/lib/nucleo/presencia";
import { guardiaSiat, type Ctx, type CtxPub } from "./handlers";

type Modo = "publico" | "sin-dispositivo" | "normal";
type Puente = { web: string | ((p: string[]) => string); metodo?: string } | null;
type Ruta = {
  m: string; re: RegExp; modo?: Modo; permiso?: string; // "a|b,accion"
  fn?: (c: Ctx & CtxPub) => Promise<Response>;
  puente?: Puente; pendiente?: string; // pendiente = motivo/módulo si aún no existe equivalente
  guardiaSiat?: string;
};
const R = (m: string, ruta: string, o: Omit<Ruta, "m" | "re"> = {}): Ruta => ({ m, re: new RegExp(`^${ruta.replace(/\{id\}/g, "(\\d+)").replace(/\{c\}/g, "([^/]+)")}$`), ...o });

const PROD = "catalogo_productos|ventas_facturacion|compras_registrodecompra|compras_pedidos,ver";
const PCLI = "ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito|ventas_clientes,ver";
const PCOMP = "compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes,ver";
const PPROV = "compras_proveedores|compras_pedidos|compras_registrodecompra,ver";
const web = (p: string, metodo?: string): Puente => ({ web: p, metodo });
const cat = (t: string): Puente => ({ web: `/api/catalogos/${t}` });
const PEND = (mod: string) => ({ pendiente: mod });

/** Todos los endpoints de routes/api-movil.php (prefijo /api/movil). Orden = orden del original. */
export const RUTAS: Ruta[] = [
  R("GET", "version", { modo: "publico", fn: h.version as never }),
  R("POST", "login", { modo: "publico", fn: h.login as never }),
  R("POST", "dispositivo/estado", { modo: "publico", fn: h.dispositivoEstado as never }),
  R("POST", "dispositivo/solicitar", { modo: "publico", fn: h.dispositivoSolicitar as never }),
  R("POST", "dispositivo/activar", { modo: "publico", fn: h.dispositivoActivar as never }),
  // sin licencia de dispositivo
  R("GET", "dispositivo/mio", { modo: "sin-dispositivo", fn: h.dispositivoMio }),
  R("GET", "dispositivos", { modo: "sin-dispositivo", fn: h.dispositivos }),
  R("POST", "dispositivos/{id}/(aprobar|bloquear|desbloquear|inactivar)", { modo: "sin-dispositivo", fn: h.dispositivoAccion }),
  R("GET", "config/bd", { modo: "sin-dispositivo", fn: h.bdEstado }),
  R("POST", "config/bd/codigo", { modo: "sin-dispositivo", fn: h.bdCodigo }),
  R("POST", "config/bd/verificar", { modo: "sin-dispositivo", fn: h.bdVerificar }),
  R("POST", "config/bd/bloquear", { modo: "sin-dispositivo", fn: h.bdBloquear }),
  R("POST", "config/bd/probar", { modo: "sin-dispositivo", fn: h.bdNoAplica }),
  R("POST", "config/bd/aplicar", { modo: "sin-dispositivo", fn: h.bdNoAplica }),
  R("POST", "config/bd/revertir", { modo: "sin-dispositivo", fn: h.bdNoAplica }),
  // con token + dispositivo
  R("POST", "logout", { fn: h.logout }),
  R("GET", "me", { fn: h.me }),
  R("GET", "panel", { fn: h.panel }),
  R("GET", "productos", { permiso: PROD, fn: h.productos }),
  R("GET", "productos/codigo/{c}", { permiso: PROD, fn: h.productoPorCodigo }),
  R("GET", "productos/{id}/editar", { permiso: "catalogo_productos,ver", fn: h.productoEditar }),
  R("GET", "productos/{id}", { permiso: PROD, fn: h.producto }),
  R("GET", "clientes", { permiso: "ventas_clientes|ventas_facturacion,ver", fn: h.clientes }),
  R("GET", "clientes/buscar", { permiso: PCLI, puente: web("/api/clientes/buscar") }),
  R("POST", "clientes/buscar-por-ci", { permiso: PCLI, puente: web("/api/clientes/buscar-por-ci") }),
  R("POST", "clientes/verificar-nit-siat", { permiso: PCLI, puente: web("/api/clientes/verificar-nit-siat") }),
  R("POST", "clientes/registrar", { permiso: "ventas_facturacion|ventas_clientes,crear", puente: web("/api/clientes/registrar") }),
  R("GET", "facturas", { permiso: "ventas_facturacion,ver", fn: h.facturas }),
  R("POST", "facturas/emitir", { permiso: "ventas_facturacion,crear", puente: web("/api/facturas/emitir") }),
  R("GET", "facturas/{id}/pdf", { permiso: "ventas_facturacion,ver", puente: { web: (p) => `/api/facturas/${p[0]}/pdf` } }),
  R("GET", "facturas/{id}/ticket", { permiso: "ventas_facturacion,ver", fn: h.ticketFactura }),
  R("POST", "facturas/{id}/anular", { permiso: "ventas_facturacion,ver", puente: { web: (p) => `/api/facturas/${p[0]}/anular` } }),
  R("POST", "facturas/{id}/revertir", { permiso: "ventas_facturacion,ver", puente: { web: (p) => `/api/facturas/${p[0]}/revertir` } }),
  R("POST", "facturas/{id}/enviar-correo", { permiso: "ventas_facturacion,ver", fn: h.enviarCorreoFactura }),
  R("GET", "facturas/{id}", { permiso: "ventas_facturacion,ver", fn: h.factura }),
  R("GET", "alertas", { fn: h.alertas }),
  // caja
  R("GET", "caja/sesion-actual", { puente: web("/api/caja/sesion-actual") }),
  R("POST", "caja/abrir", { puente: web("/api/caja/abrir") }),
  R("POST", "caja/cerrar", { puente: web("/api/caja/cerrar") }),
  R("GET", "caja/historial", { permiso: "ventas_cajayarqueo,ver", puente: web("/api/caja/historial") }),
  R("GET", "caja/detalle/{id}", { permiso: "ventas_cajayarqueo,ver", puente: { web: (p) => `/api/caja/detalle/${p[0]}` } }),
  R("GET", "caja/ventas-sesion-actual", { puente: web("/api/caja/ventas-sesion-actual") }),
  // catálogos y productos
  R("GET", "catalogos", { permiso: "catalogo_productos|compras_registrodecompra|ventas_facturacion,ver", fn: h.catalogos as never }),
  R("POST", "productos", { puente: web("/api/productos") }),
  R("POST", "productos/{id}/actualizar", { puente: { web: (p) => `/api/productos/${p[0]}`, metodo: "PUT" } }),
  R("POST", "productos/{id}/estado", { puente: { web: (p) => `/api/productos/${p[0]}/toggle-estado` } }),
  R("GET", "movimientos", { permiso: "inventario_movimientos|inventario_ingresos|inventario_salidas,ver", fn: h.movimientos }),
  R("POST", "inventario/ingreso", { puente: web("/api/movimientos-inventario/ingreso") }),
  R("POST", "inventario/salida", { puente: web("/api/movimientos-inventario/salida") }),
  R("POST", "inventario/descarte", { puente: web("/api/descartes") }),
  R("GET", "inventario/lotes/{id}", { permiso: "inventario_movimientos|inventario_ingresos|inventario_salidas|catalogo_productos,ver", fn: h.lotesProducto }),
  // finanzas
  R("GET", "finanzas/cobrar", { permiso: "finanzas,ver", puente: web("/api/finanzas/cobros/listar") }),
  R("POST", "finanzas/cobrar/pago", { permiso: "finanzas,crear", puente: web("/api/finanzas/cobros/registrar-pago") }),
  R("GET", "finanzas/pagar", { permiso: "finanzas,ver", puente: web("/api/finanzas/pagos/listar") }),
  R("POST", "finanzas/pagar/pago", { permiso: "finanzas,crear", puente: web("/api/finanzas/pagos/registrar-pago") }),
  R("GET", "finanzas/flujo", { permiso: "finanzas,ver", puente: web("/api/finanzas/flujo-caja/movimientos") }),
  R("POST", "finanzas/flujo/ingreso", { permiso: "finanzas,crear", puente: web("/api/finanzas/flujo-caja/ingreso") }),
  R("POST", "finanzas/flujo/salida", { permiso: "finanzas,crear", puente: web("/api/finanzas/flujo-caja/salida") }),
  R("POST", "catalogos/marca", { puente: cat("marca") }),
  R("POST", "catalogos/laboratorio", { puente: cat("laboratorio") }),
  R("POST", "catalogos/forma", { puente: cat("formafarmaceutica") }),
  R("POST", "catalogos/categoria", { puente: cat("categoria") }),
  R("POST", "catalogos/subcategoria", { puente: cat("subcategoria") }),
  R("POST", "catalogos/unidad", { puente: cat("unidadmedida") }),
  // usuarios y roles
  R("GET", "usuarios", { permiso: "usuariosyroles,ver", puente: web("/api/usuarios-roles/usuarios") }),
  R("GET", "usuarios/roles", { permiso: "usuariosyroles,ver", puente: web("/api/usuarios-roles/roles-select") }),
  R("POST", "usuarios", { permiso: "usuariosyroles,ver", puente: web("/api/usuarios-roles/usuarios/guardar") }),
  R("POST", "usuarios/{id}/estado", { permiso: "usuariosyroles,ver", puente: { web: (p) => `/api/usuarios-roles/usuarios/estado/${p[0]}` } }),
  R("GET", "roles", { permiso: "usuariosyroles,ver", puente: web("/api/usuarios-roles/roles") }),
  R("POST", "roles", { permiso: "usuariosyroles,ver", puente: web("/api/usuarios-roles/roles/guardar") }),
  R("GET", "roles/{id}/permisos", { permiso: "usuariosyroles,ver", puente: { web: (p) => `/api/usuarios-roles/permisos/${p[0]}` } }),
  R("POST", "roles/{id}/permisos", { permiso: "usuariosyroles,ver", puente: { web: (p) => `/api/usuarios-roles/permisos/${p[0]}/guardar` } }),
  // reportes
  R("GET", "reportes/ventas/listado", { permiso: "reportes_ventas,ver", puente: web("/api/reportes/ventas/listado") }),
  R("GET", "reportes/ventas", { permiso: "reportes_ventas,ver", puente: web("/api/reportes/ventas/resumen") }),
  R("GET", "reportes/inventario", { permiso: "reportes_inventario,ver", puente: web("/api/reportes/inventario/resumen") }),
  R("GET", "reportes/caducidades", { permiso: "reportes_inventario,ver", puente: web("/api/reportes/inventario/caducidades") }),
  // caja chica
  R("GET", "finanzas/caja-chica", { permiso: "finanzas,ver", puente: web("/api/finanzas/caja-chica/listar") }),
  R("POST", "finanzas/caja-chica", { permiso: "finanzas,crear", puente: web("/api/finanzas/caja-chica/solicitar") }),
  R("PUT", "finanzas/caja-chica/{id}/aprobar", { permiso: "finanzas,editar", puente: { web: (p) => `/api/finanzas/caja-chica/${p[0]}/aprobar` } }),
  R("PUT", "finanzas/caja-chica/{id}/rechazar", { permiso: "finanzas,editar", puente: { web: (p) => `/api/finanzas/caja-chica/${p[0]}/rechazar` } }),
  R("PUT", "finanzas/caja-chica/{id}/gasto", { permiso: "finanzas,editar", puente: { web: (p) => `/api/finanzas/caja-chica/${p[0]}/registrar-gasto` } }),
  // contabilidad
  R("GET", "contabilidad/plan", { puente: web("/api/contabilidad/plan-cuentas/listar") }),
  R("GET", "contabilidad/diario", { puente: web("/api/contabilidad/libro-diario/listar") }),
  R("GET", "contabilidad/diario/{id}", { puente: { web: (p) => `/api/contabilidad/libro-diario/detalle/${p[0]}` } }),
  R("POST", "contabilidad/diario/{id}/aprobar", { puente: { web: (p) => `/api/contabilidad/libro-diario/aprobar/${p[0]}` } }),
  R("POST", "contabilidad/diario/{id}/anular", { puente: { web: (p) => `/api/contabilidad/libro-diario/anular/${p[0]}` } }),
  R("GET", "contabilidad/mayor", { puente: web("/api/contabilidad/libro-mayor") }),
  R("GET", "contabilidad/balance", { puente: web("/api/contabilidad/balance-sumas-saldos") }),
  // SIAT
  R("GET", "siat/estado", { permiso: "impuestos|configuraciones|ventas_facturacion,ver", fn: h.siatEstado }),
  R("GET", "siat/acciones", { fn: h.siatAcciones }),
  R("POST", "siat/acciones/codigo", { fn: h.siatCodigo }),
  R("POST", "siat/acciones/verificar", { fn: h.siatVerificar }),
  R("POST", "siat/acciones/bloquear", { fn: h.siatBloquear }),
  R("POST", "siat/accion/evento", { permiso: "impuestos,editar", guardiaSiat: "REGISTRAR_EVENTO", puente: web("/api/siat/contingencias/registrar-evento") }),
  R("POST", "siat/accion/paquete", { permiso: "impuestos,editar", guardiaSiat: "GENERAR_PAQUETE", puente: web("/api/siat/contingencias/generar-paquete") }),
  R("POST", "siat/accion/paquete/{id}/enviar", { permiso: "impuestos,editar", guardiaSiat: "ENVIAR_PAQUETE", puente: { web: (p) => `/api/siat/contingencias/enviar-paquete/${p[0]}` } }),
  R("POST", "siat/accion/paquete/{id}/inactivar", { permiso: "impuestos,estado", guardiaSiat: "INACTIVAR_PAQUETE", puente: { web: (p) => `/api/siat/contingencias/paquete/${p[0]}`, metodo: "PATCH" } }),
  R("GET", "siat/contingencias/resumen", { permiso: "impuestos|configuraciones,ver", puente: web("/api/siat/contingencias/resumen") }),
  R("GET", "siat/contingencias/pendientes", { permiso: "impuestos|configuraciones,ver", puente: web("/api/siat/contingencias/pendientes") }),
  R("GET", "siat/contingencias/paquetes", { permiso: "impuestos|configuraciones,ver", puente: web("/api/siat/contingencias/paquetes") }),
  R("GET", "siat/contingencias/eventos", { permiso: "impuestos|configuraciones,ver", puente: web("/api/siat/contingencias/eventos") }),
  // cotizaciones, notas, devoluciones
  R("GET", "cotizaciones", { puente: web("/api/cotizacion/listar") }),
  R("POST", "cotizaciones", { puente: web("/api/cotizacion/guardar") }),
  R("GET", "cotizaciones/{id}", { puente: { web: (p) => `/api/cotizacion/detalle/${p[0]}` } }),
  R("GET", "cotizaciones/{id}/imprimir", PEND("Ventas (CotizacionController@imprimir)")),
  R("GET", "notas", { puente: web("/api/notas-credito-debito/listar") }),
  R("POST", "notas", { puente: web("/api/notas-credito-debito/guardar") }),
  R("GET", "notas/factura/{id}", PEND("SIAT (NotaCreditoDebitoController@detalleFactura)")),
  R("GET", "notas/{id}", { permiso: "ventas_notacredito_debito,ver", fn: h.nota }),
  R("GET", "notas/{id}/imprimir", PEND("SIAT (NotaCreditoDebitoController@imprimir)")),
  R("POST", "notas/{id}/anular", { puente: { web: (p) => `/api/notas-credito-debito/${p[0]}/anular` } }),
  R("POST", "notas/{id}/revertir", { puente: { web: (p) => `/api/notas-credito-debito/${p[0]}/revertir` } }),
  R("GET", "devoluciones", { puente: web("/api/devoluciones") }),
  R("POST", "devoluciones", { puente: web("/api/devoluciones") }),
  R("GET", "devoluciones/factura/{id}", { permiso: "ventas_devoluciones,ver", fn: h.devolucionDisponible }),
  R("POST", "devoluciones/{id}/autorizar", { puente: { web: (p) => `/api/devoluciones/${p[0]}/autorizar` } }),
  R("POST", "devoluciones/{id}/rechazar", { puente: { web: (p) => `/api/devoluciones/${p[0]}/rechazar` } }),
  // compras
  R("GET", "compras/pedidos", { permiso: PCOMP, puente: web("/api/compras/pedidos") }),
  R("GET", "compras/registro", { permiso: PCOMP, puente: web("/api/compras/registro") }),
  R("GET", "compras/informe", { permiso: PCOMP, puente: web("/api/compras/informe") }),
  R("GET", "compras/cuentas", { permiso: PCOMP, puente: web("/api/compras/cuentas") }),
  R("GET", "compras/productos-stock", { permiso: PCOMP, puente: web("/api/compras/productos-stock") }),
  R("POST", "compras/pedidos/guardar", { permiso: PCOMP, puente: web("/api/compras/pedidos") }),
  R("POST", "compras/registro/guardar", { permiso: PCOMP, puente: web("/api/compras/guardar") }),
  R("PUT", "compras/registro/actualizar/{id}", { permiso: PCOMP, puente: { web: (p) => `/api/compras/actualizar/${p[0]}` } }),
  R("POST", "compras/registro/actualizar/{id}", { permiso: PCOMP, puente: { web: (p) => `/api/compras/actualizar/${p[0]}` } }),
  R("POST", "compras/registro/{id}/codigo-anulacion", { permiso: PCOMP, puente: { web: (p) => `/api/compras/codigo-anulacion/${p[0]}` } }),
  R("DELETE", "compras/registro/{id}", { permiso: PCOMP, puente: { web: (p) => `/api/compras/anular/${p[0]}`, metodo: "PATCH" } }),
  R("GET", "proveedores", { permiso: PPROV, puente: web("/api/proveedores") }),
  R("GET", "proveedores/buscar", { permiso: PPROV, puente: web("/api/proveedores/buscar") }),
  R("POST", "proveedores", { permiso: "compras_proveedores,crear", puente: web("/api/proveedores") }),
  R("PUT", "proveedores/{id}", { permiso: "compras_proveedores,editar", puente: { web: (p) => `/api/proveedores/${p[0]}` } }),
];

// Primer tramo de la URL de la app → nombre que ve el administrador en "Usuarios en línea".
const SECCIONES: Record<string, string> = {
  panel: "Inicio", ventas: "Ventas", facturas: "Facturas", productos: "Productos", clientes: "Clientes", caja: "Caja", cotizaciones: "Cotizaciones",
  notas: "Notas Crédito / Débito", devoluciones: "Devoluciones", compras: "Compras", proveedores: "Proveedores", inventario: "Inventario", lotes: "Lotes",
  movimientos: "Movimientos de Inventario", traspasos: "Traspasos", alertas: "Alertas", reportes: "Reportes", finanzas: "Finanzas",
  contabilidad: "Contabilidad", siat: "Facturación SIAT", usuarios: "Usuarios y Roles", roles: "Usuarios y Roles", catalogos: "Catálogos",
};

function anotarPresencia(req: Request, ruta: string[], idUsuario: number) {
  const equipo = "movil:" + sha256(req.headers.get("x-device-id") || req.headers.get("user-agent") || "app").slice(0, 32);
  after(async () => {
    try {
      if (ruta[0] === "logout") return await desconectar(idUsuario, equipo);
      await registrarPresencia({
        idUsuario, equipo, origen: "movil", ruta: "/" + ruta.join("/"), pantalla: SECCIONES[ruta[0]] ?? "App del celular",
        detalle: req.method === "GET" ? "Consultando" : "Registrando cambios",
        ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim(), userAgent: req.headers.get("user-agent"),
      });
    } catch (e) {
      console.warn("movil: no se pudo anotar la presencia", e);
    }
  });
}

async function reenviar(req: Request, c: { id: number; rol: number | null; nombre: string }, pu: NonNullable<Puente>, p: string[]) {
  const url = new URL(req.url);
  const destino = new URL(typeof pu.web === "function" ? pu.web(p) : pu.web, url.origin);
  destino.search = url.search;
  const metodo = pu.metodo ?? req.method;
  const { token } = await firmarSesion({ uid: c.id, rol: c.rol, nombre: c.nombre });
  const headers = new Headers({ cookie: `${COOKIE_SESION}=${token}`, accept: "application/json" });
  for (const k of ["content-type", "user-agent", "x-forwarded-for"]) { const v = req.headers.get(k); if (v) headers.set(k, v); }
  const cuerpo = ["GET", "HEAD"].includes(metodo) ? undefined : await req.text();
  const r = await fetch(destino, { method: metodo, headers, body: cuerpo || undefined, redirect: "manual" });
  return new NextResponse(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "application/json", ...(r.headers.get("content-disposition") ? { "content-disposition": r.headers.get("content-disposition")! } : {}) } });
}

export async function despachar(req: Request, ruta: string[]): Promise<Response> {
  const path = ruta.join("/"), url = new URL(req.url);
  let r: Ruta | undefined, p: string[] = [];
  let metodoOk = false;
  for (const x of RUTAS) {
    const mm = x.re.exec(path);
    if (!mm) continue;
    metodoOk = true;
    if (x.m === req.method) { r = x; p = mm.slice(1); break; }
  }
  if (!r) return metodoOk ? json({ message: "The specified method for the requested URL is not allowed." }, 405) : json({ message: "Not Found" }, 404);
  if (r.modo === "publico") return r.fn!({ req, url, p } as never);

  // TokenMovil
  const tk = bearer(req);
  let uid: number | null = null;
  if (tk) {
    const [t] = await db.select().from(movilTokens).where(and(eq(movilTokens.hash, sha256(tk)), gt(movilTokens.expira, new Date())));
    uid = t?.idUsuario ?? null;
  }
  const pu = uid ? await getPermisosDeUsuario(uid) : null;
  if (!pu || pu.usuario.estado === 0) return msg("Sesión vencida. Inicie sesión de nuevo.", 401);
  if (r.modo !== "sin-dispositivo") {
    const v = await dispositivoAutorizado(req.headers.get("x-device-id"), pu.usuario.nombre);
    if (!v.ok) return json({ ok: false, code: v.code, message: v.message }, 403);
  }
  anotarPresencia(req, ruta, pu.usuario.id);
  // middleware permiso:
  if (r.permiso) {
    const [mods, accion] = r.permiso.split(",");
    if (!mods.split("|").some((s) => pu.can(s, accion))) return json({ success: false, message: `No tienes permiso para ${accion} en ${mods.split("|")[0].replace(/_/g, " ")}`, error: "Permiso denegado", code: "PERMISSION_DENIED", codigo: "PERMISO_DENEGADO" }, 403);
  }
  const ctx: Ctx = { req, url, p, usuario: pu.usuario, can: pu.can };
  if (r.guardiaSiat) { const g = await guardiaSiat(ctx, r.guardiaSiat); if (g) return g; }
  if (r.fn) return r.fn(ctx as never);
  if (r.puente) return reenviar(req, { id: pu.usuario.id, rol: pu.usuario.idRol, nombre: pu.usuario.nombre }, r.puente, p);
  return json({ ok: false, success: false, code: "MOVIL_PENDIENTE", message: `Endpoint pendiente de migrar (${r.pendiente}). Ver MOVIL_PENDIENTES.md.` }, 501);
}
