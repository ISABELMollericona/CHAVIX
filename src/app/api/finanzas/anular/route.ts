import { sql } from "drizzle-orm";
import { db } from "@/db";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err } from "@/lib/finanzas/http";

// Se anula (no se borra): deja de sumar en totales y flujo de caja. Para corregir, se vuelve a registrar.
const TABLAS = { cobro: "cobros_ingresos", pago: "pagos_compras", movimiento: "flujo_caja_movimientos" } as const;

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "editar", async ({ usuario }) => {
    const tabla = TABLAS[String(b.tipo) as keyof typeof TABLAS], id = Number(b.id);
    if (!tabla || !Number.isInteger(id)) return err("Datos inválidos", 422, "error");
    const r = await db.execute(sql`UPDATE ${sql.raw(tabla)} SET estado = 'ANULADO', updated_at = now() WHERE id = ${id} AND estado <> 'ANULADO' RETURNING id`);
    if (!r.rows.length) return err("El registro no existe o ya está anulado", 422, "error");
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla, registroId: id, accion: "ANULAR", despues: { estado: "ANULADO" }, req });
    return json({ success: true });
  });
}
