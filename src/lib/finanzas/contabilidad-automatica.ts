import { and, eq, inArray } from "drizzle-orm";
import { dbTx, type Tx } from "@/db/tx";
import { db } from "@/db";
import { planCuentas, libroDiario, detalleLibroDiario } from "@/db/schema";
import { CUENTA } from "./cuentas-contables";
import { siguienteNumeroAsiento } from "./contabilidad";

/** Equivale a ContabilidadAutomaticaService::calcularIVA (IVA incluido, 13%). */
export function calcularIVA(total: number) {
  const base = Math.round((total / 1.13) * 100) / 100;
  return { base, iva: Math.round((total - base) * 100) / 100, total };
}

type Linea = { codigo: string; debe: number; haber: number; glosa: string };
type Opts = { idUsuario?: number | null; sucursalId?: number | null; tx?: Tx };

/** Crea un asiento APROBADO. Devuelve el id o null si falta una cuenta o descuadra (igual que el original: no lanza). */
async function crearAsiento(glosa: string, ref: string, lineas: Linea[], o: Opts): Promise<number | null> {
  const debe = Math.round(lineas.reduce((s, l) => s + l.debe, 0) * 100) / 100, haber = Math.round(lineas.reduce((s, l) => s + l.haber, 0) * 100) / 100;
  if (debe !== haber) { console.error("ContabilidadAuto: Asiento descuadrado", ref); return null; }
  const ejecutar = async (tx: Tx) => {
    const cs = await tx.select({ id: planCuentas.id, codigo: planCuentas.codigo }).from(planCuentas)
      .where(and(inArray(planCuentas.codigo, [...new Set(lineas.map((l) => l.codigo))]), eq(planCuentas.estado, "ACTIVO")));
    const ids = new Map(cs.map((c) => [c.codigo, c.id]));
    for (const l of lineas) if (!ids.has(l.codigo)) { console.error(`ContabilidadAuto: Cuenta ${l.codigo} no encontrada`); return null; }
    const numero = await siguienteNumeroAsiento(tx);
    const [a] = await tx.insert(libroDiario).values({
      numeroAsiento: numero, fecha: new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10), glosa, tipoAsiento: "DIARIO", documentoReferencia: ref,
      totalDebe: String(debe), totalHaber: String(haber), estado: "APROBADO", idUsuario: o.idUsuario ?? null, ...(o.sucursalId ? { sucursalId: o.sucursalId } : {}),
    }).returning({ id: libroDiario.id });
    await tx.insert(detalleLibroDiario).values(lineas.map((l) => ({ idAsiento: a.id, idCuenta: ids.get(l.codigo)!, glosaDetalle: l.glosa, debe: String(l.debe), haber: String(l.haber) })));
    return a.id;
  };
  try { return o.tx ? await ejecutar(o.tx) : await dbTx().transaction(ejecutar); }
  catch (e) { console.error("ContabilidadAuto: Error creando asiento", e); return null; }
}

/**
 * Contabiliza una compra (ContabilidadAutomaticaService::contabilizarCompra).
 * DB Inventario (base) + DB Crédito fiscal (IVA) | CR Caja (contado) o Cuentas por pagar (crédito).
 * Llamar tras registrar la compra, p. ej.:
 *   await contabilizarCompra({ compraId, total: compra.totalPagar, proveedor: compra.razonSocial, formaPago: compra.formaPago, idUsuario })
 * Pasar `tx` para hacerlo dentro de la misma transacción. No lanza: devuelve null si no pudo.
 */
export async function contabilizarCompra(p: { compraId: number; total: number; proveedor?: string | null; formaPago?: string | null } & Opts) {
  if (!(p.total > 0)) return null;
  const v = calcularIVA(p.total); const fp = (p.formaPago ?? "CONTADO").toUpperCase();
  const credito = fp === "CREDITO" || fp === "CRÉDITO";
  return crearAsiento(`Compra #${p.compraId} - ${p.proveedor ?? "Proveedor"}`, `COMP-${p.compraId}`, [
    { codigo: CUENTA.INVENTARIO, debe: v.base, haber: 0, glosa: "Ingreso inventario" },
    { codigo: CUENTA.CREDITO_FISCAL, debe: v.iva, haber: 0, glosa: "IVA Crédito Fiscal" },
    { codigo: credito ? CUENTA.CUENTAS_POR_PAGAR : CUENTA.CAJA, debe: 0, haber: v.total, glosa: credito ? "Deuda con proveedor" : "Pago al contado" },
  ], p);
}

/** DB Caja | CR Ventas + CR Débito fiscal (contabilizarVenta). */
export async function contabilizarVenta(p: { facturaId: number; total: number; cliente?: string | null } & Opts) {
  if (!(p.total > 0)) return null;
  const v = calcularIVA(p.total);
  return crearAsiento(`Venta Factura #${p.facturaId} - ${p.cliente ?? "Consumidor Final"}`, `FACT-${p.facturaId}`, [
    { codigo: CUENTA.CAJA, debe: v.total, haber: 0, glosa: `Cobro Factura #${p.facturaId}` },
    { codigo: CUENTA.VENTAS, debe: 0, haber: v.base, glosa: "Ingreso por ventas" },
    { codigo: CUENTA.DEBITO_FISCAL, debe: 0, haber: v.iva, glosa: "IVA Débito Fiscal" },
  ], p);
}

/** DB Dev. ventas + DB Débito fiscal | CR Caja (contabilizarNotaCredito). */
export async function contabilizarNotaCredito(p: { notaId: number; nroNota: number; total: number; cliente?: string | null } & Opts) {
  if (!(p.total > 0)) return null;
  const v = calcularIVA(p.total);
  return crearAsiento(`Nota Crédito #${p.nroNota} - ${p.cliente ?? "Cliente"}`, `NC-${p.notaId}`, [
    { codigo: CUENTA.DEV_VENTAS, debe: v.base, haber: 0, glosa: `Devolución de venta NC #${p.nroNota}` },
    { codigo: CUENTA.DEBITO_FISCAL, debe: v.iva, haber: 0, glosa: "IVA nota crédito" },
    { codigo: CUENTA.CAJA, debe: 0, haber: v.total, glosa: `Devolución en efectivo NC #${p.nroNota}` },
  ], p);
}

/** DB Caja | CR Ventas + CR Débito fiscal (contabilizarNotaDebito). */
export async function contabilizarNotaDebito(p: { notaId: number; nroNota: number; total: number; cliente?: string | null } & Opts) {
  if (!(p.total > 0)) return null;
  const v = calcularIVA(p.total);
  return crearAsiento(`Nota Débito #${p.nroNota} - ${p.cliente ?? "Cliente"}`, `ND-${p.notaId}`, [
    { codigo: CUENTA.CAJA, debe: v.total, haber: 0, glosa: `Cobro cargo adicional ND #${p.nroNota}` },
    { codigo: CUENTA.VENTAS, debe: 0, haber: v.base, glosa: `Cargo adicional ND #${p.nroNota}` },
    { codigo: CUENTA.DEBITO_FISCAL, debe: 0, haber: v.iva, glosa: "IVA nota débito" },
  ], p);
}

/** Borra los asientos de una venta (revertirVenta: el original los elimina, no los anula). */
export async function revertirVenta(facturaId: number) {
  const as = await db.select({ id: libroDiario.id }).from(libroDiario).where(eq(libroDiario.documentoReferencia, `FACT-${facturaId}`));
  for (const a of as) await db.delete(libroDiario).where(eq(libroDiario.id, a.id)); // detalle cae en cascada
  return true;
}
