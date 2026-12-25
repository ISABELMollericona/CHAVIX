import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conceptosPago } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err } from "@/lib/finanzas/http";

export const GET = () => conAcceso("finanzas", "ver", async () => {
  const r = await db.execute(sql`SELECT id, nombre FROM conceptos_pago WHERE activo = true ORDER BY nombre`);
  return json(r.rows);
});
export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "crear", async ({ usuario }) => {
    const nombre = String(b.nombre ?? "").trim();
    if (!nombre || nombre.length > 200) return err("Datos inválidos", 422, "error");
    const ya = (await db.execute(sql`SELECT id, nombre FROM conceptos_pago WHERE activo = true AND lower(nombre) = lower(${nombre}) LIMIT 1`)).rows[0];
    if (ya) return json({ success: true, concepto: ya });
    const [c] = await db.insert(conceptosPago).values({ nombre, activo: true, idUsuario: usuario.id }).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "conceptos_pago", registroId: c.id, accion: "CREATE", despues: c, req });
    return json({ success: true, concepto: c }, 201);
  });
}
