/** Stock, contabilidad y caja que acompañan a anulaciones y notas de crédito. Las reglas están en reglas-anulacion.ts. */
import { and, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { dbTx, type Tx } from "@/db/tx";
import { clientes, facturas, libroDiario, notasCreditoDebito } from "@/db/schema";
import { devolucionTx, salidaTx, StockException } from "@/lib/inventario/stock";
import { contabilizarNotaCredito } from "@/lib/finanzas/contabilidad-automatica";
import { ajustesDeStock, cambioDeAsiento, esDevolucionDeDinero, metodoDevolucion, type LineaStock } from "./reglas-anulacion";

/**
 * Deja el stock de una venta como corresponde a su estado (anulada o vigente), lote por lote y una sola vez.
 * Devuelve un aviso si algún lote no se pudo mover. Las ventas migradas sin movimientos no se tocan.
 */
export async function sincronizarStockFactura(tx: Tx, idFactura: number, idUsuario: number): Promise<string | null> {
  const filas = async <T>(q: SQL) => ((await tx.execute(q)) as unknown as { rows: T[] }).rows;
  const [f] = await filas<{ estado: string | null; numero_factura: string | null; sucursal_id: number | null }>(
    sql`SELECT estado, numero_factura, sucursal_id FROM facturas WHERE id = ${idFactura} FOR UPDATE`);
  if (!f) return null;
  const venta = `VENTA-${idFactura}`, numero = f.numero_factura ?? venta, anulacion = `ANULACION#${idFactura}`, reversion = `REVERSION#${idFactura}`;
  const lineas = await filas<LineaStock>(sql`
    WITH mov AS (
      SELECT d.id_producto, d.id_lote, d.cantidad, d.id AS orden, CASE WHEN m.tipo = 'SALIDA' THEN -1 ELSE 1 END AS signo,
        CASE
          WHEN m.tipo = 'SALIDA' AND m.subtipo = 'Factura' AND m.documento_referencia IN (${numero}, ${venta}) THEN 'vendido'
          WHEN m.documento_referencia IN (${anulacion}, ${reversion}) THEN 'anulado'
          WHEN m.documento_referencia IN (SELECT 'DEV-' || id FROM devoluciones_ventas WHERE id_factura = ${idFactura}
                 UNION ALL SELECT 'NOTA#' || id FROM notas_credito_debito WHERE id_factura = ${idFactura})
            OR (m.subtipo = 'DEVOLUCION_CLIENTE' AND m.documento_referencia IN (${numero}, ${venta})) THEN 'devuelto'
        END AS clase
      FROM movimientos_inventario m JOIN detalle_movimiento d ON d.id_movimiento = m.id
    )
    SELECT id_producto AS "idProducto", id_lote AS "idLote",
      COALESCE(SUM(cantidad) FILTER (WHERE clase = 'vendido'), 0)::float AS vendido,
      COALESCE(SUM(cantidad * signo) FILTER (WHERE clase = 'devuelto'), 0)::float AS devuelto,
      COALESCE(SUM(cantidad * signo) FILTER (WHERE clase = 'anulado'), 0)::float AS anulado
    FROM mov WHERE clase IS NOT NULL
    GROUP BY id_producto, id_lote ORDER BY id_producto, MIN(orden)`);

  const anulada = (f.estado ?? "").toUpperCase() === "ANULADA";
  const fallos: string[] = [];
  for (const a of ajustesDeStock(lineas, anulada)) {
    const base = { idUsuario, sucursalId: f.sucursal_id ?? 1, permitirInactivo: true };
    const mover = (idLote: number | null) => tx.transaction(async (sp) => {
      if (a.cantidad > 0) await devolucionTx(sp as Tx, a.idProducto, a.cantidad, { ...base, idLote, subtipo: "ANULACION_VENTA", motivo: "anulacion_venta", documentoReferencia: anulacion, observacion: `Anulación de ${numero}` });
      else await salidaTx(sp as Tx, a.idProducto, -a.cantidad, { ...base, idLote, venderVencidos: true, subtipo: "REVERSION_ANUL", motivo: "reversion_anulacion", documentoReferencia: reversion, observacion: `Reversión de anulación de ${numero}` });
    });
    try {
      try { await mover(a.idLote); }
      catch (e) {
        // al revertir, si el lote ya no alcanza (se volvió a vender) sale del resto de la misma sucursal
        if (!(e instanceof StockException) || a.cantidad > 0 || !a.idLote) throw e;
        await mover(null);
      }
    } catch (e) {
      if (!(e instanceof StockException)) throw e;
      fallos.push(`producto ${a.idProducto}: ${e.message}`);
    }
  }
  return fallos.length ? "El stock no se ajustó del todo (" + fallos.join("; ") + "). Corríjalo con un ajuste de inventario." : null;
}

/** Crea, anula o deja igual el asiento de una nota según si hoy es dinero devuelto. No lanza. */
export async function sincronizarAsientoNota(idNota: number, idUsuario?: number | null): Promise<void> {
  try {
    const [n] = await db.select().from(notasCreditoDebito).where(eq(notasCreditoDebito.id, idNota)).limit(1);
    if (!n) return;
    const [f] = n.idFactura ? await db.select({ estado: facturas.estado, suc: facturas.sucursalId, cliente: clientes.nombre }).from(facturas)
      .leftJoin(clientes, eq(clientes.id, facturas.idCliente)).where(eq(facturas.id, n.idFactura)).limit(1) : [];
    const total = Number(n.totalDevolucion ?? 0);
    const monto = esDevolucionDeDinero({ tipo: n.tipo, estado: n.estado, estadoSiat: n.estadoSiat, idFactura: n.idFactura, total }, f?.estado) ? total : 0;
    const vigente = and(eq(libroDiario.documentoReferencia, `NC-${idNota}`), eq(libroDiario.estado, "APROBADO"));
    const asientos = await db.select({ total: libroDiario.totalDebe }).from(libroDiario).where(vigente);
    const c = cambioDeAsiento(monto, asientos.map((a) => Number(a.total)));
    if (c.anular) await db.update(libroDiario).set({ estado: "ANULADO", updatedAt: new Date() }).where(vigente);
    if (c.crear) await contabilizarNotaCredito({ notaId: idNota, nroNota: n.nroNota ?? idNota, total: monto, metodo: metodoDevolucion(n.metodoDevolucion), cliente: f?.cliente ?? n.nombreRazonSocial, idUsuario, sucursalId: f?.suc });
  } catch (e) { console.error("No se pudo actualizar el asiento de la nota", idNota, e); }
}

/**
 * Después de anular una factura en el SIN o de revertir su anulación: stock y asientos de sus notas.
 * No lanza (el SIN ya aceptó): devuelve un aviso si algo quedó sin ajustar.
 */
export async function efectosDeAnulacion(idFactura: number, idUsuario?: number | null): Promise<string | null> {
  try {
    const aviso = await dbTx().transaction((tx) => sincronizarStockFactura(tx, idFactura, idUsuario ?? 0));
    const notas = await db.select({ id: notasCreditoDebito.id }).from(notasCreditoDebito).where(eq(notasCreditoDebito.idFactura, idFactura));
    for (const n of notas) await sincronizarAsientoNota(n.id, idUsuario);
    return aviso;
  } catch (e) {
    console.error("Efectos de anulación de la factura", idFactura, e);
    return "El stock no se ajustó: " + (e as Error).message;
  }
}

/** La misma regla que esDevolucionDeDinero, para SQL con `notas_credito_debito n` unida a `facturas f`. */
export const SQL_DEVOLUCION = sql.raw(`UPPER(COALESCE(NULLIF(n.tipo,''),'CREDITO')) = 'CREDITO' AND COALESCE(n.total_devolucion,0) > 0
  AND UPPER(COALESCE(n.estado,'')) NOT IN ('ANULADA','INACTIVO') AND UPPER(COALESCE(n.estado_siat,'')) <> 'ANULADA'
  AND UPPER(COALESCE(f.estado,'')) <> 'ANULADA'`);

/**
 * Dinero devuelto durante cada sesión de caja: notas que hizo ese cajero mientras la tuvo abierta
 * (aunque la venta sea de una sesión anterior), separado en efectivo y QR.
 */
export type Devuelto = { efectivo: number; qr: number; total: number };
export const SIN_DEVOLUCIONES: Devuelto = { efectivo: 0, qr: 0, total: 0 };
export async function devolucionesDeSesiones(ids: number[]): Promise<Map<number, Devuelto>> {
  if (!ids.length) return new Map();
  const r = (await db.execute(sql`SELECT s.id, SUM(n.total_devolucion)::float AS total,
      COALESCE(SUM(n.total_devolucion) FILTER (WHERE UPPER(COALESCE(n.metodo_devolucion,'')) = 'QR'), 0)::float AS qr
    FROM caja_sesiones s
    JOIN notas_credito_debito n ON n.id_usuario = s.id_usuario AND n.created_at >= s.fecha_apertura AND (s.fecha_cierre IS NULL OR n.created_at <= s.fecha_cierre)
    JOIN facturas f ON f.id = n.id_factura
    WHERE s.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) AND ${SQL_DEVOLUCION}
    GROUP BY s.id`)) as unknown as { rows: { id: number; total: number; qr: number }[] };
  const c = (v: number) => Math.round(Number(v) * 100) / 100;
  return new Map(r.rows.map((x) => [Number(x.id), { efectivo: c(x.total - x.qr), qr: c(x.qr), total: c(x.total) }]));
}
