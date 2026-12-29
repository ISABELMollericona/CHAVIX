import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, hoy, inicioMes, r2 } from "@/lib/finanzas/http";
import { SQL_DEVOLUCION } from "@/lib/ventas/efectos-factura";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const tipo = p.get("tipo"), metodo = p.get("metodo_pago"), resp = p.get("responsable"), concepto = p.get("concepto");
  let mov: Record<string, unknown>[] = [];
  // Flujo de caja = dinero que entra o sale de verdad. Las ventas y compras a CRÉDITO no cuentan:
  // entran al cobrarlas (cobros_ingresos) o al pagarlas (pagos_compras).
  const contado = (col: ReturnType<typeof sql>) => sql`UPPER(COALESCE(${col},'')) NOT IN ('CREDITO','CRÉDITO')`;
  // Un cobro de una venta al contado ya está contado en la venta.
  const cobroNuevo = sql`ci.estado <> 'ANULADO' AND NOT EXISTS (SELECT 1 FROM facturas fx
    WHERE (fx.id = ci.id_factura OR (ci.id_factura IS NULL AND fx.numero_factura::text = ci.numero_factura))
      AND fx.estado <> 'ANULADA' AND ${contado(sql`fx.forma_pago`)})`;
  const fechaCobro = sql`(ci.created_at - interval '4 hours')::date`; // America/La_Paz

  if (!concepto && (!tipo || tipo === "VENTA")) {
    const r = await db.execute(sql`SELECT f.id, to_char(COALESCE(f.fecha_emision, f.fecha) - interval '4 hours','YYYY-MM-DD') AS fecha, 'Venta' AS tipo_documento, f.id AS nro_documento,
        f.numero_factura AS nro_factura, COALESCE(c.nombre,'') AS deudor_acreedor, 'VENTA DE PRODUCTOS - ' || COALESCE(f.forma_pago,'') AS glosa,
        f.forma_pago AS metodo_pago, f.total AS ingreso, 0.00 AS salida, u.nombre AS responsable, 'ACTIVO' AS estado
      FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente LEFT JOIN usuarios u ON u.id = f.id_usuario
      WHERE f.estado <> 'ANULADA' AND ${contado(sql`f.forma_pago`)} AND (COALESCE(f.fecha_emision, f.fecha) - interval '4 hours')::date BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND f.forma_pago ILIKE ${"%" + metodo + "%"}` : sql``} ${resp ? sql`AND u.nombre ILIKE ${"%" + resp + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  // Devolución de una venta al contado: sale dinero. (Las ventas a crédito no entraron como venta.)
  const fechaNota = sql`COALESCE(n.fecha_nota, (n.created_at - interval '4 hours')::date)`;
  const medio = sql`CASE WHEN UPPER(COALESCE(n.metodo_devolucion,'')) = 'QR' THEN 'QR' ELSE 'EFECTIVO' END`;
  const devolucion = sql`notas_credito_debito n JOIN facturas f ON f.id = n.id_factura LEFT JOIN usuarios u ON u.id = n.id_usuario
      WHERE ${SQL_DEVOLUCION} AND ${contado(sql`f.forma_pago`)}`;
  if (!concepto && (!tipo || tipo === "SALIDA")) {
    const r = await db.execute(sql`SELECT n.id, to_char(${fechaNota},'YYYY-MM-DD') AS fecha, 'Devolución' AS tipo_documento, n.nro_nota AS nro_documento,
        f.numero_factura AS nro_factura, COALESCE(n.nombre_razon_social,'') AS deudor_acreedor, 'DEVOLUCION - NOTA DE CREDITO ' || COALESCE(n.nro_nota, n.id) AS glosa,
        ${medio} AS metodo_pago, 0.00 AS ingreso, n.total_devolucion AS salida, COALESCE(u.nombre,'-') AS responsable, 'ACTIVO' AS estado
      FROM ${devolucion} AND ${fechaNota} BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND ${medio} = ${metodo.toUpperCase()}` : sql``}
      ${resp ? sql`AND u.nombre ILIKE ${"%" + resp + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  if (!concepto && (!tipo || tipo === "COMPRA")) {
    const r = await db.execute(sql`SELECT c.id, to_char(c.fecha_factura,'YYYY-MM-DD') AS fecha, 'Compra' AS tipo_documento, c.id AS nro_documento, c.nro_factura AS nro_factura,
        c.razon_social AS deudor_acreedor, concat_ws(' - ', 'COMPRA', COALESCE(NULLIF(c.glosa,''), NULLIF(c.razon_social,''))) AS glosa, c.forma_pago AS metodo_pago, 0.00 AS ingreso,
        c.total_pagar AS salida, COALESCE(u.nombre,'-') AS responsable, 'ACTIVO' AS estado
      FROM compras c LEFT JOIN usuarios u ON u.id = c.id_usuario
      WHERE c.estado = 'ACTIVO' AND ${contado(sql`c.forma_pago`)} AND c.fecha_factura::date BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND c.forma_pago ILIKE ${"%" + metodo + "%"}` : sql``} ${resp ? sql`AND u.nombre ILIKE ${"%" + resp + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  if (!tipo || tipo === "INGRESO" || tipo === "SALIDA") {
    const r = await db.execute(sql`SELECT id, to_char(fecha,'YYYY-MM-DD') AS fecha, tipo AS tipo_documento, nro_documento, nro_factura, deudor_acreedor,
        concat_ws(' - ', NULLIF(concepto,''), NULLIF(glosa,'')) AS glosa, metodo_pago,
        CASE WHEN tipo='INGRESO' THEN monto ELSE 0 END AS ingreso, CASE WHEN tipo='SALIDA' THEN monto ELSE 0 END AS salida, responsable, estado
      FROM flujo_caja_movimientos WHERE estado = 'ACTIVO' AND fecha BETWEEN ${desde} AND ${hasta}
      ${tipo ? sql`AND tipo = ${tipo}` : sql``} ${metodo ? sql`AND metodo_pago = ${metodo}` : sql``}
      ${resp ? sql`AND responsable ILIKE ${"%" + resp + "%"}` : sql``} ${concepto ? sql`AND concepto ILIKE ${"%" + concepto + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  if (!concepto && (!tipo || tipo === "INGRESO")) {
    const r = await db.execute(sql`SELECT ci.id, to_char(${fechaCobro},'YYYY-MM-DD') AS fecha, 'Cobro' AS tipo_documento, ci.id AS nro_documento,
        ci.numero_factura AS nro_factura, ci.cliente AS deudor_acreedor, 'COBRO' AS glosa, ci.medio_pago AS metodo_pago, ci.monto AS ingreso,
        0.00 AS salida, COALESCE(u.nombre,'-') AS responsable, 'ACTIVO' AS estado
      FROM cobros_ingresos ci LEFT JOIN usuarios u ON u.id = ci.id_usuario
      WHERE ${cobroNuevo} AND ${fechaCobro} BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND ci.medio_pago ILIKE ${"%" + metodo + "%"}` : sql``} ${resp ? sql`AND u.nombre ILIKE ${"%" + resp + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  if (!tipo || tipo === "SALIDA") {
    const r = await db.execute(sql`SELECT id, to_char(fecha,'YYYY-MM-DD') AS fecha, 'Pago' AS tipo_documento, nro_documento, NULL AS nro_factura,
        pagar_a AS deudor_acreedor, concat_ws(' - ', 'PAGO', COALESCE(NULLIF(concepto_texto,''), NULLIF(glosa,''))) AS glosa,
        CASE WHEN tarjeta_bs > 0 AND efectivo_bs > 0 THEN 'MIXTO' WHEN tarjeta_bs > 0 THEN 'TARJETA' ELSE 'EFECTIVO' END AS metodo_pago,
        0.00 AS ingreso, total_bs AS salida, COALESCE(responsable,'-') AS responsable, 'ACTIVO' AS estado
      FROM pagos_compras WHERE estado <> 'ANULADO' AND fecha BETWEEN ${desde} AND ${hasta}
      ${metodo ? sql`AND (CASE WHEN ${metodo} = 'TARJETA' THEN tarjeta_bs > 0 WHEN ${metodo} = 'EFECTIVO' THEN efectivo_bs > 0 ELSE false END)` : sql``}
      ${resp ? sql`AND responsable ILIKE ${"%" + resp + "%"}` : sql``}
      ${concepto ? sql`AND concepto_texto ILIKE ${"%" + concepto + "%"}` : sql``}`);
    mov = mov.concat(r.rows as Record<string, unknown>[]);
  }
  mov.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));

  const sc = async (query: ReturnType<typeof sql>) => Number(((await db.execute(query)).rows[0] as { s: string }).s);
  const antIng = await sc(sql`SELECT COALESCE(SUM(total),0) AS s FROM facturas WHERE estado <> 'ANULADA' AND ${contado(sql`forma_pago`)} AND (COALESCE(fecha_emision, fecha) - interval '4 hours')::date < ${desde}`);
  const antSal = await sc(sql`SELECT COALESCE(SUM(total_pagar),0) AS s FROM compras WHERE estado = 'ACTIVO' AND ${contado(sql`forma_pago`)} AND fecha_factura::date < ${desde}`);
  const antMI = await sc(sql`SELECT COALESCE(SUM(monto),0) AS s FROM flujo_caja_movimientos WHERE estado='ACTIVO' AND tipo='INGRESO' AND fecha < ${desde}`);
  const antMS = await sc(sql`SELECT COALESCE(SUM(monto),0) AS s FROM flujo_caja_movimientos WHERE estado='ACTIVO' AND tipo='SALIDA' AND fecha < ${desde}`);
  const antCob = await sc(sql`SELECT COALESCE(SUM(ci.monto),0) AS s FROM cobros_ingresos ci WHERE ${cobroNuevo} AND ${fechaCobro} < ${desde}`);
  const antPag = await sc(sql`SELECT COALESCE(SUM(total_bs),0) AS s FROM pagos_compras WHERE estado <> 'ANULADO' AND fecha < ${desde}`);
  const antDev = await sc(sql`SELECT COALESCE(SUM(n.total_devolucion),0) AS s FROM ${devolucion} AND ${fechaNota} < ${desde}`);
  const saldoAnterior = antIng + antMI + antCob - (antSal + antMS + antPag + antDev);
  const totalIngreso = mov.reduce((s, m) => s + Number(m.ingreso), 0), totalSalida = mov.reduce((s, m) => s + Number(m.salida), 0);
  const saldo = totalIngreso - totalSalida;
  return json({ movimientos: mov, resumen: { saldo_anterior: r2(saldoAnterior), total_ingreso: r2(totalIngreso), total_salida: r2(totalSalida), saldo: r2(saldo), saldo_actual: r2(saldoAnterior + saldo) } });
});
