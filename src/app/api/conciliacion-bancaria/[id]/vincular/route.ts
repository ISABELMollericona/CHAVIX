import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err } from "@/lib/finanzas/http";
import { upsertConciliacion } from "@/lib/finanzas/conciliacion";

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas_conciliacion_bancaria", "editar", async ({ usuario }) => {
    if (!b.id_movimiento_banco) return err("id_movimiento_banco requerido", 422, "error");
    await upsertConciliacion(Number(b.id_movimiento_banco), { idFactura: b.id_factura ? Number(b.id_factura) : null, idCompra: b.id_compra ? Number(b.id_compra) : null,
      estado: "CONCILIADA", fechaConciliacion: new Date(), idUsuario: usuario.id });
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "conciliacion_bancaria", registroId: Number(b.id_movimiento_banco), accion: "UPDATE",
      despues: { operacion: "VINCULAR_MOVIMIENTO", id_factura: b.id_factura ?? null, id_compra: b.id_compra ?? null }, req });
    return json({ success: true });
  });
}
