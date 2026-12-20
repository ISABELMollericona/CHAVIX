import { db } from "@/db";
import { flujoCaja } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, n, r2, str } from "@/lib/finanzas/http";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "crear", async ({ usuario }) => {
    if (!b.fecha || b.saldo_inicial == null || b.ingresos_operacionales == null || b.egresos_operacionales == null || b.proyectado == null) return err("Datos inválidos", 422);
    const saldoFinal = r2(n(b.saldo_inicial) + n(b.ingresos_operacionales) + n(b.ingresos_no_operacionales) - n(b.egresos_operacionales) - n(b.egresos_no_operacionales));
    const f = String(b.fecha);
    const [c] = await db.insert(flujoCaja).values({
      fecha: f, diaSemana: DIAS[new Date(f + "T12:00:00").getDay()], saldoInicial: String(n(b.saldo_inicial)),
      ingresosOperacionales: String(n(b.ingresos_operacionales)), egresosOperacionales: String(n(b.egresos_operacionales)),
      ingresosNoOperacionales: String(n(b.ingresos_no_operacionales)), egresosNoOperacionales: String(n(b.egresos_no_operacionales)),
      saldoFinal: String(saldoFinal), proyectado: b.proyectado === true || b.proyectado === 1 || b.proyectado === "1" || b.proyectado === "true",
      observaciones: str(b.observaciones),
    }).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "flujo_caja", registroId: c.id, accion: "CREATE", despues: c, req });
    return json({ success: true, flujo: c }, 201);
  });
}
