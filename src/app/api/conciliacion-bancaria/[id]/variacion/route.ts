import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, n } from "@/lib/finanzas/http";
import { upsertConciliacion } from "@/lib/finanzas/conciliacion";

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas_conciliacion_bancaria", "editar", async ({ usuario }) => {
    if (!b.id_movimiento_banco || !b.observacion || !["DIFERENCIA_MONTO", "DIFERENCIA_FECHA", "COMISION", "RETENCION", "OTRO"].includes(String(b.tipo_variacion)))
      return err("Datos inválidos", 422, "error");
    await upsertConciliacion(Number(b.id_movimiento_banco), { estado: "VARIACION_PENDIENTE", diferencia: String(n(b.monto_diferencia)), observacionProblema: String(b.observacion), idUsuario: usuario.id });
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "conciliacion_bancaria", registroId: Number(b.id_movimiento_banco), accion: "UPDATE",
      despues: { operacion: "REGISTRAR_VARIACION", tipo: b.tipo_variacion, diferencia: b.monto_diferencia ?? 0 }, req });
    return json({ success: true });
  });
}
