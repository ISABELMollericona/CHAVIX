import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, pagina, envolver, hoy, inicioMes } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const { page, limit, offset } = pagina(p);
  const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const w = sql`WHERE c.fecha_solicitud::date BETWEEN ${desde} AND ${hasta} ${p.get("estado") ? sql`AND c.estado = ${p.get("estado")}` : sql``} ${p.get("usuario") ? sql`AND c.id_usuario = ${Number(p.get("usuario"))}` : sql``}`;
  const total = Number(((await db.execute(sql`SELECT COUNT(*) AS n FROM caja_chica c ${w}`)).rows[0] as { n: string }).n);
  const rows = await db.execute(sql`SELECT c.*, (SELECT json_build_object('id', u.id, 'nombre', u.nombre, 'name', u.nombre) FROM usuarios u WHERE u.id = c.id_usuario) AS usuario
    FROM caja_chica c ${w} ORDER BY c.fecha_solicitud DESC LIMIT ${limit} OFFSET ${offset}`);
  const s = async (query: ReturnType<typeof sql>) => Number(((await db.execute(query)).rows[0] as { s: string }).s);
  const totales = {
    solicitado: await s(sql`SELECT COALESCE(SUM(monto_fondo),0) AS s FROM caja_chica WHERE estado NOT ILIKE 'RECHAZAD%' AND fecha_solicitud::date BETWEEN ${desde} AND ${hasta}`),
    aprobado: await s(sql`SELECT COALESCE(SUM(monto_fondo),0) AS s FROM caja_chica WHERE estado='APROBADO' AND fecha_solicitud::date BETWEEN ${desde} AND ${hasta}`),
    pagado: await s(sql`SELECT COALESCE(SUM(monto_gasto),0) AS s FROM caja_chica WHERE estado='PAGADO' AND fecha_pago::date BETWEEN ${desde} AND ${hasta}`),
  };
  return json({ cajaChica: envolver(rows.rows, page, limit, total), totales });
});
