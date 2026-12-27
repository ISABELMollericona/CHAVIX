import { sql, eq, or, ilike, desc } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { cotizaciones, detalleCotizaciones, productos, unidadMedida, clientes } from "@/db/schema";
import { n, r2, siguienteContador, sucursalActual, VentaError } from "./comun";

type Art = { id_producto?: number | null; cantidad?: number; precio_unitario?: number };

/** Largos de las columnas de `cotizaciones`: sin esto la base rechaza el texto y la respuesta es un 500. */
const LARGOS = [["nit_ci", "NIT/CI", 30], ["nombre_cliente", "Nombre/Razón Social", 200], ["nro_documento", "Nro. Doc.", 50], ["forma_pago", "Forma de Pago", 100], ["oferta_valida", "Oferta Válida", 100], ["disposicion_entrega", "Disposición de Entrega", 200], ["lugar_entrega", "Lugar de Entrega", 300]] as const;

function validar(d: Record<string, any>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const [campo, nombre, max] of LARGOS) if (String(d[campo] ?? "").length > max) throw new VentaError(`${nombre}: máximo ${max} caracteres.`);
  const arts: Art[] = Array.isArray(d.articulos) ? d.articulos : [];
  if (!arts.length) throw new VentaError("Agrega al menos un producto.");
  const items = arts.map((a) => {
    const cantidad = Number(a.cantidad ?? 1), precio = Number(a.precio_unitario ?? 0);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1_000_000) throw new VentaError("La cantidad de cada producto debe ser un número entero mayor a 0.");
    if (!(precio >= 0 && precio <= 1_000_000)) throw new VentaError("Precio unitario no válido.");
    return { idProducto: a.id_producto ?? null, cantidad, precio, subTotal: r2(cantidad * precio) };
  });
  const importe = r2(items.reduce((a, x) => a + x.subTotal, 0));
  const descuento = r2(n(d.descuento));
  if (descuento < 0) throw new VentaError("El descuento no puede ser negativo.");
  if (descuento > importe) throw new VentaError("El descuento no puede ser mayor que el importe.");
  const tipoCambio = n(d.tipo_cambio, 6.96);
  if (!(tipoCambio > 0 && tipoCambio < 1_000_000)) throw new VentaError("Tipo de cambio no válido.");
  return { items, importe, descuento, total: r2(importe - descuento), tipoCambio };
}

export async function guardar(d: Record<string, any>, idUsuario: number) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const { items, importe, descuento, total, tipoCambio } = validar(d);
  return dbTx().transaction(async (tx) => {
    const sig = await siguienteContador(tx, "contador_nro_cotizacion", async () => n(((await tx.execute(sql`SELECT COALESCE(MAX(id),0) AS m FROM cotizaciones`)) as unknown as { rows: { m: number }[] }).rows[0].m));
    const nro = "COT-" + String(sig).padStart(6, "0");
    const [c] = await tx.insert(cotizaciones).values({
      nroCotizacion: nro, nitCi: d.nit_ci ?? null, nombreCliente: d.nombre_cliente ?? null, nroDocumento: d.nro_documento ?? null, glosa: d.glosa ?? null,
      importe: String(importe), descuento: String(descuento), total: String(total), tipoCambio: String(tipoCambio),
      formaPago: d.forma_pago ?? null, ofertaValida: d.oferta_valida ?? null, disposicionEntrega: d.disposicion_entrega ?? null, lugarEntrega: d.lugar_entrega ?? null,
      estado: "VIGENTE", idUsuario, sucursalId: await sucursalActual(),
    }).returning();
    await tx.insert(detalleCotizaciones).values(items.map((a) => ({
      idCotizacion: c.id, idProducto: a.idProducto, cantidad: a.cantidad, precioUnitario: String(a.precio), subTotal: String(a.subTotal),
    })));
    return { id: c.id, nro_cotizacion: nro, total, items: items.length };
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
  // Existencia actual con la misma regla del POS: el menor entre stock y lotes de la sucursal
  const suc = await sucursalActual();
  const existencia = sql<number>`GREATEST(0, LEAST(
    COALESCE((SELECT SUM(st.cantidad_disponible) FROM stock st WHERE st.id_producto = detalle_cotizaciones.id_producto AND st.sucursal_id = ${suc}), 0),
    COALESCE((SELECT SUM(lm.cantidad_actual) FROM lotes_medicamentos lm WHERE lm.id_producto = detalle_cotizaciones.id_producto AND lm.sucursal_id = ${suc} AND lm.cantidad_actual > 0), 0)))::int`;
  const det = await db.select({ d: detalleCotizaciones, existencia, nombre: productos.nombreComercial, codigo: productos.codigo, barras: productos.codBarras, um: unidadMedida.nombre })
    .from(detalleCotizaciones).leftJoin(productos, eq(productos.id, detalleCotizaciones.idProducto)).leftJoin(unidadMedida, eq(unidadMedida.id, productos.idUnidadMedida))
    .where(eq(detalleCotizaciones.idCotizacion, id)).orderBy(detalleCotizaciones.id);
  return {
    ...api(c),
    detalles: det.map(({ d, existencia, nombre, codigo, barras, um }) => ({
      existencia,
      id: d.id, id_cotizacion: d.idCotizacion, id_producto: d.idProducto, cantidad: d.cantidad, precio_unitario: d.precioUnitario, sub_total: d.subTotal,
      nombre_producto: nombre ?? "", unidad_medida: um ?? "", codigo: codigo || barras || "",
    })),
  };
}
