import { db } from "@/db";
import { cajaChica } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, n, str } from "@/lib/finanzas/http";

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "crear", async ({ usuario }) => {
    if (n(b.monto_fondo) < 0.01 || !String(b.beneficiario ?? "").trim() || !String(b.concepto ?? "").trim()) return err("Datos inválidos", 422, "error");
    const [c] = await db.insert(cajaChica).values({
      idUsuario: usuario.id, numeroComprobante: str(b.numero_comprobante), montoFondo: String(n(b.monto_fondo)), beneficiario: String(b.beneficiario).trim(),
      concepto: String(b.concepto), observaciones: str(b.observaciones), estado: "PENDIENTE", fechaSolicitud: new Date(),
    }).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "caja_chica", registroId: c.id, accion: "CREATE",
      despues: { operacion: "SOLICITAR_CAJA_CHICA", monto_fondo: b.monto_fondo }, req });
    return json({ success: true, cajaChica: c }, 201);
  });
}
