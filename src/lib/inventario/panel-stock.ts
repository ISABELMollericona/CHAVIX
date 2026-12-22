// Acciones de los paneles de stock sin lote (InventarioController: actualizarLote, eliminarLote, apiDiagnosticoOrigen).
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "./acceso";
import { enTransaccion } from "./stock";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown): Row[] => (r as { rows: Row[] }).rows ?? (r as Row[]);
const n = (v: unknown) => Number(v ?? 0);
const cuenta = (l: Row) => n(l.cantidad_actual) > 0 && ["ACTIVO", "VENCIDO"].includes(l.estado);
type Tx = Parameters<Parameters<typeof enTransaccion>[0]>[0];
const lotesBloqueados = async (tx: Tx, idProducto: number, suc: number) =>
  rows(await tx.execute(sql`SELECT *, fecha_vencimiento::text AS fv FROM lotes_medicamentos WHERE id_producto=${idProducto} AND sucursal_id=${suc} FOR UPDATE`));

export async function actualizarLoteSinLote(idProducto: number, idLote: number, b: Record<string, unknown>, req: Request, suc = 1) {
  const u = await requerir("inventario_lotes", "editar");
  const numero = String(b.numero_lote ?? "").trim();
  const vence = String(b.fecha_vencimiento ?? "").slice(0, 10);
  const nueva = Number(b.cantidad);
  if (!numero || numero.length > 100) throw new HttpError(422, "El número de lote es obligatorio (máx. 100).");
  if (isNaN(Date.parse(vence))) throw new HttpError(422, "La fecha de vencimiento es obligatoria.");
  if (!/^\d+$/.test(String(b.cantidad ?? ""))) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 0.");
  if (b.costo_unitario && !(Number(b.costo_unitario) >= 0)) throw new HttpError(422, "El costo unitario no es válido.");
  const antes = await enTransaccion(async (tx) => {
    const lotes = await lotesBloqueados(tx, idProducto, suc);
    const lote = lotes.find((l) => l.id === idLote);
    if (!lote) throw new HttpError(404, "El lote no existe o no pertenece al producto.");
    if (lote.estado === "DESCARTADO") throw new HttpError(422, "El lote está descartado y no se puede editar.");
    if (lotes.some((l) => l.id !== idLote && l.numero_lote === numero)) throw new HttpError(422, `Ya existe otro lote «${numero}» en este producto.`);
    const [st] = rows(await tx.execute(sql`SELECT stock_total FROM stock WHERE id_producto=${idProducto} AND sucursal_id=${suc} FOR UPDATE`));
    const sinLote = n(st?.stock_total) - lotes.filter(cuenta).reduce((a, l) => a + n(l.cantidad_actual), 0);
    const disponible = Math.max(0, sinLote) + (cuenta(lote) ? n(lote.cantidad_actual) : 0);
    if (nueva > disponible) throw new HttpError(422, `La cantidad máxima para este lote es ${disponible} (lo que tiene más el stock sin lote).`);
    const estado = nueva === 0 ? "AGOTADO" : lote.estado === "AGOTADO" ? "ACTIVO" : lote.estado;
    await tx.execute(sql`UPDATE lotes_medicamentos SET numero_lote=${numero}, fecha_vencimiento=${vence}, fecha_fabricacion=${(b.fecha_fabricacion as string) || null},
      costo_unitario=${b.costo_unitario || lote.costo_unitario}, cantidad_actual=${nueva}, cantidad_recibida=${Math.max(n(lote.cantidad_recibida), nueva)}, estado=${estado}, updated_at=now() WHERE id=${idLote}`);
    return { numero_lote: lote.numero_lote, cantidad: lote.cantidad_actual, vence: lote.fv };
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "lotes_medicamentos", registroId: idLote, accion: "EDITAR_LOTE", antes, despues: { numero_lote: numero, cantidad: nueva, vence }, req });
  return { success: true, message: `Lote ${numero} actualizado.` };
}

/** Sus unidades vuelven a «sin lote»; si el lote tiene historial se conserva vacío como AGOTADO. */
export async function eliminarLoteSinLote(idProducto: number, idLote: number, req: Request, suc = 1) {
  const u = await requerir("inventario_lotes", "editar");
  const r = await enTransaccion(async (tx) => {
    const lote = (await lotesBloqueados(tx, idProducto, suc)).find((l) => l.id === idLote);
    if (!lote) throw new HttpError(404, "El lote no existe o no pertenece al producto.");
    const [{ hay }] = rows(await tx.execute(sql`SELECT (EXISTS(SELECT 1 FROM detalle_compras WHERE id_lote=${idLote}) OR EXISTS(SELECT 1 FROM detalle_factura WHERE id_lote=${idLote})
      OR EXISTS(SELECT 1 FROM detalle_movimiento WHERE id_lote=${idLote}) OR EXISTS(SELECT 1 FROM movimientos_inventario WHERE id_lote=${idLote})) AS hay`));
    if (hay) await tx.execute(sql`UPDATE lotes_medicamentos SET cantidad_actual=0, estado='AGOTADO', updated_at=now() WHERE id=${idLote}`);
    else {
      await tx.execute(sql`DELETE FROM stock_lote WHERE id_lote=${idLote}`);
      await tx.execute(sql`DELETE FROM lotes_medicamentos WHERE id=${idLote}`);
    }
    return { hay: !!hay, numero: lote.numero_lote, cantidad: lote.cantidad_actual };
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "lotes_medicamentos", registroId: idLote, accion: "ELIMINAR_LOTE", antes: r, req });
  return { success: true, con_historial: r.hay, message: r.hay ? `El lote ${r.numero} tiene historial: quedó vacío (AGOTADO) y sus ${r.cantidad} unidades volvieron a sin lote.` : `Lote ${r.numero} eliminado; sus ${r.cantidad} unidades volvieron a sin lote.` };
}

export async function diagnosticoOrigen(suc = 1) {
  await requerir("inventario_lotes", "ver");
  const resumen = rows(await db.execute(sql`SELECT tipo, motivo, count(*)::int AS total_movimientos, sum(cantidad)::int AS total_unidades FROM movimientos_inventario
    WHERE id_lote IS NULL AND sucursal_id=${suc} GROUP BY tipo, motivo ORDER BY total_movimientos DESC`));
  const detalle = rows(await db.execute(sql`SELECT m.id, m.tipo, m.motivo, m.cantidad, m.created_at::text AS created_at, p."Nombre_comercial", trim(concat(u.nombre, ' ', u.apellidos)) AS usuario
    FROM movimientos_inventario m LEFT JOIN productos p ON p.id=m.id_producto LEFT JOIN usuarios u ON u.id=m.id_usuario WHERE m.id_lote IS NULL AND m.sucursal_id=${suc} ORDER BY m.created_at DESC LIMIT 200`));
  return { resumen, detalle };
}
