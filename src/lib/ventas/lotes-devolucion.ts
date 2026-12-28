import { sql } from "drizzle-orm";
import type { Tx } from "@/db/tx";

export type Porcion = { idLote: number | null; cantidad: number };

/**
 * Reparte una devolución entre los lotes de los que salió la venta, en el orden en que salieron y
 * descontando lo que cada lote ya recuperó (devoluciones, notas y devoluciones de cliente).
 * detalle_factura solo guarda el primer lote de cada línea; los movimientos los guardan todos.
 * Si la venta no tiene movimientos (venta migrada), lo que falte va a `idLotePorDefecto`.
 */
export async function lotesParaDevolver(tx: Tx, idFactura: number, idProducto: number, cantidad: number, idLotePorDefecto: number | null): Promise<Porcion[]> {
  const { rows } = (await tx.execute(sql`
    WITH f AS (SELECT COALESCE(numero_factura, 'VENTA-' || id) AS numero, 'VENTA-' || id AS venta FROM facturas WHERE id = ${idFactura}),
    mov AS (
      SELECT d.id_lote, d.cantidad, d.id AS orden,
        CASE
          WHEN m.tipo = 'SALIDA' AND m.subtipo = 'Factura' AND m.documento_referencia IN (f.numero, f.venta) THEN 'vendido'
          WHEN m.documento_referencia IN (SELECT 'DEV-' || id FROM devoluciones_ventas WHERE id_factura = ${idFactura}
                 UNION ALL SELECT 'NOTA#' || id FROM notas_credito_debito WHERE id_factura = ${idFactura})
            OR (m.subtipo = 'DEVOLUCION_CLIENTE' AND m.documento_referencia IN (f.numero, f.venta)) THEN 'devuelto'
        END AS clase,
        CASE WHEN m.tipo = 'SALIDA' THEN -1 ELSE 1 END AS signo
      FROM movimientos_inventario m JOIN detalle_movimiento d ON d.id_movimiento = m.id CROSS JOIN f
      WHERE d.id_producto = ${idProducto}
    )
    SELECT id_lote,
      COALESCE(SUM(cantidad) FILTER (WHERE clase = 'vendido'), 0)::float AS vendido,
      COALESCE(SUM(cantidad * signo) FILTER (WHERE clase = 'devuelto'), 0)::float AS devuelto
    FROM mov WHERE clase IS NOT NULL
    GROUP BY id_lote ORDER BY MIN(orden) FILTER (WHERE clase = 'vendido')`)) as unknown as { rows: { id_lote: number | null; vendido: number; devuelto: number }[] };

  const porciones: Porcion[] = [];
  let falta = cantidad;
  for (const r of rows) {
    const tomar = Math.min(falta, Math.trunc(r.vendido - Math.max(0, r.devuelto)));
    if (tomar <= 0) continue;
    porciones.push({ idLote: r.id_lote, cantidad: tomar });
    falta -= tomar;
  }
  if (falta > 0) porciones.push({ idLote: idLotePorDefecto, cantidad: falta });
  return porciones;
}

/** Lo que una nota de crédito repuso en cada lote (para quitarlo de los mismos lotes al anularla). */
export async function lotesDeNota(tx: Tx, idNota: number, idProducto: number, cantidad: number, idLotePorDefecto: number | null): Promise<Porcion[]> {
  const { rows } = (await tx.execute(sql`
    SELECT d.id_lote, SUM(CASE WHEN m.tipo = 'SALIDA' THEN -d.cantidad ELSE d.cantidad END)::float AS neto
    FROM movimientos_inventario m JOIN detalle_movimiento d ON d.id_movimiento = m.id
    WHERE m.documento_referencia = ${`NOTA#${idNota}`} AND d.id_producto = ${idProducto}
    GROUP BY d.id_lote ORDER BY MIN(d.id)`)) as unknown as { rows: { id_lote: number | null; neto: number }[] };
  const porciones: Porcion[] = [];
  let falta = cantidad;
  for (const r of rows) {
    const tomar = Math.min(falta, Math.trunc(r.neto));
    if (tomar <= 0) continue;
    porciones.push({ idLote: r.id_lote, cantidad: tomar });
    falta -= tomar;
  }
  if (falta > 0) porciones.push({ idLote: idLotePorDefecto, cantidad: falta });
  return porciones;
}
