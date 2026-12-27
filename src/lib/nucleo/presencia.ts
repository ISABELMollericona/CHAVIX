import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas, N } from "@/lib/reportes/q";
import { rutaOriginal } from "./rutas";
import { TITULOS } from "@/legacy/nucleo/layout";

export const COOKIE_EQUIPO = "chavix_equipo";
/** Sin latido durante este tiempo = desconectado. El navegador frena a 1/min las pestañas en segundo plano. */
const SEG_EN_LINEA_WEB = 150;
/** La app del celular solo se comunica cuando se usa. */
const SEG_EN_LINEA_MOVIL = 300;

const PANTALLAS: [string, string][] = [
  ["/inventario/productos", "Catálogo — Productos"], ["/inventario/marca", "Catálogo — Marca"], ["/inventario/categoria", "Catálogo — Categoría"],
  ["/inventario/subcategoria", "Catálogo — Sub Categoría"], ["/inventario/unidadmedida", "Catálogo — Unidad de Medida"], ["/inventario/laboratorio", "Catálogo — Laboratorio"],
  ["/inventario/formafarmaceutica", "Catálogo — Forma Farmacéutica"], ["/inventario/alertas", "Inventario — Alertas"], ["/inventario/lotes", "Inventario — Lotes"],
  ["/inventario/ingresos", "Inventario — Ingresos"], ["/inventario/salidas", "Inventario — Salidas"], ["/inventario/traspasos", "Inventario — Traspasos"],
  ["/inventario/movimientos", "Inventario — Movimientos"], ["/inventario/stock-mixto", "Inventario — Stock mixto"], ["/inventario/stock-sin-lote", "Inventario — Stock sin lote"],
  ["/inventario/clasificacion-abc", "Inventario — Clasificación ABC"], ["/inventario/sugerencias-reorden", "Inventario — Sugerencias de reorden"],
  ["/compras/pedidos", "Compras — Pedidos"], ["/compras/registro", "Compras — Registro de Compra"], ["/compras/proveedores", "Compras — Proveedores"],
  ["/compras/producto-proveedor", "Compras — Producto y proveedor"], ["/compras", "Compras"],
  ["/reportes/informes-ventas", "Reportes — Informes de Ventas"], ["/reportes/informes-inventario", "Reportes — Informes de Inventario"],
  ["/reportes", "Reportes"], ["/finanzas/cobros-ingresos", "Finanzas — Cobros e Ingresos"], ["/finanzas/pagos-compras", "Finanzas — Pagos de Compras"],
  ["/finanzas/flujo-caja", "Finanzas — Flujo de Caja"], ["/finanzas/caja-chica", "Finanzas — Caja Chica"], ["/finanzas/conciliacion-bancaria", "Finanzas — Conciliación Bancaria"],
  ["/finanzas/plan-cuentas", "Contabilidad — Plan de Cuentas"], ["/finanzas/libro-diario", "Contabilidad — Libro Diario"],
  ["/finanzas/libro-mayor", "Contabilidad — Libro Mayor"], ["/finanzas/impuestos", "Finanzas — Impuestos"], ["/finanzas", "Finanzas"],
  ["/modulo/ventas_devoluciones", "Ventas — Devoluciones"], ["/modulo/administracion_auditoria", "Auditoría"], ["/modulo/sucursales", "Sucursales"],
  ["/modulo/siat_masiva", "SIAT — Emisión Masiva"], ["/modulo/siat_numeracion", "SIAT — Numeración de Facturas"], ["/modulo/siat_inspector", "SIAT — Monitor de Envíos"],
  ["/modulo/siat_homologacion", "SIAT — Homologación de Productos"], ["/siat", "Facturación SIAT"], ["/configuraciones", "Configuraciones"],
  ["/seguridad/en-linea", "Usuarios en línea"], ["/seguridad", "Seguridad — Auditoría"], ["/admin", "Administración"], ["/panel", "Panel"],
];

/** Nombre legible de la pantalla a partir de la URL. */
export function nombrePantalla(pathname: string): string {
  const fija = PANTALLAS.find(([r]) => pathname === r || pathname.startsWith(r + "/"));
  if (fija) return fija[1];
  const seg = rutaOriginal(pathname).replace(/^\/+/, "").split("/");
  const modulos = TITULOS.modulos as Record<string, string>;
  if (seg[0] === "modulo" && seg[1]) return modulos[seg[1]] ?? seg[1].replace(/[_-]+/g, " ");
  return pathname;
}

export type Latido = {
  idUsuario: number; equipo: string; origen: "web" | "movil"; pestana?: string | null; ruta: string; pantalla: string;
  detalle?: string | null; oculto?: boolean; inactivoSeg?: number; ip?: string | null; userAgent?: string | null;
};

const corto = (v: string | null | undefined, n: number) => (v ? v.slice(0, n) : null);

export async function registrarPresencia(l: Latido) {
  const inactivo = Math.min(86400, Math.max(0, Math.round(l.inactivoSeg ?? 0)));
  const oculto = !!l.oculto;
  // Una pestaña en segundo plano no pisa lo que informa la pestaña que el usuario está mirando.
  await db.execute(sql`INSERT INTO presencia_usuarios AS p (id_usuario, equipo, origen, pestana, ruta, pantalla, detalle, oculto, visto, interaccion, ip, user_agent)
    VALUES (${l.idUsuario}, ${l.equipo.slice(0, 64)}, ${l.origen}, ${corto(l.pestana, 40)}, ${corto(l.ruta, 200)}, ${corto(l.pantalla, 120)}, ${corto(l.detalle, 160)}, ${oculto},
      now(), now() - (${inactivo}::int * interval '1 second'), ${corto(l.ip, 64)}, ${corto(l.userAgent, 255)})
    ON CONFLICT (id_usuario, equipo) DO UPDATE SET origen = excluded.origen, pestana = excluded.pestana, ruta = excluded.ruta, pantalla = excluded.pantalla,
      detalle = excluded.detalle, oculto = excluded.oculto, visto = excluded.visto, interaccion = excluded.interaccion, ip = excluded.ip, user_agent = excluded.user_agent
    WHERE NOT excluded.oculto OR p.oculto OR p.pestana IS NOT DISTINCT FROM excluded.pestana OR p.visto < now() - interval '45 seconds'`);
}

/** Al cerrar sesión: no se borra la fila, queda como desconectada. */
export async function desconectar(idUsuario: number, equipo: string) {
  await db.execute(sql`UPDATE presencia_usuarios SET visto = to_timestamp(0) WHERE id_usuario = ${idUsuario} AND equipo = ${equipo.slice(0, 64)}`);
}

export type Conexion = {
  origen: string; pantalla: string; ruta: string; detalle: string | null; oculto: boolean;
  vistoHace: number; inactivoHace: number; ip: string | null; navegador: string;
};
export type UsuarioEnLinea = {
  id: number; nombre: string; rol: string | null; conexiones: Conexion[];
  ultima: { accion: string; modulo: string; hace: number } | null;
};

function navegador(ua: string | null) {
  const u = ua ?? "";
  const so = /Android/i.test(u) ? "Android" : /iPhone|iPad/i.test(u) ? "iOS" : /Windows/i.test(u) ? "Windows" : /Mac OS/i.test(u) ? "Mac" : /Linux/i.test(u) ? "Linux" : "";
  const nav = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "";
  return [nav, so].filter(Boolean).join(" · ");
}

export async function usuariosEnLinea(): Promise<UsuarioEnLinea[]> {
  const rows = await filas(sql`SELECT p.*, u.nombre, u.apellidos, r.nombre AS rol,
      EXTRACT(EPOCH FROM now() - p.visto)::int AS visto_hace, EXTRACT(EPOCH FROM now() - p.interaccion)::int AS inactivo_hace
    FROM presencia_usuarios p
    JOIN usuarios u ON u.id = p.id_usuario AND u.estado <> 0
    LEFT JOIN roles r ON r.id = u.id_rol
    WHERE p.visto > now() - (CASE WHEN p.origen = 'movil' THEN ${SEG_EN_LINEA_MOVIL}::int ELSE ${SEG_EN_LINEA_WEB}::int END * interval '1 second')
    ORDER BY p.interaccion DESC`);
  const mapa = new Map<number, UsuarioEnLinea>();
  for (const f of rows) {
    const id = N(f.id_usuario);
    const u: UsuarioEnLinea = mapa.get(id) ?? { id, nombre: [f.nombre, f.apellidos].filter(Boolean).join(" "), rol: f.rol ?? null, conexiones: [], ultima: null };
    u.conexiones.push({
      origen: f.origen, pantalla: f.pantalla ?? "", ruta: f.ruta ?? "", detalle: f.detalle ?? null, oculto: !!f.oculto,
      vistoHace: Math.max(0, N(f.visto_hace)), inactivoHace: Math.max(0, N(f.inactivo_hace)), ip: f.ip ?? null, navegador: navegador(f.user_agent),
    });
    mapa.set(id, u);
  }
  if (mapa.size) {
    const acciones = await filas(sql`SELECT DISTINCT ON (id_usuario) id_usuario, accion, modulo, valores_nuevos->>'operacion' AS operacion,
        EXTRACT(EPOCH FROM localtimestamp - fecha_accion)::int AS hace
      FROM auditoria_sistema
      WHERE id_usuario IN (${sql.join([...mapa.keys()].map((i) => sql`${i}`), sql`, `)}) AND fecha_accion > localtimestamp - interval '24 hours'
      ORDER BY id_usuario, fecha_accion DESC`);
    for (const a of acciones) {
      const u = mapa.get(N(a.id_usuario));
      if (u) u.ultima = { accion: String(a.operacion ?? a.accion ?? ""), modulo: String(a.modulo ?? ""), hace: Math.max(0, N(a.hace)) };
    }
  }
  return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
