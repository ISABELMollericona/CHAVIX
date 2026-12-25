import { eq } from "drizzle-orm";
import { db } from "@/db";
import { libroDiario } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAccesoFb, json, err } from "@/lib/finanzas/http";

export const POST = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  conAccesoFb("contabilidad_librodiario", "aprobar", "editar", async ({ usuario }) => {
    const id = Number((await ctx.params).id);
    const [a] = await db.select().from(libroDiario).where(eq(libroDiario.id, id));
    if (!a) return err("Asiento no encontrado", 404);
    if (a.estado !== "BORRADOR") return err(a.estado === "APROBADO" ? "El asiento ya está aprobado" : "Solo se aprueban asientos en borrador", 422);
    await db.update(libroDiario).set({ estado: "APROBADO", updatedAt: new Date() }).where(eq(libroDiario.id, id));
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "libro_diario", registroId: id, accion: "UPDATE",
      antes: { estado: a.estado }, despues: { estado: "APROBADO", numero_asiento: a.numeroAsiento }, req });
    return json({ success: true, message: "Asiento aprobado correctamente" });
  });
