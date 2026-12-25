import { db } from "@/db";
import { flujoCajaMovimientos } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, n, str } from "@/lib/finanzas/http";

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "crear", async ({ usuario }) => {
    if (!b.fecha || !String(b.deudor_acreedor ?? "").trim() || n(b.monto) < 0.01 || !["EFECTIVO", "TRANSFERENCIA", "QR", "TARJETA", "CHEQUE"].includes(String(b.metodo_pago)))
      return err("Datos inválidos", 422, "error");
    const [m] = await db.insert(flujoCajaMovimientos).values({
      fecha: String(b.fecha), tipo: "INGRESO", nroDocumento: str(b.nro_documento), nroFactura: str(b.nro_factura), deudorAcreedor: String(b.deudor_acreedor),
      concepto: str(b.concepto), glosa: str(b.glosa), metodoPago: String(b.metodo_pago), monto: String(n(b.monto)), responsable: str(b.responsable),
      estado: "ACTIVO", idUsuario: usuario.id,
    }).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "flujo_caja_movimientos", registroId: m.id, accion: "CREATE",
      despues: { operacion: "INGRESO_MANUAL_CAJA", monto: b.monto, metodo_pago: b.metodo_pago, concepto: b.concepto ?? null }, req });
    return json({ success: true, movimiento: m }, 201);
  });
}
