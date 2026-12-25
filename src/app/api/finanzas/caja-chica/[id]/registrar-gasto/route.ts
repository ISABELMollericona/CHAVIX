import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cajaChica } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, n, sumarNota } from "@/lib/finanzas/http";

export const PUT = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  conAcceso("finanzas", "editar", async ({ usuario }) => {
    const id = Number((await ctx.params).id); const b = await cuerpo(req);
    if (n(b.monto_gasto) < 0.01) return err("Datos inválidos", 422, "error");
    const [c] = await db.select().from(cajaChica).where(eq(cajaChica.id, id));
    if (!c) return err("No encontrada", 404, "error");
    if (c.estado !== "APROBADO") return err("La caja chica no está aprobada", 400, "error");
    if (n(b.monto_gasto) > Number(c.montoFondo)) return err("El gasto excede el fondo asignado", 400, "error");
    const [u] = await db.update(cajaChica).set({ montoGasto: String(n(b.monto_gasto)), estado: "PAGADO", fechaPago: new Date(), observaciones: sumarNota(c.observaciones, "Gasto", b.observaciones), updatedAt: new Date() })
      .where(eq(cajaChica.id, id)).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "caja_chica", registroId: id, accion: "UPDATE",
      antes: { estado: "APROBADO" }, despues: { operacion: "REGISTRAR_GASTO_CAJA_CHICA", estado: "PAGADO", monto_gasto: b.monto_gasto }, req });
    return json({ success: true, cajaChica: u });
  });
