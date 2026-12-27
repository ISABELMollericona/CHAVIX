import { sql } from "drizzle-orm";
import { db } from "@/db";
import { cobrosIngresos } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, err, q, pagina, envolver, n, r2, str } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const { page, limit, offset } = pagina(p); const b = p.get("buscar");
  const w = sql`WHERE estado = 'REGISTRADO' ${b ? sql`AND (numero_factura ILIKE ${"%" + b + "%"} OR cliente ILIKE ${"%" + b + "%"})` : sql``}`;
  const total = Number(((await db.execute(sql`SELECT COUNT(*) AS n FROM cobros_ingresos ${w}`)).rows[0] as { n: string }).n);
  const rows = await db.execute(sql`SELECT * FROM cobros_ingresos ${w} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`);
  const s = await db.execute(sql`SELECT COALESCE(SUM(monto),0) AS s FROM cobros_ingresos WHERE estado = 'REGISTRADO'`);
  return json({ cobros: envolver(rows.rows, page, limit, total), total: r2((s.rows[0] as { s: string }).s) });
});

export async function POST(req: Request) {
  const b = await cuerpo(req);
  return conAcceso("finanzas", "crear", async ({ usuario }) => {
    if (n(b.monto) < 0.01) return err("El monto debe ser de al menos Bs. 0,01", 422, "error");
    if (!String(b.numero_factura ?? "").trim() || String(b.numero_factura).length > 50 || !String(b.cliente ?? "").trim() || String(b.cliente).length > 200
      || !["EFECTIVO", "TRANSFERENCIA", "QR", "TARJETA", "CHEQUE"].includes(String(b.medio_pago))) return err("Datos inválidos", 422, "error");
    const [c] = await db.insert(cobrosIngresos).values({
      numeroFactura: String(b.numero_factura).trim(), cliente: String(b.cliente).trim(), monto: String(n(b.monto)), medioPago: String(b.medio_pago),
      referencia: str(String(b.referencia ?? "").trim()), observaciones: str(String(b.observaciones ?? "").trim()), estado: "REGISTRADO", idUsuario: usuario.id,
    }).returning();
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "cobros_ingresos", registroId: c.id, accion: "CREATE",
      despues: { operacion: "REGISTRAR_COBRO", monto: b.monto, medio_pago: b.medio_pago, numero_factura: b.numero_factura }, req });
    return json({ success: true, cobro: c }, 201);
  });
}
