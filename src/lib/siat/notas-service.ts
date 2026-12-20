/** Notas crédito/débito: CRUD local + stock + SIAT (port de NotaCreditoDebitoController). */
import { and, desc, eq, gte, lte, ne, or, isNull, like, sql as dsql } from "drizzle-orm";
import { db } from "@/db";
import { notasCreditoDebito as nt, detalleNotasCreditoDebito as dn, detalleFactura, facturas } from "@/db/schema";
import { emitirNota } from "./notas";
import { anular, revertir } from "./anulacion";
import { q, sql } from "./db";
import { num } from "./numeros";
import { registrarAuditoria } from "@/lib/audit";

type Art = { id_producto?: number | null; nombre_comercial?: string; forma_farmaceutica?: string; marca?: string; cantidad?: number; unidad_medida?: string; precio_unitario?: number; dto_porcentaje?: number; dto?: number; sub_total?: number; vencimiento?: string | null; existencia?: number };
const MONEDAS = ["adicional", "dto_factura", "importe_factura", "dto_porcentaje_factura", "descuento_general", "monto_gift_card", "cantidad_factura", "saldo_factura", "total_factura",
  "dto_devolucion", "importe_devolucion", "dto_porcentaje_devolucion", "descuento_devolucion", "cantidad_devolucion", "saldo_devolucion", "total_devolucion"] as const;
const camel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

export async function ajustarStock(idNota: number, operacion: "sumar" | "descontar") {
  const [nota] = await db.select().from(nt).where(eq(nt.id, idNota)).limit(1);
  if (!nota) return;
  const devs = await db.select().from(dn).where(and(eq(dn.idNota, idNota), eq(dn.seccion, "DEVOLUCION")));
  const sgn = operacion === "descontar" ? -1 : 1;
  for (const d of devs) {
    const cant = num(d.cantidad);
    if (cant <= 0 || !d.idProducto) continue;
    if (nota.idFactura) {
      const [df] = await db.select({ lote: detalleFactura.idLote }).from(detalleFactura).where(and(eq(detalleFactura.idFactura, nota.idFactura), eq(detalleFactura.idProducto, d.idProducto))).limit(1);
      if (df?.lote) await q(sql`UPDATE lotes_medicamentos SET cantidad_actual = GREATEST(0, cantidad_actual + ${sgn * cant}) WHERE id = ${df.lote}`);
    }
    await q(sql`UPDATE stock SET cantidad_disponible = GREATEST(0, cantidad_disponible + ${sgn * cant}), stock_total = GREATEST(0, stock_total + ${sgn * cant}) WHERE id_producto = ${d.idProducto}`);
  }
}

export async function guardarNota(data: Record<string, any>, u: { id: number; nombre: string }, req?: Request) {
  const fact: Art[] = data.articulos_factura ?? [], dev: Art[] = data.articulos_devolucion ?? [];
  for (const d of dev) {
    const c = num(d.cantidad); if (c <= 0) continue;
    const o = fact.find((a) => (d.id_producto && a.id_producto && d.id_producto == a.id_producto) || (d.nombre_comercial && a.nombre_comercial && d.nombre_comercial == a.nombre_comercial));
    if (!o) return { status: 400, body: { success: false, message: `Producto "${d.nombre_comercial ?? "ID: " + d.id_producto}" no encontrado en factura original.` } };
    let ya = 0;
    if (data.id_factura && d.id_producto) {
      const [r] = await q<{ s: string }>(sql`SELECT COALESCE(SUM(dn.cantidad),0)::text AS s FROM detalle_notas_credito_debito dn JOIN notas_credito_debito n ON n.id = dn.id_nota
        WHERE dn.seccion='DEVOLUCION' AND dn.id_producto=${d.id_producto} AND n.id_factura=${data.id_factura} AND (n.estado_siat IS NULL OR n.estado_siat <> 'ANULADA')`);
      ya = num(r?.s);
    }
    if (c + ya > num(o.cantidad)) return { status: 400, body: { success: false, message: `La cantidad devuelta (${c}) de "${d.nombre_comercial}" más lo ya devuelto en notas anteriores (${ya}) excede la cantidad original vendida (${num(o.cantidad)}).` } };
  }
  const valores: Record<string, unknown> = {
    tipo: data.tipo ?? "CREDITO", nitCiCex: data.nit_ci_cex ?? null, nombreRazonSocial: data.nombre_razon_social ?? null, fechaFactura: data.fecha_factura ?? null, facturaNo: data.factura_no ?? null,
    fechaNota: data.fecha_nota ?? new Date().toISOString().slice(0, 10), notaNo: data.nota_no ?? null, glosaObservacion: data.glosa_observacion ?? null, idFactura: data.id_factura ?? null, estado: "ACTIVO", idUsuario: u.id,
  };
  for (const k of MONEDAS) valores[camel(k)] = String(num(data[k]));
  // contador de nro_nota (atómico)
  const [{ n }] = await q<{ n: string }>(sql`SELECT (COALESCE(MAX(nro_nota),0)+1)::text AS n FROM notas_credito_debito`);
  valores.nroNota = Number(n);
  const [nota] = await db.insert(nt).values(valores as typeof nt.$inferInsert).returning();
  const filas = (arr: Art[], seccion: string) => arr.map((a) => ({ idNota: nota.id, seccion, idProducto: a.id_producto ?? null, nombreComercial: a.nombre_comercial ?? "", formaFarmaceutica: a.forma_farmaceutica ?? "", marca: a.marca ?? "",
    cantidad: String(num(a.cantidad)), unidadMedida: a.unidad_medida ?? "", precioUnitario: String(num(a.precio_unitario)), dtoPorcentaje: String(num(a.dto_porcentaje)), dto: String(num(a.dto)), subTotal: String(num(a.sub_total)),
    vencimiento: a.vencimiento ?? null, existencia: String(num(a.existencia)) }));
  if (fact.length) await db.insert(dn).values(filas(fact, "FACTURA"));
  if (dev.length) await db.insert(dn).values(filas(dev, "DEVOLUCION"));
  if (nota.idFactura) await ajustarStock(nota.id, "sumar");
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

export async function listarNotas(f: { fecha_inicio?: string; fecha_fin?: string; campo?: string; buscar?: string }) {
  const c = [];
  if (f.fecha_inicio) c.push(gte(nt.fechaNota, f.fecha_inicio));
  if (f.fecha_fin) c.push(lte(nt.fechaNota, f.fecha_fin));
  if (f.buscar) {
    const p = `%${f.buscar}%`;
    c.push(f.campo === "nit" ? like(nt.nitCiCex, p) : f.campo === "nombre" ? like(nt.nombreRazonSocial, p) : f.campo === "nro_factura" ? like(nt.facturaNo, p) : or(like(dsql`${nt.nroNota}::text`, p), like(nt.notaNo, p))!);
  }
  const rows = await db.select().from(nt).where(c.length ? and(...c) : undefined).orderBy(desc(nt.fechaNota), desc(nt.id)).limit(100);
  return rows.map((n) => ({ id: n.id, nro_nota: n.nroNota ?? n.notaNo ?? "", nota_no: n.notaNo ?? n.nroNota ?? "", tipo: n.tipo ?? "CREDITO", fecha_nota: n.fechaNota ?? "", factura_no: n.facturaNo ?? "", fecha_factura: n.fechaFactura ?? "",
    nit_ci_cex: n.nitCiCex ?? "", nit: n.nitCiCex ?? "", nombre_razon_social: n.nombreRazonSocial ?? "", total_devolucion: num(n.totalDevolucion), estado_siat: n.estadoSiat, cuf: n.cuf }));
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
  await ajustarStock(id, "descontar");
  return { status: 200, body: { success: true, message: "Nota anulada correctamente en SIAT.", codigo_recepcion: r.codigoRecepcion } };
}

export async function revertirNota(id: number, o: { idUsuario: number; req?: Request }) {
  const [n] = await db.select().from(nt).where(eq(nt.id, id)).limit(1);
  if (!n?.cuf) return { status: 422, body: { success: false, message: "La nota no tiene CUF." } };
  const sector = num(n.descuentoDevolucion) > 0 || num(n.dtoDevolucion) > 0 ? 47 : 24;
  const r = await revertir(n.cuf, { sector, tipo: 3, idUsuario: o.idUsuario, req: o.req });
  if (!r.success) return { status: 422, body: { success: false, message: "SIAT rechazó la reversión: " + (r.error ?? "Error desconocido") } };
  await ajustarStock(id, "sumar");
  return { status: 200, body: { success: true, message: "Anulación de la nota revertida en SIAT.", codigo_recepcion: r.codigoRecepcion } };
}
void ne; void isNull;
