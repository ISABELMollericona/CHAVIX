import { and, eq, inArray } from "drizzle-orm";
import VistaLegacy, { type VistaGenerada } from "@/components/legacy/VistaLegacy";
import { db } from "@/db";
import { cajaSesiones, configuraciones } from "@/db/schema";
import { getPermisos } from "@/lib/auth/usuario";
import { contextoPlantilla } from "@/lib/nucleo/ctx";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import PosModales from "./PosModales";

const CLAVES = ["factura_buscar_cliente_nombre", "buscar_cliente_por_nombre","siat_tipo_cambio", "detalle_col_lab_marca", "factura_descuento_por_producto", "factura_bonificaciones", "factura_mostrar_precio_compra", "ventas_catalogo_tabla_resize", "ventas_buscar_cliente_nombre", "empresa_nombre", "empresa_direccion", "empresa_telefono", "empresa_ciudad", "empresa_email", "empresa_nit"];

/** Server component común de las pantallas de Ventas: permiso del módulo + contexto equivalente al de ModuloController. */
export default async function PaginaVentas({ id, vista, permiso }: { id: string; vista: VistaGenerada; permiso: string }) {
  const { usuario, can } = await getPermisos();
  if (!usuario) return null;
  if (!can(permiso, "ver")) {
    return <div style={{ padding: 40, textAlign: "center" }}><h2 style={{ fontSize: 48, margin: 0 }}>403</h2><p>No tienes permiso para acceder a este módulo.</p></div>;
  }
  const filas = await db.select({ clave: configuraciones.clave, valor: configuraciones.valor }).from(configuraciones).where(inArray(configuraciones.clave, CLAVES));
  const cfg = (k: string, d: string) => filas.find((f) => f.clave === k)?.valor ?? d;
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const b = (v: string) => (v === "1" ? "true" : "false");
  const [caja] = await db.select({ id: cajaSesiones.id }).from(cajaSesiones).where(and(eq(cajaSesiones.idUsuario, usuario.id), eq(cajaSesiones.estado, "ABIERTA"))).limit(1);
  const buscarNombre = ["1", "true"].includes(cfg("factura_buscar_cliente_nombre", cfg("buscar_cliente_por_nombre", cfg("ventas_buscar_cliente_nombre", "0"))));
  const ctx = await contextoPlantilla({
    flags: { cajaAbierta: !!caja },
    reemplazos: {
      __EMPRESA_NOMBRE__: esc(cfg("empresa_nombre", "CHAVIX")), __EMPRESA_NOMBRE_UP__: esc(cfg("empresa_nombre", "CHAVIX").toUpperCase()),
      __EMPRESA_DIRECCION__: esc(cfg("empresa_direccion", "")), __EMPRESA_TELEFONO__: esc(cfg("empresa_telefono", "")),
      __EMPRESA_CIUDAD__: esc(cfg("empresa_ciudad", "")), __EMPRESA_EMAIL__: esc(cfg("empresa_email", "")), __EMPRESA_NIT__: esc(cfg("empresa_nit", "")),
      __USER_NAME__: usuario.nombre, __USER_ID__: String(usuario.id),
      __CFG_BUSCAR_CLIENTE_NOMBRE__: String(buscarNombre), __CFG_TIPO_CAMBIO__: String(Number(cfg("siat_tipo_cambio", "6.96")) || 6.96),
      __CFG_DETALLE_COL__: cfg("detalle_col_lab_marca", "laboratorio"),
      __CFG_FACTURA_DESCUENTO_POR_PRODUCTO__: b(cfg("factura_descuento_por_producto", "0")), __CFG_FACTURA_BONIFICACIONES__: b(cfg("factura_bonificaciones", "0")),
      __CFG_FACTURA_MOSTRAR_PRECIO_COMPRA__: b(cfg("factura_mostrar_precio_compra", "0")), __CFG_VENTAS_CATALOGO_TABLA_RESIZE__: b(cfg("ventas_catalogo_tabla_resize", "1")),
    },
  });
  const pos = id === "modulo-ventas_facturacion";
  const disponibilidad = pos && (await multisucursalHabilitado()) && (usuario.esAdmin || can("sucursales", "ver_disponibilidad"));
  return (
    <>
      <VistaLegacy id={id} vista={vista} ctx={ctx} />
      {pos && <PosModales puedeEditar={can("catalogo_productos", "editar")} disponibilidad={disponibilidad} />}
    </>
  );
}
