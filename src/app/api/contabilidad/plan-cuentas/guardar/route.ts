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
  return conAcceso(modulo, b.id ? "editar" : "crear", async ({ usuario, can }) => {
    const codigo = String(b.codigo ?? "").trim(), nombre = String(b.nombre ?? "").trim();
    if (!codigo || codigo.length > 20 || !nombre || nombre.length > 255 || !TIPOS.includes(String(b.tipo)) || !NAT.includes(String(b.naturaleza)))
      return err("Datos inválidos: código, nombre, tipo y naturaleza son obligatorios", 422);
    const data = {
      codigo, nombre: nombre.toUpperCase(), tipo: String(b.tipo), naturaleza: String(b.naturaleza),
      nivel: Number(b.nivel ?? 1) || 1, idPadre: b.id_padre ? Number(b.id_padre) : null,
      esDetalle: bool(b.es_detalle), estado: String(b.estado ?? "ACTIVO"), updatedAt: new Date(),
    };
    if (!["ACTIVO", "INACTIVO"].includes(data.estado) || ![1, 2, 3, 4].includes(data.nivel))
      return err("Datos inválidos: estado o nivel no reconocido", 422);
    // La cuenta padre se revisa solo si cambia o si la cuenta pasa a estar activa (hay datos viejos que se deben poder editar).
    const revisarPadre = async (id: number | null, cambiaPadre: boolean, seActiva: boolean) => {
      if (!data.idPadre || (!cambiaPadre && !seActiva)) return null;
      const [p] = await db.select().from(planCuentas).where(eq(planCuentas.id, data.idPadre));
      if (!p) return "La cuenta padre no existe";
      if (cambiaPadre && p.esDetalle) return "La cuenta padre debe ser agrupadora, no de detalle";
      if (data.estado === "ACTIVO" && p.estado !== "ACTIVO") return "La cuenta padre está inactiva: actívela primero";
      // Una cuenta no puede quedar debajo de sí misma ni de una de sus subcuentas.
      const vistos = new Set<number>();
      for (let a: number | null = data.idPadre; id && a && !vistos.has(a); ) {
        if (a === id) return "La cuenta padre no puede ser la misma cuenta ni una de sus subcuentas";
        vistos.add(a);
        const [x]: { idPadre: number | null }[] = await db.select({ idPadre: planCuentas.idPadre }).from(planCuentas).where(eq(planCuentas.id, a));
        a = x?.idPadre ?? null;
      }
      return null;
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
      // Cambiar el estado desde "Editar" exige lo mismo que el botón Inactivar/Activar.
      if (data.estado !== antes.estado && !can(modulo, "estado")) return err("No tienes permiso para cambiar el estado de la cuenta", 403);
      const malPadre = await revisarPadre(id, data.idPadre !== antes.idPadre, data.estado === "ACTIVO" && antes.estado !== "ACTIVO");
      if (malPadre) return err(malPadre, 422);
      const inactiva = data.estado === "INACTIVO" && antes.estado !== "INACTIVO", pasaADetalle = data.esDetalle && !antes.esDetalle;
      if (inactiva || pasaADetalle) {
        const hijas = await db.select({ estado: planCuentas.estado }).from(planCuentas).where(eq(planCuentas.idPadre, id));
        if (inactiva && hijas.some((h) => h.estado === "ACTIVO")) return err("No se puede inactivar, tiene subcuentas activas", 422);
        if (pasaADetalle && hijas.length) return err("La cuenta tiene subcuentas: no puede ser de detalle", 422);
      }
      const [c] = await db.update(planCuentas).set(data).where(eq(planCuentas.id, id)).returning();
      await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "plan_cuentas", registroId: id, accion: "UPDATE", antes, despues: c, req });
      return json({ success: true, message: "Cuenta actualizada correctamente", cuenta: c });
    }
    const [dup] = await db.select({ id: planCuentas.id }).from(planCuentas).where(eq(planCuentas.codigo, codigo));
    if (dup) return err("El código de cuenta ya existe", 422);
    const malPadre = await revisarPadre(null, true, true);
    if (malPadre) return err(malPadre, 422);
    const [c] = await db.insert(planCuentas).values(data).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "plan_cuentas", registroId: c.id, accion: "CREATE", despues: c, req });
    return json({ success: true, message: "Cuenta creada correctamente", cuenta: c });
  });
}
