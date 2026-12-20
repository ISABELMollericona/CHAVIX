import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, hoy, inicioMes, r2 } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const tipo = p.get("tipo"), metodo = p.get("metodo_pago"), resp = p.get("responsable"), concepto = p.get("concepto");
  let mov: Record<string, unknown>[] = [];

  if (!tipo || tipo === "VENTA") {
    const r = await db.execute(sql`SELECT f.id, to_char(COALESCE(f.fecha_emision, f.fecha),'YYYY-MM-DD') AS fecha, 'Venta' AS tipo_documento, f.id AS nro_documento,
        f.numero_factura AS nro_factura, COALESCE(c.nombre,'') AS deudor_acreedor, 'VENTA DE PRODUCTOS - ' || COALESCE(f.forma_pago,'') AS glosa,
        f.forma_pago AS metodo_pago, f.total AS ingreso, 0.00 AS salida, u.nombre AS responsable, 'ACTIVO' AS estado
      FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente LEFT JOIN usuarios u ON u.id = f.id_usuario
      WHERE f.estado <> 'ANULADA' AND COALESCE(f.fecha_emision, f.fecha)::date BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND f.forma_pago ILIKE ${"%" + metodo + "%"}` : sql``} ${resp ? sql`AND u.nombre ILIKE ${"%" + resp + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  if (!tipo || tipo === "COMPRA") {
    const r = await db.execute(sql`SELECT c.id, to_char(c.fecha_factura,'YYYY-MM-DD') AS fecha, 'Compra' AS tipo_documento, c.id AS nro_documento, c.nro_factura AS nro_factura,
        c.razon_social AS deudor_acreedor, 'COMPRA - ' || COALESCE(c.glosa, c.razon_social, '') AS glosa, c.forma_pago AS metodo_pago, 0.00 AS ingreso,
        c.total_pagar AS salida, COALESCE(u.nombre,'-') AS responsable, 'ACTIVO' AS estado
      FROM compras c LEFT JOIN usuarios u ON u.id = c.id_usuario
      WHERE c.estado = 'ACTIVO' AND c.fecha_factura::date BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND c.forma_pago ILIKE ${"%" + metodo + "%"}` : sql``} ${resp ? sql`AND u.nombre ILIKE ${"%" + resp + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  if (!tipo || tipo === "INGRESO" || tipo === "SALIDA") {
    const r = await db.execute(sql`SELECT id, to_char(fecha,'YYYY-MM-DD') AS fecha, tipo AS tipo_documento, nro_documento, nro_factura, deudor_acreedor,
        COALESCE(concepto,'') || CASE WHEN glosa IS NOT NULL THEN ' - ' || glosa ELSE '' END AS glosa, metodo_pago,
        CASE WHEN tipo='INGRESO' THEN monto ELSE 0 END AS ingreso, CASE WHEN tipo='SALIDA' THEN monto ELSE 0 END AS salida, responsable, estado
      FROM flujo_caja_movimientos WHERE estado = 'ACTIVO' AND fecha BETWEEN ${desde} AND ${hasta}
      ${tipo ? sql`AND tipo = ${tipo}` : sql``} ${metodo ? sql`AND metodo_pago = ${metodo}` : sql``}
      ${resp ? sql`AND responsable ILIKE ${"%" + resp + "%"}` : sql``} ${concepto ? sql`AND concepto ILIKE ${"%" + concepto + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  mov.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));

  const sc = async (query: ReturnType<typeof sql>) => Number(((await db.execute(query)).rows[0] as { s: string }).s);
  const antIng = await sc(sql`SELECT COALESCE(SUM(total),0) AS s FROM facturas WHERE estado <> 'ANULADA' AND COALESCE(fecha_emision, fecha)::date < ${desde}`);
  const antSal = await sc(sql`SELECT COALESCE(SUM(total_pagar),0) AS s FROM compras WHERE estado = 'ACTIVO' AND fecha_factura::date < ${desde}`);
  const antMI = await sc(sql`SELECT COALESCE(SUM(monto),0) AS s FROM flujo_caja_movimientos WHERE estado='ACTIVO' AND tipo='INGRESO' AND fecha < ${desde}`);
  const antMS = await sc(sql`SELECT COALESCE(SUM(monto),0) AS s FROM flujo_caja_movimientos WHERE estado='ACTIVO' AND tipo='SALIDA' AND fecha < ${desde}`);
  const saldoAnterior = antIng + antMI - (antSal + antMS);
  const totalIngreso = mov.reduce((s, m) => s + Number(m.ingreso), 0), totalSalida = mov.reduce((s, m) => s + Number(m.salida), 0);
  const saldo = totalIngreso - totalSalida;
  return json({ movimientos: mov, resumen: { saldo_anterior: r2(saldoAnterior), total_ingreso: r2(totalIngreso), total_salida: r2(totalSalida), saldo: r2(saldo), saldo_actual: r2(saldoAnterior + saldo) } });
});
