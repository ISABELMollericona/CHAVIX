import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err } from "@/lib/finanzas/http";
import { reconciliarPeriodo } from "@/lib/finanzas/conciliacion";

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas_conciliacion_bancaria", "editar", async ({ usuario }) => {
    if (!b.fecha_inicio || !b.fecha_fin) return err("fecha_inicio y fecha_fin son obligatorias", 422, "error");
    try {
      const resultado = await reconciliarPeriodo(String(b.fecha_inicio), String(b.fecha_fin));
      await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "conciliacion_bancaria", registroId: 0, accion: "UPDATE",
        despues: { operacion: "RECONCILIAR_PERIODO", desde: b.fecha_inicio, hasta: b.fecha_fin, conciliados: resultado.conciliados, pendientes: resultado.pendientes }, req });
      return json({ success: true, resultado });
    } catch (e) { return err(e instanceof Error ? e.message : "Error", 422, "error"); }
  });
}
