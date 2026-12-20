import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { planCuentas, detalleLibroDiario } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, json, err } from "@/lib/finanzas/http";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  return conAcceso("contabilidad_plancuentas", "estado", async ({ usuario }) => {
    const [c] = await db.select().from(planCuentas).where(eq(planCuentas.id, id));
    if (!c) return err("Cuenta no encontrada", 404);
    const [h] = await db.select({ id: planCuentas.id }).from(planCuentas).where(eq(planCuentas.idPadre, id)).limit(1);
    if (h) return err("No se puede eliminar, tiene subcuentas asociadas", 422);
    const [m] = await db.select({ id: detalleLibroDiario.id }).from(detalleLibroDiario).where(eq(detalleLibroDiario.idCuenta, id)).limit(1);
    if (m) return err("No se puede eliminar, tiene movimientos contables", 422);
    const estado = c.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO";
    await db.update(planCuentas).set({ estado, updatedAt: new Date() }).where(eq(planCuentas.id, id));
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "plan_cuentas", registroId: id, accion: "UPDATE", antes: { estado: c.estado }, despues: { estado }, req });
    void sql;
    return json({ success: true, message: estado === "ACTIVO" ? "Cuenta activada correctamente" : "Cuenta desactivada correctamente", estado });
  });
}
