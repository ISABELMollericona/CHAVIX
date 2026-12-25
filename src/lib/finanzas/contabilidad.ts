import { eq, sql } from "drizzle-orm";
import type { Tx } from "@/db/tx";
import { planCuentas, libroDiario, detalleLibroDiario, configuraciones } from "@/db/schema";
import { r2 } from "./http";
import { CUENTA } from "./cuentas-contables";

/** Equivale a Contador::siguiente('contador_numero_asiento'): max(contador, mayor usado)+1 con candado. Debe ir en transacción. */
export async function siguienteNumeroAsiento(tx: Tx): Promise<number> {
  const clave = "contador_numero_asiento";
  await tx.insert(configuraciones).values({ clave, valor: "0", tipo: "numero", grupo: "sistema", descripcion: "Correlativo (último número usado)" }).onConflictDoNothing();
  const r = await tx.execute(sql`SELECT valor FROM configuraciones WHERE clave = ${clave} FOR UPDATE`);
  const act = Number((r.rows[0] as { valor?: string } | undefined)?.valor ?? 0);
  const m = await tx.execute(sql`SELECT COALESCE(MAX(numero_asiento),0) AS m FROM libro_diario`);
  const sig = Math.max(act, Number((m.rows[0] as { m: number }).m)) + 1;
  await tx.update(configuraciones).set({ valor: String(sig), updatedAt: new Date() }).where(eq(configuraciones.clave, clave));
  return sig;
}

/** Asiento automático de cobro/pago de CxC/CxP (la versión Laravel fallaba en silencio; aquí se crea de verdad). */
export const CUENTAS_COBRO_PAGO = {
  COBRO: { debito: CUENTA.CAJA, credito: CUENTA.CUENTAS_POR_COBRAR },
  PAGO: { debito: CUENTA.CUENTAS_POR_PAGAR, credito: CUENTA.CAJA },
} as const;

export async function crearAsientoCobroPago(tx: Tx, tipo: "COBRO" | "PAGO", monto: number, idUsuario: number | null, ref: string) {
  const c = CUENTAS_COBRO_PAGO[tipo];
  const [d] = await tx.select({ id: planCuentas.id }).from(planCuentas).where(eq(planCuentas.codigo, c.debito));
  const [h] = await tx.select({ id: planCuentas.id }).from(planCuentas).where(eq(planCuentas.codigo, c.credito));
  if (!d || !h) return null;
  const numero = await siguienteNumeroAsiento(tx);
  const [a] = await tx.insert(libroDiario).values({
    numeroAsiento: numero, fecha: new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10), glosa: `${tipo} automático`, tipoAsiento: "DIARIO",
    documentoReferencia: ref, totalDebe: String(r2(monto)), totalHaber: String(r2(monto)), estado: "APROBADO", idUsuario,
  }).returning({ id: libroDiario.id });
  await tx.insert(detalleLibroDiario).values([
    { idAsiento: a.id, idCuenta: d.id, debe: String(r2(monto)), haber: "0", glosaDetalle: `${tipo} automático` },
    { idAsiento: a.id, idCuenta: h.id, debe: "0", haber: String(r2(monto)), glosaDetalle: `${tipo} automático` },
  ]);
  return a.id;
}

/** Saldo (debe, haber, saldo según naturaleza) de una cuenta, asientos no anulados, rango opcional. */
export async function saldoCuenta(idCuenta: number, naturaleza: string, desde?: string, hasta?: string) {
  const { db } = await import("@/db");
  const r = await db.execute(sql`
    SELECT COALESCE(SUM(d.debe),0) AS debe, COALESCE(SUM(d.haber),0) AS haber
    FROM detalle_libro_diario d JOIN libro_diario a ON a.id = d.id_asiento
    WHERE d.id_cuenta = ${idCuenta} AND d.activo AND a.estado <> 'ANULADO'
      ${desde ? sql`AND a.fecha >= ${desde}` : sql``} ${hasta ? sql`AND a.fecha <= ${hasta}` : sql``}`);
  const debe = Number((r.rows[0] as { debe: string }).debe), haber = Number((r.rows[0] as { haber: string }).haber);
  return { debe, haber, saldo: naturaleza === "DEUDORA" ? debe - haber : haber - debe };
}
