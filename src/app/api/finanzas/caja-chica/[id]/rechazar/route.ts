import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cajaChica } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, conAccesoFb, cuerpo, json, err, sumarNota } from "@/lib/finanzas/http";

export const PUT = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  conAcceso("finanzas", "editar", () => conAccesoFb("finanzas", "aprobar", "editar", async ({ usuario }) => {
    const id = Number((await ctx.params).id); const b = await cuerpo(req);
    if (!String(b.observaciones ?? "").trim()) return err("Las observaciones son obligatorias", 422, "error");
    const [c] = await db.select().from(cajaChica).where(eq(cajaChica.id, id));
    if (!c) return err("No encontrada", 404, "error");
    if (c.estado !== "PENDIENTE") return err("La solicitud no está pendiente", 400, "error");
    const [u] = await db.update(cajaChica).set({ estado: "RECHAZADO", observaciones: sumarNota(c.observaciones, "Rechazo", b.observaciones), updatedAt: new Date() }).where(eq(cajaChica.id, id)).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "caja_chica", registroId: id, accion: "UPDATE",
      antes: { estado: c.estado }, despues: { operacion: "RECHAZAR_CAJA_CHICA", estado: "RECHAZADO", monto_solicitado: c.montoFondo }, req });
    return json({ success: true, cajaChica: u });
  }));
