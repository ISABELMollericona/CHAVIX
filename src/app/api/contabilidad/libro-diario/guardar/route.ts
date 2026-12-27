import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { libroDiario, detalleLibroDiario } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, n, r2, str } from "@/lib/finanzas/http";
import { siguienteNumeroAsiento } from "@/lib/finanzas/contabilidad";
import { detallesDe } from "@/lib/finanzas/asientos";

class Corte extends Error { constructor(public resp: Response) { super("corte"); } }

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("contabilidad_librodiario", b.id ? "editar" : "crear", async ({ usuario }) => {
    const detalles = Array.isArray(b.detalles) ? (b.detalles as Record<string, unknown>[]) : [];
    const glosa = String(b.glosa ?? "").trim();
    if (!b.fecha || !glosa || glosa.length > 500 || detalles.length < 2 || detalles.some((d) => !d.id_cuenta))
      return err("Datos inválidos: fecha, glosa y al menos 2 detalles con cuenta son obligatorios", 422);
    if (detalles.some((d) => n(d.debe) < 0 || n(d.haber) < 0)) return err("Los montos del asiento no pueden ser negativos", 422);
    if (detalles.some((d) => (r2(n(d.debe)) > 0) === (r2(n(d.haber)) > 0))) return err("Cada línea debe tener un monto en el Debe o en el Haber (solo uno)", 422);
    const ids = detalles.map((d) => Number(d.id_cuenta));
    const ex = await db.execute(sql`SELECT id FROM plan_cuentas WHERE es_detalle AND estado = 'ACTIVO' AND id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
    if (new Set(ex.rows.map((r) => Number((r as { id: number }).id))).size !== new Set(ids).size) return err("Alguna cuenta no existe, está inactiva o no es de detalle", 422);

    const totalDebe = r2(detalles.reduce((s, d) => s + r2(n(d.debe)), 0)), totalHaber = r2(detalles.reduce((s, d) => s + r2(n(d.haber)), 0));
    if (Math.abs(totalDebe - totalHaber) > 0.01)
      return err(`El asiento no cuadra. Debe (Bs ${totalDebe.toFixed(2)}) ≠ Haber (Bs ${totalHaber.toFixed(2)})`, 422);

    try {
      const out = await dbTx().transaction(async (tx) => {
        const campos = {
          fecha: String(b.fecha), glosa, tipoAsiento: String(b.tipo_asiento ?? "DIARIO"),
          documentoReferencia: str(b.documento_referencia), totalDebe: String(totalDebe), totalHaber: String(totalHaber),
          estado: "BORRADOR", updatedAt: new Date(),
        };
        let id: number, mensaje: string, antes: unknown = undefined;
        if (b.id) {
          id = Number(b.id);
          const [a] = await tx.select().from(libroDiario).where(eq(libroDiario.id, id)).for("update");
          if (!a) throw new Corte(err("Asiento no encontrado", 404));
          if (a.estado !== "BORRADOR") throw new Corte(err(`No se puede modificar un asiento ${a.estado.toLowerCase()}`, 422));
          antes = a;
          await tx.update(libroDiario).set(campos).where(eq(libroDiario.id, id));
          // Las líneas anteriores se inactivan (no se borran) y se insertan las nuevas.
          await tx.update(detalleLibroDiario).set({ activo: false, updatedAt: new Date() }).where(and(eq(detalleLibroDiario.idAsiento, id), eq(detalleLibroDiario.activo, true)));
          mensaje = "Asiento actualizado correctamente";
        } else {
          const numero = await siguienteNumeroAsiento(tx);
          const [a] = await tx.insert(libroDiario).values({ ...campos, numeroAsiento: numero, idUsuario: usuario.id }).returning({ id: libroDiario.id });
          id = a.id; mensaje = "Asiento registrado correctamente";
        }
        await tx.insert(detalleLibroDiario).values(detalles.map((d) => ({
          idAsiento: id, idCuenta: Number(d.id_cuenta), glosaDetalle: str(d.glosa_detalle), debe: String(r2(n(d.debe))), haber: String(r2(n(d.haber))),
        })));
        return { id, mensaje, antes };
      });
      await registrarAuditoria({ idUsuario: usuario.id, modulo: "contabilidad", tabla: "libro_diario", registroId: out.id,
        accion: b.id ? "UPDATE" : "CREATE", antes: out.antes, despues: { totalDebe, totalHaber, glosa,detalles: detalles.length }, req });
      const r = await db.execute(sql`SELECT * FROM libro_diario WHERE id = ${out.id}`);
      const [asiento] = await detallesDe(r.rows as Record<string, unknown>[]);
      return json({ success: true, message: out.mensaje, asiento });
    } catch (e) {
      if (e instanceof Corte) return e.resp;
      throw e;
    }
  });
}
