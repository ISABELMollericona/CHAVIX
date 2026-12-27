import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pagosCompras } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, q, pagina, envolver, r2, str } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const { page, limit, offset } = pagina(p); const b = p.get("buscar");
  const w = sql`WHERE pc.estado = 'REGISTRADO' ${b ? sql`AND (pc.pagar_a ILIKE ${"%" + b + "%"} OR pc.nro_documento ILIKE ${"%" + b + "%"} OR cp.nombre ILIKE ${"%" + b + "%"})` : sql``}`;
  const total = Number(((await db.execute(sql`SELECT COUNT(*) AS n FROM pagos_compras pc LEFT JOIN conceptos_pago cp ON cp.id = pc.id_concepto ${w}`)).rows[0] as { n: string }).n);
  const rows = await db.execute(sql`SELECT pc.*, to_char(pc.fecha,'YYYY-MM-DD') AS fecha, CASE WHEN cp.id IS NULL THEN NULL ELSE json_build_object('id', cp.id, 'nombre', cp.nombre) END AS concepto
    FROM pagos_compras pc LEFT JOIN conceptos_pago cp ON cp.id = pc.id_concepto ${w} ORDER BY pc.fecha DESC, pc.created_at DESC LIMIT ${limit} OFFSET ${offset}`);
  const s = await db.execute(sql`SELECT COALESCE(SUM(total_bs),0) AS bs, COALESCE(SUM(total_sus),0) AS sus FROM pagos_compras WHERE estado = 'REGISTRADO'`);
  const t = s.rows[0] as { bs: string; sus: string };
  return json({ pagos: envolver(rows.rows, page, limit, total), total_bs: r2(t.bs), total_sus: r2(t.sus) });
});

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "crear", async ({ usuario }) => {
    if (!b.fecha || !String(b.pagar_a ?? "").trim() || String(b.pagar_a).length > 200) return err("La fecha y \"Pagar a\" son obligatorios", 422, "error");
    // Se redondea cada importe antes de validar y sumar, para que el total cuadre con lo guardado.
    const eb = r2(b.efectivo_bs), tb = r2(b.tarjeta_bs), es = r2(b.efectivo_sus), ts = r2(b.tarjeta_sus);
    if ([eb, tb, es, ts].some((v) => v < 0)) return err("Datos inválidos", 422, "error");
    if (eb + tb <= 0) return err("El importe total debe ser mayor a cero", 422, "error");
    const [pago] = await db.insert(pagosCompras).values({
      fecha: String(b.fecha), nroDocumento: str(b.nro_documento), pagarA: String(b.pagar_a).trim(),idConcepto: b.id_concepto ? Number(b.id_concepto) : null,
      glosa: str(b.glosa), responsable: str(b.responsable), efectivoReferencia: str(b.efectivo_referencia), tarjetaReferencia: str(b.tarjeta_referencia),
      efectivoBs: String(eb), efectivoSus: String(es), tarjetaBs: String(tb), tarjetaSus: String(ts),
      totalBs: String(r2(eb + tb)), totalSus: String(r2(es + ts)), estado: "REGISTRADO", idUsuario: usuario.id,
    }).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "pagos_compras", registroId: pago.id, accion: "CREATE",
      despues: { operacion: "REGISTRAR_PAGO_COMPRA", total_bs: r2(eb + tb), pagar_a: b.pagar_a }, req });
    return json({ success: true, pago }, 201);
  });
}
