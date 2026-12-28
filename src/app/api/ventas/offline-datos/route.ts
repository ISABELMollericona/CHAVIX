import { con } from "@/lib/ventas/api";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { productosPos } from "@/lib/ventas/pos";

export const maxDuration = 60;

/** Lo que la pantalla "Venta sin internet" guarda en el equipo para poder cobrar sin conexión. */
export const GET = con("ventas_facturacion", "crear", async (a) => {
  const { data, sucursal_id } = await productosPos({ solo_activos: true });
  const productos = (data as Record<string, any>[]).map((p) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: p.id, codigo: p.codigo, barras: p.codigo_barras, nombre: p.nombre_comercial, generico: p.nombre_generico,
    concentracion: p.concentracion, precio: Number(p.precio_venta),
    // Solo lo vigente: el servidor rechaza vender lotes vencidos.
    existencia: Math.min(p.existencia, (p.lotes as { cantidad_disponible: number; dias_vencimiento: number }[]).filter((l) => l.dias_vencimiento >= 0).reduce((s, l) => s + l.cantidad_disponible, 0)),
  }));
  const lista = await db.select({ id: clientes.id, tipo_documento: clientes.tipoDocumento, nit_ci: clientes.nitCi, nombre: clientes.nombre, correo: clientes.correo, complemento: clientes.complemento }).from(clientes).where(eq(clientes.estado, "ACTIVO"));
  return { success: true, clientes: lista, usuario: { id: a.usuario.id, nombre: a.usuario.nombre }, sucursal_id, productos };
});
