import { sql } from "drizzle-orm";
import { dbTx } from "@/db/tx";
import { devolucionTx } from "@/lib/inventario/stock";
import { revertirVenta } from "@/lib/finanzas/contabilidad-automatica";
import { auditar } from "@/lib/nucleo/auditar";
import { VentaError } from "./comun";

/** Sin CUF no hay nada que comunicar al SIAT: devuelve el stock a sus lotes, descuenta la caja abierta y borra el asiento. */
export async function anularSinSiat(id: number, motivo: string, idUsuario: number, req: Request) {
  await dbTx().transaction(async (tx) => {
    const filas = async <T>(q: ReturnType<typeof sql>) => ((await tx.execute(q)) as unknown as { rows: T[] }).rows;
    const [f] = await filas<{ estado: string; cuf: string | null; numero_factura: string | null; total: string; id_caja_sesion: number | null; sucursal_id: number | null }>(
      sql`SELECT estado, cuf, numero_factura, total, id_caja_sesion, sucursal_id FROM facturas WHERE id = ${id} FOR UPDATE`);
    if (!f) throw new VentaError("Factura no encontrada", 404);
    if (f.estado === "ANULADA") throw new VentaError("El documento ya está anulado", 422);
    if (f.cuf) throw new VentaError("La factura tiene CUF: se anula ante el SIAT", 422);
    if (f.estado !== "PENDIENTE_SIAT" && !String(f.numero_factura ?? "").startsWith("NV-"))
      throw new VentaError("Solo se anulan sin SIAT las notas de venta y las facturas pendientes", 422);
    const usos = await filas(sql`SELECT 1 FROM devoluciones_ventas WHERE id_factura = ${id} AND upper(COALESCE(estado,'')) NOT IN ('RECHAZADA','ANULADA')
      UNION ALL SELECT 1 FROM notas_credito_debito WHERE id_factura = ${id} AND upper(COALESCE(estado_siat,'')) <> 'ANULADA'`);
    if (usos.length) throw new VentaError("La venta tiene devoluciones o notas de crédito; anúlelas primero", 422);
    // Se devuelve exactamente lo que salió, lote por lote.
    const salidas = await filas<{ id_producto: number; id_lote: number | null; cantidad: number }>(sql`SELECT d.id_producto, d.id_lote, d.cantidad
      FROM movimientos_inventario m JOIN detalle_movimiento d ON d.id_movimiento = m.id
      WHERE m.tipo = 'SALIDA' AND m.subtipo = 'Factura' AND m.documento_referencia IN (${`VENTA-${id}`}, ${f.numero_factura ?? `VENTA-${id}`})
      ORDER BY d.id_producto, d.id_lote`);
    if (!salidas.length) throw new VentaError("Esta venta no tiene movimientos de stock registrados (venta migrada); no se puede anular automáticamente", 422);
    for (const s of salidas) {
      await devolucionTx(tx, Number(s.id_producto), Number(s.cantidad), { idUsuario, sucursalId: f.sucursal_id ?? 1, idLote: s.id_lote, permitirInactivo: true,
        subtipo: "ANULACION_VENTA", motivo: "anulacion_venta", documentoReferencia: `ANULACION#${id}`, observacion: motivo });
    }
    await tx.execute(sql`UPDATE facturas SET estado = 'ANULADA', motivo_anulacion = ${motivo}, fecha_anulacion = now(), id_usuario_anulacion = ${idUsuario}, updated_at = now() WHERE id = ${id}`);
    if (f.id_caja_sesion) await tx.execute(sql`UPDATE caja_sesiones SET total_ventas = total_ventas - ${f.total}, cantidad_ventas = cantidad_ventas - 1, updated_at = now()
      WHERE id = ${f.id_caja_sesion} AND estado = 'ABIERTA'`);
  });
  await revertirVenta(id);
  await auditar({ req, idUsuario, modulo: "ventas_facturacion", tabla: "facturas", registroId: id, operacion: "ANULAR_VENTA", accion: "UPDATE", despues: { motivo } });
  return { success: true, message: "Venta anulada. Stock repuesto." };
}
