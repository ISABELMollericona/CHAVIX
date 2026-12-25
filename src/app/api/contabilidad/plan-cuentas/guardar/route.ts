import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { planCuentas } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err } from "@/lib/finanzas/http";

const TIPOS = ["ACTIVO", "PASIVO", "PATRIMONIO", "INGRESO", "GASTO", "COSTO"], NAT = ["DEUDORA", "ACREEDORA"];
const bool = (v: unknown) => v === true || v === 1 || v === "1" || v === "true" || v === "on";

export async function POST(req: Request) {
  const b = await cuerpo(req);
  const modulo = "contabilidad_plancuentas";
  return conAcceso(modulo, b.id ? "editar" : "crear", async ({ usuario }) => {
    const codigo = String(b.codigo ?? "").trim(), nombre = String(b.nombre ?? "").trim();
    if (!codigo || codigo.length > 20 || !nombre || nombre.length > 255 || !TIPOS.includes(String(b.tipo)) || !NAT.includes(String(b.naturaleza)))
      return err("Datos inválidos: código, nombre, tipo y naturaleza son obligatorios", 422);
    const data = {
      codigo, nombre: nombre.toUpperCase(), tipo: String(b.tipo), naturaleza: String(b.naturaleza),
      nivel: Number(b.nivel ?? 1) || 1, idPadre: b.id_padre ? Number(b.id_padre) : null,
      esDetalle: bool(b.es_detalle), estado: String(b.estado ?? "ACTIVO"), updatedAt: new Date(),
    };
    if (b.id) {
      const id = Number(b.id);
      const [antes] = await db.select().from(planCuentas).where(eq(planCuentas.id, id));
      if (!antes) return err("Cuenta no encontrada", 404);
      const [dup] = await db.select({ id: planCuentas.id }).from(planCuentas).where(and(eq(planCuentas.codigo, codigo), ne(planCuentas.id, id)));
      if (dup) return err("El código de cuenta ya existe", 422);
      if (data.tipo !== antes.tipo || data.naturaleza !== antes.naturaleza || data.estado !== antes.estado || data.esDetalle !== antes.esDetalle) {
        const uso = await db.execute(sql`SELECT 1 FROM detalle_libro_diario d JOIN libro_diario l ON l.id = d.id_asiento WHERE d.activo AND d.id_cuenta = ${id} AND l.estado <> 'ANULADO' LIMIT 1`);
        if (uso.rows.length) return err("La cuenta tiene movimientos: no se puede cambiar su tipo, naturaleza, estado ni nivel de detalle", 422);
      }
      const [c] = await db.update(planCuentas).set(data).where(eq(planCuentas.id, id)).returning();
      await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "plan_cuentas", registroId: id, accion: "UPDATE", antes, despues: c, req });
      return json({ success: true, message: "Cuenta actualizada correctamente", cuenta: c });
    }
    const [dup] = await db.select({ id: planCuentas.id }).from(planCuentas).where(eq(planCuentas.codigo, codigo));
    if (dup) return err("El código de cuenta ya existe", 422);
    const [c] = await db.insert(planCuentas).values(data).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "plan_cuentas", registroId: c.id, accion: "CREATE", despues: c, req });
    return json({ success: true, message: "Cuenta creada correctamente", cuenta: c });
  });
}
