import { sql, eq, or, ilike, desc } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { cotizaciones, detalleCotizaciones, productos, unidadMedida, clientes } from "@/db/schema";
import { n, siguienteContador, sucursalActual } from "./comun";

type Art = { id_producto?: number | null; cantidad?: number; precio_unitario?: number; sub_total?: number };

export async function guardar(d: Record<string, any>, idUsuario: number) { // eslint-disable-line @typescript-eslint/no-explicit-any
  return dbTx().transaction(async (tx) => {
    const sig = await siguienteContador(tx, "contador_nro_cotizacion", async () => n(((await tx.execute(sql`SELECT COALESCE(MAX(id),0) AS m FROM cotizaciones`)) as unknown as { rows: { m: number }[] }).rows[0].m));
    const nro = "COT-" + String(sig).padStart(6, "0");
    const arts: Art[] = Array.isArray(d.articulos) ? d.articulos : [];
    const importe = arts.reduce((a, x) => a + (x.cantidad ?? 1) * (x.precio_unitario ?? 0), 0);
    const descuento = n(d.descuento);
    const total = Math.max(0, importe - descuento);
    const [c] = await tx.insert(cotizaciones).values({
      nroCotizacion: nro, nitCi: d.nit_ci ?? null, nombreCliente: d.nombre_cliente ?? null, nroDocumento: d.nro_documento ?? null, glosa: d.glosa ?? null,
      importe: String(importe), descuento: String(descuento), total: String(total), tipoCambio: String(d.tipo_cambio ?? 6.96),
      formaPago: d.forma_pago ?? null, ofertaValida: d.oferta_valida ?? null, disposicionEntrega: d.disposicion_entrega ?? null, lugarEntrega: d.lugar_entrega ?? null,
      estado: "VIGENTE", idUsuario, sucursalId: sucursalActual(),
    }).returning();
    if (arts.length) await tx.insert(detalleCotizaciones).values(arts.map((a) => ({
      idCotizacion: c.id, idProducto: a.id_producto ?? null, cantidad: a.cantidad ?? 1, precioUnitario: String(a.precio_unitario ?? 0), subTotal: String(a.sub_total ?? 0),
    })));
    return { id: c.id, nro_cotizacion: nro, total, items: arts.length };
  });
}

const api = (c: typeof cotizaciones.$inferSelect) => ({
  id: c.id, nro_cotizacion: c.nroCotizacion, id_cliente: c.idCliente, nit_ci: c.nitCi, nombre_cliente: c.nombreCliente, nro_documento: c.nroDocumento, glosa: c.glosa,
  importe: c.importe, descuento: c.descuento, total: c.total, tipo_cambio: c.tipoCambio, forma_pago: c.formaPago, oferta_valida: c.ofertaValida,
  disposicion_entrega: c.disposicionEntrega, lugar_entrega: c.lugarEntrega, estado: c.estado, id_usuario: c.idUsuario, created_at: c.createdAt, updated_at: c.updatedAt,
});

export async function listar(buscar?: string | null) {
  const b = buscar?.trim();
  const rows = await db.select().from(cotizaciones)
    .where(b ? or(ilike(cotizaciones.nitCi, `%${b}%`), ilike(cotizaciones.nombreCliente, `%${b}%`), ilike(cotizaciones.nroCotizacion, `%${b}%`)) : undefined)
    .orderBy(desc(cotizaciones.createdAt)).limit(50);
  return rows.map(api);
}

export async function clientesPanel() {
  const rows = await db.select().from(clientes).where(eq(clientes.estado, "ACTIVO")).orderBy(clientes.nombre);
  return rows.map((c) => ({ id: c.id, tipo_documento: c.tipoDocumento, nit_ci: c.nitCi, complemento: c.complemento, nombre: c.nombre, correo: c.correo, telefono: c.telefono, estado: c.estado }));
}

export async function detalle(id: number) {
  const [c] = await db.select().from(cotizaciones).where(eq(cotizaciones.id, id));
  if (!c) return null;
  const det = await db.select({ d: detalleCotizaciones, nombre: productos.nombreComercial, codigo: productos.codigo, barras: productos.codBarras, um: unidadMedida.nombre })
    .from(detalleCotizaciones).leftJoin(productos, eq(productos.id, detalleCotizaciones.idProducto)).leftJoin(unidadMedida, eq(unidadMedida.id, productos.idUnidadMedida))
    .where(eq(detalleCotizaciones.idCotizacion, id)).orderBy(detalleCotizaciones.id);
  return {
    ...api(c),
    detalles: det.map(({ d, nombre, codigo, barras, um }) => ({
      id: d.id, id_cotizacion: d.idCotizacion, id_producto: d.idProducto, cantidad: d.cantidad, precio_unitario: d.precioUnitario, sub_total: d.subTotal,
      nombre_producto: nombre ?? "", unidad_medida: um ?? "", codigo: codigo || barras || "",
    })),
  };
}
