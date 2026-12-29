import { sql, eq, and, desc, gte, lte, count } from "drizzle-orm";
import { db } from "@/db";
import { dbTx, type Tx } from "@/db/tx";
import { devolucionesVentas, facturas, detalleFactura, productos, usuarios, clientes, notasCreditoDebito, detalleNotasCreditoDebito } from "@/db/schema";
import { devolucionTx } from "@/lib/inventario/stock";
import { lotesParaDevolver } from "./lotes-devolucion";
import { sincronizarAsientoNota } from "./efectos-factura";
import { metodoDevolucion } from "./reglas-anulacion";
import { VentaError, n, r2, siguienteContador, configValor } from "./comun";

type Rows<T> = { rows: T[] };

/** vendida − (pendientes por cantidad + autorizadas/finalizadas por cantidad_aprobada) − devuelto en notas de crédito manuales. */
export async function cantidadDisponibleDevolver(ex: Tx | typeof db, idFactura: number, idProducto: number, excluirId?: number): Promise<number> {
  const vend = (await ex.execute(sql`SELECT COALESCE(SUM(cantidad),0)::float AS s FROM detalle_factura WHERE id_factura = ${idFactura} AND id_producto = ${idProducto}`)) as unknown as Rows<{ s: number }>;
  const dev = (await ex.execute(sql`SELECT estado, cantidad, cantidad_aprobada FROM devoluciones_ventas WHERE id_factura = ${idFactura} AND id_producto = ${idProducto}
      AND estado IN ('PENDIENTE_AUTORIZACION','AUTORIZADA','FINALIZADA') AND (${excluirId ?? null}::int IS NULL OR id <> ${excluirId ?? null})`)) as unknown as Rows<{ estado: string; cantidad: number; cantidad_aprobada: number | null }>;
  const usada = dev.rows.reduce((a, d) => a + (d.estado === "PENDIENTE_AUTORIZACION" ? d.cantidad : (d.cantidad_aprobada ?? d.cantidad)), 0);
  const notas = (await ex.execute(sql`SELECT COALESCE(SUM(d.cantidad),0)::float AS s FROM detalle_notas_credito_debito d JOIN notas_credito_debito nt ON nt.id = d.id_nota
      WHERE d.seccion = 'DEVOLUCION' AND d.activo AND d.id_producto = ${idProducto} AND nt.id_factura = ${idFactura}
        AND (nt.estado IS NULL OR nt.estado <> 'GENERADA') AND (nt.estado_siat IS NULL OR nt.estado_siat <> 'ANULADA')`)) as unknown as Rows<{ s: number }>;
  return Math.max(0, Math.trunc(vend.rows[0].s) - usada - Math.round(notas.rows[0].s));
}

export async function listar(f: { estado?: string | null; fecha_inicio?: string | null; fecha_fin?: string | null; page?: number }) {
  const conds = [];
  if (f.estado) conds.push(eq(devolucionesVentas.estado, f.estado));
  if (f.fecha_inicio) conds.push(gte(sql`${devolucionesVentas.fechaDevolucion}::date`, sql`${f.fecha_inicio}::date`));
  if (f.fecha_fin) conds.push(lte(sql`${devolucionesVentas.fechaDevolucion}::date`, sql`${f.fecha_fin}::date`));
  const where = conds.length ? and(...conds) : undefined;
  const page = Math.max(1, f.page ?? 1), per = 50;
  const rows = await db.select({
    d: devolucionesVentas, numero_factura: facturas.numeroFactura, prod: productos.nombreComercial, cod: productos.codigo, reg: usuarios.nombre,
  }).from(devolucionesVentas)
    .leftJoin(facturas, eq(facturas.id, devolucionesVentas.idFactura)).leftJoin(productos, eq(productos.id, devolucionesVentas.idProducto))
    .leftJoin(usuarios, eq(usuarios.id, devolucionesVentas.idUsuarioRegistra))
    .where(where).orderBy(desc(devolucionesVentas.fechaDevolucion)).limit(per).offset((page - 1) * per);
  const [{ total }] = await db.select({ total: count() }).from(devolucionesVentas).where(where);
  const est = await db.select({ estado: devolucionesVentas.estado, c: count() }).from(devolucionesVentas).groupBy(devolucionesVentas.estado);
  const g = (e: string) => est.find((x) => x.estado === e)?.c ?? 0;
  return {
    data: rows.map(({ d, numero_factura, prod, cod, reg }) => ({
      ...d, id_factura: d.idFactura, id_producto: d.idProducto, cantidad_aprobada: d.cantidadAprobada, fecha_devolucion: d.fechaDevolucion,
      factura: { id: d.idFactura, numero_factura }, producto: { id: d.idProducto, Nombre_comercial: prod, codigo: cod }, usuario_registra: { nombre: reg },
    })),
    current_page: page, per_page: per, total, last_page: Math.max(1, Math.ceil(total / per)),
    estadisticas: { pendientes: g("PENDIENTE_AUTORIZACION"), autorizadas: g("AUTORIZADA"), finalizadas: g("FINALIZADA"), rechazadas: g("RECHAZADA") },
  };
}

async function facturaValida(idFactura: number) {
  const [f] = await db.select().from(facturas).where(eq(facturas.id, idFactura));
  if (!f) throw new VentaError("Factura no encontrada", 404);
  if ((f.estado ?? "").toUpperCase() === "ANULADA") throw new VentaError("No se puede devolver mercaderia de una factura anulada");
  return f;
}

export async function registrar(d: { id_factura: number; productos: { id_producto: number; cantidad: number; motivo: string }[]; observacion?: string }, idUsuario: number) {
  if (!d.id_factura || !Array.isArray(d.productos) || !d.productos.length) throw new VentaError("Datos de devolución incompletos.");
  for (const p of d.productos) if (!p.id_producto || !(Number.isInteger(p.cantidad) && p.cantidad >= 1) || !p.motivo || p.motivo.length > 255) throw new VentaError("Producto, cantidad (entera ≥ 1) y motivo (≤ 255) son obligatorios.");
  const f = await facturaValida(d.id_factura);
  const pedido = new Map<number, number>();
  for (const p of d.productos) pedido.set(p.id_producto, (pedido.get(p.id_producto) ?? 0) + p.cantidad);
  for (const [idp, cant] of pedido) {
    const max = await cantidadDisponibleDevolver(db, f.id, idp);
    if (cant > max) throw new VentaError(`La cantidad a devolver del producto ${idp} (${cant}) supera la cantidad disponible para devolver (${max})`, 422, "RETURN_QTY_EXCEEDED");
  }
  return db.insert(devolucionesVentas).values(d.productos.map((p) => ({
    idFactura: f.id, idProducto: p.id_producto, cantidad: p.cantidad, motivo: p.motivo, estado: "PENDIENTE_AUTORIZACION",
    observacion: d.observacion ?? "", idUsuarioRegistra: idUsuario, sucursalId: f.sucursalId ?? 1,
  }))).returning();
}

/** Devolución simple desde historial (un producto; `id_detalle` es el id de la línea, como lo entrega /api/facturas/[id]/detalle). */
export async function registrarSimple(d: { id_factura: number; id_detalle: number; cantidad: number; motivo: string; observaciones?: string }, idUsuario: number) {
  if (!d.id_factura || !d.id_detalle || !(Number.isInteger(d.cantidad) && d.cantidad >= 1) || !d.motivo || d.motivo.length > 255) throw new VentaError("Datos de devolución inválidos.");
  const f = await facturaValida(d.id_factura);
  const [det] = await db.select().from(detalleFactura).where(and(eq(detalleFactura.idFactura, f.id), eq(detalleFactura.id, d.id_detalle))).limit(1);
  if (!det) throw new VentaError("Detalle de factura no encontrado", 404);
  const max = await cantidadDisponibleDevolver(db, f.id, det.idProducto!);
  if (d.cantidad > n(det.cantidad) || d.cantidad > max) throw new VentaError(`Cantidad supera lo disponible para devolver (${Math.min(Math.trunc(n(det.cantidad)), max)})`, 422, "RETURN_QTY_EXCEEDED");
  const [r] = await db.insert(devolucionesVentas).values({ idFactura: f.id, idProducto: det.idProducto!, cantidad: d.cantidad, motivo: d.motivo, estado: "PENDIENTE_AUTORIZACION",
    observacion: d.observaciones ?? "", idUsuarioRegistra: idUsuario, sucursalId: f.sucursalId ?? 1 }).returning();
  return r;
}

/**
 * Autorizar: reclamo atómico de estado, nota de crédito local, ingreso de stock al lote original y cierre,
 * todo en una transacción (si algo falla, vuelve a PENDIENTE_AUTORIZACION).
 */
export async function autorizar(id: number, d: { cantidad_aprobada: number; observacion?: string; metodo_devolucion?: string }, u: { id: number; esAdmin: boolean }) {
  if (!(Number.isInteger(d.cantidad_aprobada) && d.cantidad_aprobada >= 1)) throw new VentaError("cantidad_aprobada debe ser un entero ≥ 1.");
  const r = await dbTx().transaction(async (tx) => {
    const [dev] = await tx.select().from(devolucionesVentas).where(eq(devolucionesVentas.id, id)).for("update");
    if (!dev) throw new VentaError("Devolución no encontrada", 404);
    if ((await configValor(tx, "devoluciones_separar_autorizacion", "0")) === "1" && dev.idUsuarioRegistra === u.id && !u.esAdmin)
      throw new VentaError("Quien registra la devolucion no puede autorizarla.", 403, "SEPARATION_OF_DUTIES");
    const [f] = await tx.select().from(facturas).where(eq(facturas.id, dev.idFactura)).for("update");
    if ((f?.estado ?? "").toUpperCase() === "ANULADA") throw new VentaError("La factura de origen esta anulada");
    const disp = await cantidadDisponibleDevolver(tx, dev.idFactura, dev.idProducto, dev.id);
    const tope = Math.min(dev.cantidad, disp);
    if (d.cantidad_aprobada > tope) throw new VentaError(`La cantidad aprobada supera la cantidad solicitada o la disponible para devolver (${tope})`, 422, "RETURN_QTY_EXCEEDED");
    if (dev.estado !== "PENDIENTE_AUTORIZACION") throw new VentaError(`La devolucion ya fue procesada (estado: ${dev.estado})`, 409, "ALREADY_PROCESSED");

    const [det] = await tx.select().from(detalleFactura).where(and(eq(detalleFactura.idFactura, dev.idFactura), eq(detalleFactura.idProducto, dev.idProducto))).limit(1);
    const [prod] = await tx.select().from(productos).where(eq(productos.id, dev.idProducto));
    let idNota: number | null = null;
    if (det) {
      // Se acredita lo realmente cobrado: con el descuento de la línea y el descuento global de la venta.
      const [c] = ((await tx.execute(sql`SELECT COALESCE(SUM(subtotal) FILTER (WHERE id_producto = ${dev.idProducto}),0)::float AS sub,
          COALESCE(SUM(cantidad) FILTER (WHERE id_producto = ${dev.idProducto}),0)::float AS cant, COALESCE(SUM(subtotal),0)::float AS total
          FROM detalle_factura WHERE id_factura = ${dev.idFactura}`)) as unknown as Rows<{ sub: number; cant: number; total: number }>).rows;
      const factor = c.total > 0 ? n(f?.total) / c.total : 1;
      const monto = r2((c.sub / c.cant) * factor * d.cantidad_aprobada);
      const [cli] = f?.idCliente ? await tx.select().from(clientes).where(eq(clientes.id, f.idCliente)) : [];
      const nro = await siguienteContador(tx, "contador_nro_nota", async () => n(((await tx.execute(sql`SELECT COALESCE(MAX(nro_nota),0) AS m FROM notas_credito_debito`)) as unknown as Rows<{ m: number }>).rows[0].m));
      const [nota] = await tx.insert(notasCreditoDebito).values({
        tipo: "CREDITO", nroNota: nro, nitCiCex: cli?.nitCi ?? null, nombreRazonSocial: cli?.nombre ?? null,
        fechaFactura: f?.fechaEmision ? f.fechaEmision.toISOString().slice(0, 10) : null, facturaNo: String(dev.idFactura),
        fechaNota: new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10), glosaObservacion: "Devolución: " + dev.motivo, idFactura: dev.idFactura,
        importeDevolucion: String(monto), totalDevolucion: String(monto), cantidadDevolucion: String(d.cantidad_aprobada), estado: "GENERADA", idUsuario: u.id, metodoDevolucion: metodoDevolucion(d.metodo_devolucion),
      }).returning({ id: notasCreditoDebito.id });
      await tx.insert(detalleNotasCreditoDebito).values({
        idNota: nota.id, seccion: "DEVOLUCION", idProducto: dev.idProducto, nombreComercial: prod?.nombreComercial ?? "",
        cantidad: String(d.cantidad_aprobada), precioUnitario: String(n(det.precioUnitario)), subTotal: String(monto),
      });
      idNota = nota.id;
    }
    // Stock: ingreso a los mismos lotes de los que salió la venta
    if (det) for (const p of await lotesParaDevolver(tx, dev.idFactura, dev.idProducto, d.cantidad_aprobada, det.idLote ?? null)) {
      await devolucionTx(tx, dev.idProducto, p.cantidad, {
        idUsuario: u.id, sucursalId: dev.sucursalId, idLote: p.idLote, subtipo: "DEVOLUCION", motivo: dev.motivo.slice(0, 50),
        documentoReferencia: "DEV-" + dev.id, observacion: "Devolución del cliente", costoUnitario: prod?.precioCompra ?? null,
      });
    }
    const ahora = new Date();
    await tx.update(devolucionesVentas).set({
      estado: "FINALIZADA", cantidadAprobada: d.cantidad_aprobada, idUsuarioAutoriza: u.id, fechaAutorizacion: ahora, fechaCompletacion: ahora,
      idNotaCredito: idNota, updatedAt: ahora,
    }).where(eq(devolucionesVentas.id, id));
    return { ...dev, estado: "FINALIZADA", cantidad_aprobada: d.cantidad_aprobada, id_nota_credito: idNota };
  });
  if (r.id_nota_credito) await sincronizarAsientoNota(r.id_nota_credito, u.id);
  return r;
}

export async function rechazar(id: number, motivo: string, idUsuario: number) {
  if (!motivo || motivo.length > 500) throw new VentaError("motivo_rechazo es obligatorio (≤ 500).");
  const [dev] = await db.select().from(devolucionesVentas).where(eq(devolucionesVentas.id, id));
  if (!dev) throw new VentaError("Devolución no encontrada", 404);
  const upd = await db.update(devolucionesVentas).set({ estado: "RECHAZADA", idUsuarioAutoriza: idUsuario, fechaAutorizacion: new Date(), updatedAt: new Date(),
    observacion: [dev.observacion, "Rechazo: " + motivo].filter(Boolean).join(" | ") })
    .where(and(eq(devolucionesVentas.id, id), eq(devolucionesVentas.estado, "PENDIENTE_AUTORIZACION"))).returning();
  if (!upd.length) throw new VentaError(`Solo se pueden rechazar devoluciones pendientes (estado actual: ${dev.estado})`, 409, "ALREADY_PROCESSED");
  return { antes: dev, despues: upd[0] };
}

export async function reporte(f: { fecha_inicio?: string | null; fecha_fin?: string | null }) {
  const conds = [];
  if (f.fecha_inicio) conds.push(gte(sql`${devolucionesVentas.fechaDevolucion}::date`, sql`${f.fecha_inicio}::date`));
  if (f.fecha_fin) conds.push(lte(sql`${devolucionesVentas.fechaDevolucion}::date`, sql`${f.fecha_fin}::date`));
  const rows = await db.select({ d: devolucionesVentas, pv: productos.precioVenta }).from(devolucionesVentas)
    .leftJoin(productos, eq(productos.id, devolucionesVentas.idProducto)).where(conds.length ? and(...conds) : undefined);
  const por: Record<string, number> = {};
  for (const { d } of rows) por[d.estado] = (por[d.estado] ?? 0) + 1;
  return {
    total: rows.length, por_estado: por, total_devoluciones: rows.length,
    total_cantidad: rows.reduce((a, r) => a + (r.d.cantidadAprobada ?? 0), 0),
    monto_total_creditos: rows.reduce((a, r) => a + (r.d.cantidadAprobada ?? 0) * n(r.pv), 0), devoluciones: rows.map((r) => r.d),
  };
}
