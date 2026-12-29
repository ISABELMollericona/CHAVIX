/** Notas crédito/débito: CRUD local + stock + SIAT (port de NotaCreditoDebitoController). */
import { and, desc, eq, gte, lte, ne, or, isNull, like, inArray, sql as dsql } from "drizzle-orm";
import { db } from "@/db";
import { notasCreditoDebito as nt, detalleNotasCreditoDebito as dn, detalleFactura, facturas, productos } from "@/db/schema";
import { dbTx, type Tx } from "@/db/tx";
import { ajusteTx, devolucionTx, StockException } from "@/lib/inventario/stock";
import { cantidadDisponibleDevolver } from "@/lib/ventas/devoluciones";
import { siguienteContador, VentaError } from "@/lib/ventas/comun";
import { lotesDeNota, lotesParaDevolver } from "@/lib/ventas/lotes-devolucion";
import { emitirNota } from "./notas";
import { anular, revertir } from "./anulacion";
import { sql } from "./db";
import { num } from "./numeros";
import { registrarAuditoria } from "@/lib/audit";
import { sincronizarAsientoNota, sincronizarStockFactura } from "@/lib/ventas/efectos-factura";
import { metodoDevolucion } from "@/lib/ventas/reglas-anulacion";

type Art = { id_producto?: number | null; nombre_comercial?: string; forma_farmaceutica?: string; marca?: string; cantidad?: number; unidad_medida?: string; precio_unitario?: number; dto_porcentaje?: number; dto?: number; sub_total?: number; vencimiento?: string | null; existencia?: number };
const MONEDAS = ["adicional", "dto_factura", "importe_factura", "dto_porcentaje_factura", "descuento_general", "monto_gift_card", "cantidad_factura", "saldo_factura", "total_factura",
  "dto_devolucion", "importe_devolucion", "dto_porcentaje_devolucion", "descuento_devolucion", "cantidad_devolucion", "saldo_devolucion", "total_devolucion"] as const;
const camel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

type Movido = { idProducto: number; cantidad: number };
type NotaStock = { id: number; idFactura: number; idUsuario: number };

/**
 * Mueve el stock de una nota ligada a una factura, solo en la sucursal de esa factura y por el punto único (stock.ts),
 * que deja el movimiento en el kardex. "sumar" repone al lote de la venta; "descontar" deshace esa reposición.
 */
async function moverStock(tx: Tx, nota: NotaStock, lineas: Movido[], operacion: "sumar" | "descontar") {
  const [f] = await tx.select({ suc: facturas.sucursalId }).from(facturas).where(eq(facturas.id, nota.idFactura));
  // mismo orden de bloqueo que ventas y compras: por id de producto
  for (const l of [...lineas].sort((a, b) => a.idProducto - b.idProducto)) {
    const [df] = await tx.select({ lote: detalleFactura.idLote }).from(detalleFactura)
      .where(and(eq(detalleFactura.idFactura, nota.idFactura), eq(detalleFactura.idProducto, l.idProducto))).orderBy(detalleFactura.id).limit(1);
    const base = { idUsuario: nota.idUsuario, sucursalId: f?.suc ?? 1, documentoReferencia: `NOTA#${nota.id}`, permitirInactivo: true };
    const porciones = operacion === "sumar"
      ? await lotesParaDevolver(tx, nota.idFactura, l.idProducto, l.cantidad, df?.lote ?? null)
      : await lotesDeNota(tx, nota.id, l.idProducto, l.cantidad, df?.lote ?? null);
    for (const p of porciones) {
      const o = { ...base, idLote: p.idLote };
      if (operacion === "sumar") {
        await devolucionTx(tx, l.idProducto, p.cantidad, { ...o, subtipo: "NOTA_CREDITO", motivo: "nota de crédito", observacion: "Devolución por nota de crédito" });
      } else {
        const motivo = "anulación de nota de crédito";
        try { await ajusteTx(tx, l.idProducto, -p.cantidad, motivo, o); }
        catch (e) {
          // el lote ya no alcanza (se volvió a vender): se descuenta del resto de la misma sucursal
          if (!(e instanceof StockException) || !o.idLote) throw e;
          await ajusteTx(tx, l.idProducto, -p.cantidad, motivo, { ...o, idLote: null });
        }
      }
    }
  }
}

/** Anulación / reversión de una nota ya emitida. Devuelve un aviso si el stock no pudo ajustarse (no se aplica nada). */
export async function ajustarStockNota(idNota: number, idUsuario: number, operacion: "sumar" | "descontar"): Promise<string | null> {
  try {
    await dbTx().transaction(async (tx) => {
      const [nota] = await tx.select().from(nt).where(eq(nt.id, idNota)).for("update");
      if (!nota?.idFactura) return;
      const devs = await tx.select().from(dn).where(and(eq(dn.idNota, idNota), eq(dn.seccion, "DEVOLUCION")));
      const lineas = devs.filter((d) => d.idProducto && num(d.cantidad) > 0).map((d) => ({ idProducto: d.idProducto!, cantidad: num(d.cantidad) }));
      await moverStock(tx, { id: idNota, idFactura: nota.idFactura, idUsuario }, lineas, operacion);
      // si la venta está anulada, su stock ya volvió entero: se compensa para no contarlo dos veces
      await sincronizarStockFactura(tx, nota.idFactura, idUsuario);
    });
    return null;
  } catch (e) {
    if (e instanceof StockException) return "El stock no se ajustó: " + e.message;
    throw e;
  }
}

/**
 * Cantidades a devolver contra lo que dice la BD (no lo que envía el navegador). Debe llamarse con la factura bloqueada,
 * para que dos notas simultáneas no consuman el mismo saldo. Completa `id_producto` en las líneas que solo traen nombre.
 */
async function validarDevolucion(tx: Tx, idFactura: number, dev: Art[]): Promise<Movido[]> {
  const vendidos = await tx.select({ id: detalleFactura.idProducto, nombre: productos.nombreComercial }).from(detalleFactura)
    .leftJoin(productos, eq(productos.id, detalleFactura.idProducto)).where(eq(detalleFactura.idFactura, idFactura));
  const pedido = new Map<number, { cantidad: number; nombre: string }>();
  for (const d of dev) {
    const c = num(d.cantidad); if (c <= 0) continue;
    const v = vendidos.find((x) => (d.id_producto ? x.id === Number(d.id_producto) : !!d.nombre_comercial && x.nombre === d.nombre_comercial));
    const nombre = v?.nombre ?? d.nombre_comercial ?? "ID: " + d.id_producto;
    if (!v?.id) throw new VentaError(`Producto "${nombre}" no encontrado en factura original.`, 400);
    if (!Number.isInteger(c)) throw new VentaError(`La cantidad devuelta de "${nombre}" debe ser un número entero.`, 400);
    d.id_producto = v.id;
    pedido.set(v.id, { cantidad: (pedido.get(v.id)?.cantidad ?? 0) + c, nombre });
  }
  for (const [id, p] of pedido) {
    const max = await cantidadDisponibleDevolver(tx, idFactura, id);
    if (p.cantidad > max) throw new VentaError(`La cantidad devuelta (${p.cantidad}) de "${p.nombre}" supera lo que queda por devolver de la factura (${max}).`, 400);
  }
  return [...pedido].map(([idProducto, p]) => ({ idProducto, cantidad: p.cantidad }));
}

const filasDetalle = (idNota: number, arr: Art[], seccion: string) => arr.map((a) => ({ idNota, seccion, idProducto: a.id_producto ?? null, nombreComercial: a.nombre_comercial ?? "", formaFarmaceutica: a.forma_farmaceutica ?? "", marca: a.marca ?? "",
  cantidad: String(num(a.cantidad)), unidadMedida: a.unidad_medida ?? "", precioUnitario: String(num(a.precio_unitario)), dtoPorcentaje: String(num(a.dto_porcentaje)), dto: String(num(a.dto)), subTotal: String(num(a.sub_total)),
  vencimiento: a.vencimiento || null, existencia: String(num(a.existencia)) }));

/** Mismos obligatorios que la pantalla (los marcados con *) y coherencia del descuento. */
function validarCabecera(data: Record<string, any>, dev: Art[]): string | null {
  const obligatorios = [["nit_ci_cex", "NIT/CI/CEX"], ["nombre_razon_social", "Nombre/Razón Social"], ["factura_no", "Número de Factura"], ["fecha_nota", "Fecha de Nota"]];
  for (const [k, etiqueta] of obligatorios) if (!String(data[k] ?? "").trim()) return `Falta el campo obligatorio: ${etiqueta}.`;
  if (!dev.some((d) => num(d.cantidad) > 0)) return "Debe especificar al menos una cantidad en los artículos de devolución.";
  const descuento = num(data.descuento_devolucion);
  if (descuento < 0 || descuento > num(data.importe_devolucion)) return "El descuento no puede ser negativo ni mayor que el importe de la devolución.";
  return null;
}

export async function guardarNota(data: Record<string, any>, u: { id: number; nombre: string }, req?: Request) {
  const fact: Art[] = data.articulos_factura ?? [], dev: Art[] = data.articulos_devolucion ?? [];
  const falta = validarCabecera(data, dev);
  if (falta) return { status: 400, body: { success: false, message: falta } };
  const idFactura = Number(data.id_factura) || null;
  // Sin factura ligada no se mueve stock: solo se comprueba la coherencia del documento.
  if (!idFactura) for (const d of dev) {
    const c = num(d.cantidad); if (c <= 0) continue;
    const o = fact.find((a) => (d.id_producto && a.id_producto && d.id_producto == a.id_producto) || (d.nombre_comercial && a.nombre_comercial && d.nombre_comercial == a.nombre_comercial));
    if (!o) return { status: 400, body: { success: false, message: `Producto "${d.nombre_comercial ?? "ID: " + d.id_producto}" no encontrado en factura original.` } };
    if (c > num(o.cantidad)) return { status: 400, body: { success: false, message: `La cantidad devuelta (${c}) de "${d.nombre_comercial}" excede la cantidad original (${num(o.cantidad)}).` } };
  }
  const valores: Record<string, unknown> = {
    tipo: data.tipo ?? "CREDITO", nitCiCex: data.nit_ci_cex ?? null, nombreRazonSocial: data.nombre_razon_social ?? null, fechaFactura: data.fecha_factura || null, facturaNo: data.factura_no ?? null,
    fechaNota: data.fecha_nota ?? new Date().toISOString().slice(0, 10), notaNo: data.nota_no || null, glosaObservacion: data.glosa_observacion || null, idFactura, estado: "ACTIVO", idUsuario: u.id, metodoDevolucion: metodoDevolucion(data.metodo_devolucion),
  };
  for (const k of MONEDAS) valores[camel(k)] = String(num(data[k]));
  // Factura bloqueada, saldo, numeración, documento y stock: todo en una transacción.
  let nota: typeof nt.$inferSelect;
  try {
    nota = await dbTx().transaction(async (tx) => {
      let lineas: Movido[] = [];
      if (idFactura) {
        const [f] = await tx.select({ estado: facturas.estado }).from(facturas).where(eq(facturas.id, idFactura)).for("update");
        if (!f) throw new VentaError("La factura original no existe.", 404);
        if ((f.estado ?? "").toUpperCase() === "ANULADA") throw new VentaError("La factura de origen está anulada.");
        lineas = await validarDevolucion(tx, idFactura, dev);
      }
      // mismo contador que las devoluciones, para que nro_nota no se repita
      valores.nroNota = await siguienteContador(tx, "contador_nro_nota", async () =>
        num(((await tx.execute(sql`SELECT COALESCE(MAX(nro_nota),0) AS m FROM notas_credito_debito`)) as unknown as { rows: { m: number }[] }).rows[0].m));
      const [creada] = await tx.insert(nt).values(valores as typeof nt.$inferInsert).returning();
      if (fact.length) await tx.insert(dn).values(filasDetalle(creada.id, fact, "FACTURA"));
      if (dev.length) await tx.insert(dn).values(filasDetalle(creada.id, dev, "DEVOLUCION"));
      if (idFactura) await moverStock(tx, { id: creada.id, idFactura, idUsuario: u.id }, lineas, "sumar");
      return creada;
    });
  } catch (e) {
    if (e instanceof VentaError || e instanceof StockException) return { status: e.status, body: { success: false, message: e.message } };
    throw e;
  }
  await sincronizarAsientoNota(nota.id, u.id);
  await registrarAuditoria({ idUsuario: u.id, modulo: "ventas_notacredito_debito", tabla: "notas_credito_debito", registroId: nota.id, accion: "CREAR", despues: { nro_nota: nota.nroNota, tipo: nota.tipo, total: nota.totalDevolucion }, req });
  let siatWarning: string | null = null, siatEnviado = false, res: Awaited<ReturnType<typeof emitirNota>> | null = null;
  try {
    const [f] = nota.idFactura ? await db.select({ cuf: facturas.cuf }).from(facturas).where(eq(facturas.id, nota.idFactura)).limit(1) : [];
    if (nota.idFactura && f?.cuf) { siatEnviado = true; res = await emitirNota(nota.id, { idUsuario: u.id, usuarioNombre: u.nombre, req }); if (!res.success) siatWarning = res.error ?? "SIAT rechazó la emisión"; }
  } catch (e) { siatWarning = "Error enviando a SIAT: " + (e as Error).message; }
  const [fresh] = await db.select().from(nt).where(eq(nt.id, nota.id)).limit(1);
  return { status: 200, body: { success: true, nota_id: nota.id, nro_nota: nota.nroNota, message: "Nota registrada correctamente.", siat_enviado: siatEnviado, siat_ok: siatEnviado && !siatWarning, siat_warning: siatWarning,
    cuf: fresh.cuf, estado_siat: fresh.estadoSiat, siat_data: res && res.success ? res : null } };
}

/**
 * Edición de una nota guardada: deshace su reposición de stock, reemplaza las líneas y vuelve a reponer, todo en una
 * transacción. Una nota que el SIN ya tiene no se edita (el documento fiscal quedaría distinto del registrado).
 */
export async function actualizarNota(numero: string, data: Record<string, any>, u: { id: number }, req?: Request) {
  const fact: Art[] = data.articulos_factura ?? [], dev: Art[] = data.articulos_devolucion ?? [];
  const n = /^\d{1,9}$/.test(numero) ? Number(numero) : null;
  let [actual] = n === null ? [] : await db.select().from(nt).where(eq(nt.nroNota, n)).limit(1);
  if (!actual) [actual] = await db.select().from(nt).where(eq(nt.notaNo, numero)).limit(1);
  if (!actual) return { status: 404, body: { success: false, message: "Nota no encontrada" } };
  const falta = validarCabecera(data, dev);
  if (falta) return { status: 400, body: { success: false, message: falta } };
  try {
    await dbTx().transaction(async (tx) => {
      // mismo orden de bloqueo que al guardar: primero la factura, después la nota
      if (actual.idFactura) {
        const [f] = await tx.select({ estado: facturas.estado }).from(facturas).where(eq(facturas.id, actual.idFactura)).for("update");
        if ((f?.estado ?? "").toUpperCase() === "ANULADA") throw new VentaError("La factura de origen está anulada.");
      }
      const [nota] = await tx.select().from(nt).where(eq(nt.id, actual.id)).for("update");
      if (nota.cuf && (nota.estadoSiat ?? "").toUpperCase() !== "RECHAZADA")
        throw new VentaError("La nota ya fue enviada al SIAT y no se puede modificar. Anúlela y registre una nueva.");
      if (data.id_factura && nota.idFactura && Number(data.id_factura) !== nota.idFactura) throw new VentaError("No se puede cambiar la factura de una nota ya guardada.");
      if (nota.idFactura && dev.length) {
        const antiguas = (await tx.select().from(dn).where(and(eq(dn.idNota, nota.id), eq(dn.seccion, "DEVOLUCION"))))
          .filter((d) => d.idProducto && num(d.cantidad) > 0).map((d) => ({ idProducto: d.idProducto!, cantidad: num(d.cantidad) }));
        const stock = { id: nota.id, idFactura: nota.idFactura, idUsuario: u.id };
        await moverStock(tx, stock, antiguas, "descontar");
        await tx.update(dn).set({ activo: false, seccion: "DEVOL_INACTIVA", updatedAt: new Date() }).where(and(eq(dn.idNota, nota.id), eq(dn.seccion, "DEVOLUCION")));
        const lineas = await validarDevolucion(tx, nota.idFactura, dev);
        await tx.insert(dn).values(filasDetalle(nota.id, dev, "DEVOLUCION"));
        await moverStock(tx, stock, lineas, "sumar");
      } else if (dev.length) {
        for (const d of dev) {
          const o = fact.find((x) => (d.id_producto && d.id_producto == x.id_producto) || (d.nombre_comercial && d.nombre_comercial == x.nombre_comercial));
          if (!o || num(d.cantidad) > num(o.cantidad)) throw new VentaError(`La cantidad devuelta de "${d.nombre_comercial}" no coincide con la factura original.`, 400);
        }
        await tx.update(dn).set({ activo: false, seccion: "DEVOL_INACTIVA", updatedAt: new Date() }).where(and(eq(dn.idNota, nota.id), eq(dn.seccion, "DEVOLUCION")));
        await tx.insert(dn).values(filasDetalle(nota.id, dev, "DEVOLUCION"));
      }
      if (fact.length) {
        await tx.update(dn).set({ activo: false, seccion: "FACT_INACTIVA", updatedAt: new Date() }).where(and(eq(dn.idNota, nota.id), eq(dn.seccion, "FACTURA")));
        await tx.insert(dn).values(filasDetalle(nota.id, fact, "FACTURA"));
      }
      const cambios: Record<string, unknown> = { updatedAt: new Date() };
      for (const k of ["nit_ci_cex", "nombre_razon_social", "fecha_factura", "factura_no", "fecha_nota", "nota_no", "glosa_observacion"]) if (data[k] != null && data[k] !== "") cambios[camel(k)] = data[k];
      for (const k of ["importe_factura", "total_factura", "cantidad_factura", "importe_devolucion", "descuento_devolucion", "total_devolucion", "cantidad_devolucion"]) if (data[k] != null) cambios[camel(k)] = String(num(data[k]));
      if (data.metodo_devolucion) cambios.metodoDevolucion = metodoDevolucion(data.metodo_devolucion);
      // la fecha de factura es opcional: si llega vacía se borra
      if ("fecha_factura" in data && !data.fecha_factura) cambios.fechaFactura = null;
      await tx.update(nt).set(cambios).where(eq(nt.id, nota.id));
    });
  } catch (e) {
    if (e instanceof VentaError || e instanceof StockException) return { status: e.status, body: { success: false, message: e.message } };
    throw e;
  }
  await sincronizarAsientoNota(actual.id, u.id);
  await registrarAuditoria({ idUsuario: u.id, modulo: "ventas_notacredito_debito", tabla: "notas_credito_debito", registroId: actual.id, accion: "ACTUALIZAR",
    antes: { total: actual.totalDevolucion }, despues: { total: data.total_devolucion }, req });
  return { status: 200, body: { success: true, nota_id: actual.id, nro_nota: actual.nroNota, message: "Nota actualizada correctamente." } };
}

export async function listarNotas(f: { fecha_inicio?: string; fecha_fin?: string; campo?: string; buscar?: string }) {
  const c = [];
  if (f.fecha_inicio) c.push(gte(nt.fechaNota, f.fecha_inicio));
  if (f.fecha_fin) c.push(lte(nt.fechaNota, f.fecha_fin));
  if (f.buscar) {
    const p = `%${f.buscar}%`;
    c.push(f.campo === "nit" ? like(nt.nitCiCex, p) : f.campo === "nombre" ? dsql`${nt.nombreRazonSocial} ILIKE ${p}` : f.campo === "nro_factura" ? like(nt.facturaNo, p) : or(like(dsql`${nt.nroNota}::text`, p), like(nt.notaNo, p))!);
  }
  const rows = await db.select().from(nt).where(c.length ? and(...c) : undefined).orderBy(desc(nt.fechaNota), desc(nt.id)).limit(100);
  // Notas antiguas sin total_factura guardado: se toma el de la factura de origen.
  const ids = rows.filter((n) => !num(n.totalFactura) && n.idFactura).map((n) => n.idFactura as number);
  const totales = new Map(ids.length ? (await db.select({ id: facturas.id, total: facturas.total }).from(facturas).where(inArray(facturas.id, ids))).map((f) => [f.id, num(f.total)] as const) : []);
  return rows.map((n) => ({ id: n.id, nro_nota: n.nroNota ?? n.notaNo ?? "", nota_no: n.notaNo ?? n.nroNota ?? "", tipo: n.tipo ?? "CREDITO", fecha_nota: n.fechaNota ?? "", factura_no: n.facturaNo ?? "", fecha_factura: n.fechaFactura ?? "",
    nit_ci_cex: n.nitCiCex ?? "", nit: n.nitCiCex ?? "", nombre_razon_social: n.nombreRazonSocial ?? "", total_devolucion: num(n.totalDevolucion), estado_siat: n.estadoSiat, cuf: n.cuf,
    total_factura: num(n.totalFactura) || totales.get(n.idFactura ?? 0) || 0, estado: n.estado }));
}

export async function detalleNota(id: number) {
  const [n] = await db.select().from(nt).where(eq(nt.id, id)).limit(1);
  if (!n) return null;
  const d = await db.select().from(dn).where(eq(dn.idNota, id)).orderBy(dn.id);
  return { ...n, articulos_factura: d.filter((x) => x.seccion === "FACTURA"), articulos_devolucion: d.filter((x) => x.seccion === "DEVOLUCION") };
}

export async function anularNota(id: number, o: { motivo?: string; codigo_motivo?: number; idUsuario: number; req?: Request }) {
  const [n] = await db.select().from(nt).where(eq(nt.id, id)).limit(1);
  if (!n) return { status: 404, body: { success: false, message: "Nota no encontrada" } };
  if (!n.cuf) return { status: 422, body: { success: false, message: "La nota no tiene CUF — no fue emitida en SIAT." } };
  if (n.estadoSiat === "ANULADA") return { status: 422, body: { success: false, message: "La nota ya está anulada." } };
  const sector = num(n.descuentoDevolucion) > 0 || num(n.dtoDevolucion) > 0 ? 47 : 24;
  const r = await anular(n.cuf, { motivo: o.codigo_motivo ?? 1, sector, tipo: 3, descripcion: o.motivo, idUsuario: o.idUsuario, req: o.req });
  if (!r.success) return { status: 422, body: { success: false, message: "SIAT rechazó la anulación: " + (r.error ?? "Error desconocido") } };
  const aviso = await ajustarStockNota(id, o.idUsuario, "descontar");
  return { status: 200, body: { success: true, message: "Nota anulada correctamente en SIAT." + (aviso ? " " + aviso : ""), codigo_recepcion: r.codigoRecepcion } };
}

export async function revertirNota(id: number, o: { idUsuario: number; req?: Request }) {
  const [n] = await db.select().from(nt).where(eq(nt.id, id)).limit(1);
  if (!n?.cuf) return { status: 422, body: { success: false, message: "La nota no tiene CUF." } };
  const sector = num(n.descuentoDevolucion) > 0 || num(n.dtoDevolucion) > 0 ? 47 : 24;
  const r = await revertir(n.cuf, { sector, tipo: 3, idUsuario: o.idUsuario, req: o.req });
  if (!r.success) return { status: 422, body: { success: false, message: "SIAT rechazó la reversión: " + (r.error ?? "Error desconocido") } };
  const aviso = await ajustarStockNota(id, o.idUsuario, "sumar");
  return { status: 200, body: { success: true, message: "Anulación de la nota revertida en SIAT." + (aviso ? " " + aviso : ""), codigo_recepcion: r.codigoRecepcion } };
}
void ne; void isNull;
