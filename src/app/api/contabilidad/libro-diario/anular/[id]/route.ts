import { eq } from "drizzle-orm";
import { db } from "@/db";
import { libroDiario } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAccesoFb, json, err } from "@/lib/finanzas/http";

export const POST = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  conAccesoFb("contabilidad_librodiario", "anular", "editar", async ({ usuario }) => {
    const id = Number((await ctx.params).id);
    const [a] = await db.select().from(libroDiario).where(eq(libroDiario.id, id));
    if (!a) return err("Asiento no encontrado", 404);
    if (a.estado === "ANULADO") return err("El asiento ya está anulado", 422);
    await db.update(libroDiario).set({ estado: "ANULADO", updatedAt: new Date() }).where(eq(libroDiario.id, id));
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "libro_diario", registroId: id, accion: "UPDATE",
      antes: { estado: a.estado }, despues: { estado: "ANULADO", numero_asiento: a.numeroAsiento }, req });
    return json({ success: true, message: "Asiento anulado correctamente" });
  });
