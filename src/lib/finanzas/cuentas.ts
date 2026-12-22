import { sql } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, cuerpo, json, q, pagina, envolver, err, n, r2, str, hoy, sumaMeses } from "./http";
import { crearAsientoCobroPago } from "./contabilidad";
import { cuentasPorCobrar, cuentasPorPagar, pagosCobros } from "@/db/schema";
import { eq } from "drizzle-orm";

type Kind = "cobrar" | "pagar";
const T = { cobrar: "cuentas_por_cobrar", pagar: "cuentas_por_pagar" } as const;

export function listar(kind: Kind) {
  return (req: Request) => conAcceso("finanzas", "ver", async () => {
    const p = q(req); const { page, limit, offset } = pagina(p);
    const desde = p.get("fecha_desde") || sumaMeses(-3), hasta = p.get("fecha_hasta") || hoy();
    const estado = p.get("estado"), term = p.get(kind === "cobrar" ? "cliente" : "proveedor");
    const t = sql.raw(T[kind]);
    const filtro = sql`WHERE c.fecha_creacion::date BETWEEN ${desde} AND ${hasta}
      ${estado ? sql`AND c.estado = ${estado}` : sql``}
      ${term ? (kind === "cobrar" ? sql`AND EXISTS (SELECT 1 FROM clientes x WHERE x.id = c.id_cliente AND x.nombre ILIKE ${"%" + term + "%"})`
                                   : sql`AND EXISTS (SELECT 1 FROM proveedores x WHERE x.id = c.id_proveedor AND x.nombre_razon_social ILIKE ${"%" + term + "%"})`) : sql``}`;
    const total = Number(((await db.execute(sql`SELECT COUNT(*) AS n FROM ${t} c ${filtro}`)).rows[0] as { n: string }).n);
    const rel = kind === "cobrar"
      ? sql`(SELECT row_to_json(x) FROM clientes x WHERE x.id = c.id_cliente) AS cliente, (SELECT row_to_json(f) FROM facturas f WHERE f.id = c.id_factura) AS factura`
      : sql`(SELECT row_to_json(x) FROM proveedores x WHERE x.id = c.id_proveedor) AS proveedor, (SELECT row_to_json(f) FROM compras f WHERE f.id = c.id_compra) AS compra`;
    const rows = await db.execute(sql`SELECT c.*, ${rel} FROM ${t} c ${filtro} ORDER BY c.fecha_vencimiento LIMIT ${limit} OFFSET ${offset}`);
    const s = async (est: string, col: string) => Number(((await db.execute(sql`SELECT COALESCE(SUM(${sql.raw(col)}),0) AS s FROM ${t} WHERE estado = ${est}`)).rows[0] as { s: string }).s);
    const totales = { total_pendiente: await s("PENDIENTE", "monto_pendiente"), total_vencida: await s("VENCIDA", "monto_pendiente"), total_pagada: await s("PAGADA", "monto_pagado") };
    return json({ cuentas: envolver(rows.rows, page, limit, total), totales });
  });
}

export function crear(kind: Kind) {
  return async (req: Request) => {
    const b = await cuerpo(req);
    return conAcceso("finanzas", "crear", async ({ usuario }) => {
      const ref = kind === "cobrar" ? ["id_factura", "id_cliente"] : ["id_compra", "id_proveedor"];
      if (!b[ref[0]] || !b[ref[1]] || n(b.monto_original) < 0.01 || !b.fecha_vencimiento) return err("Datos inválidos", 422, "message");
      const base = { montoOriginal: String(n(b.monto_original)), montoPagado: "0", montoPendiente: String(n(b.monto_original)),
        fechaVencimiento: String(b.fecha_vencimiento), estado: "PENDIENTE", observaciones: str(b.observaciones) };
      const [c] = kind === "cobrar"
        ? await db.insert(cuentasPorCobrar).values({ ...base, idFactura: Number(b.id_factura), idCliente: Number(b.id_cliente) }).returning()
        : await db.insert(cuentasPorPagar).values({ ...base, idCompra: Number(b.id_compra), idProveedor: Number(b.id_proveedor) }).returning();
      await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: T[kind], registroId: c.id, accion: "CREATE", despues: c, req });
      return json({ success: true, cuenta: c }, 201);
    });
  };
}

export function registrarPago(kind: Kind) {
  return async (req: Request) => {
    const b = await cuerpo(req);
    return conAcceso("finanzas", "crear", async () => conAcceso("finanzas", "editar", async ({ usuario }) => {
      const idc = Number(b[kind === "cobrar" ? "id_cuenta_por_cobrar" : "id_cuenta_por_pagar"]);
      const monto = n(b.monto);
      if (!idc || monto < 0.01 || !["EFECTIVO", "CHEQUE", "TRANSFERENCIA", "TARJETA"].includes(String(b.medio_pago))) return err("Datos inválidos", 422, "error");
      const tabla = kind === "cobrar" ? cuentasPorCobrar : cuentasPorPagar;
      let resp: Response | null = null; let antes: unknown;
      const cuenta = await dbTx().transaction(async (tx) => {
        const [c] = await tx.select().from(tabla).where(eq(tabla.id, idc)).for("update");
        if (!c) { resp = err("Cuenta no encontrada", 404, "error"); return null; }
        if (monto > Number(c.montoPendiente)) { resp = err("El monto excede lo pendiente", 400, "error"); return null; }
        antes = c;
        await tx.insert(pagosCobros).values({
          ...(kind === "cobrar" ? { idCuentaPorCobrar: idc } : { idCuentaPorPagar: idc }),
          tipoPago: kind === "cobrar" ? "COBRO" : "PAGO", monto: String(monto), medioPago: String(b.medio_pago),
          referenciaPago: str(b.referencia_pago), numeroDocumento: str(b.numero_documento), fechaPago: new Date(), estado: "REGISTRADO",
        });
        const pagado = r2(Number(c.montoPagado) + monto), pend = r2(Number(c.montoPendiente) - monto);
        const estado = pend === 0 ? "PAGADA" : (c.fechaVencimiento < hoy() ? "VENCIDA" : c.estado);
        const [u] = await tx.update(tabla).set({ montoPagado: String(pagado), montoPendiente: String(pend), estado, updatedAt: new Date() }).where(eq(tabla.id, idc)).returning();
        await crearAsientoCobroPago(tx, kind === "cobrar" ? "COBRO" : "PAGO", monto, usuario.id, `${T[kind]}#${idc}`);
        return u;
      });
      if (!cuenta) return resp!;
      await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: T[kind], registroId: idc,
        accion: kind === "cobrar" ? "REGISTRAR_COBRO_CUENTA" : "REGISTRAR_PAGO_CUENTA", antes, despues: { monto, medio_pago: b.medio_pago, cuenta }, req });
      return json({ success: true, cuenta });
    }));
  };
}

const RANGOS_COBRAR = [["Por Vencer", -1e9, 0], ["1-30 días", 1, 30], ["31-60 días", 31, 60], ["61-90 días", 61, 90], ["Más de 90 días", 91, 1e9]] as const;
const RANGOS_PAGAR = [["Por Vencer", -1e9, 0], ["1-30 días", 1, 30], ["31-60 días", 31, 60], ["Más de 60 días", 61, 1e9]] as const;

export function reporte(kind: Kind) {
  return (req: Request) => conAcceso("finanzas", "ver", async () => {
    const p = q(req); const desde = p.get("fecha_desde") || hoy().slice(0, 8) + "01", hasta = p.get("fecha_hasta") || hoy();
    const t = sql.raw(T[kind]);
    const resumen = await db.execute(sql`SELECT estado, COUNT(*)::int AS cantidad, SUM(monto_pendiente) AS total FROM ${t} WHERE fecha_creacion::date BETWEEN ${desde} AND ${hasta} GROUP BY estado`);
    const rangos = kind === "cobrar" ? RANGOS_COBRAR : RANGOS_PAGAR;
    const dias = sql`((now() AT TIME ZONE 'America/La_Paz')::date - fecha_vencimiento)`;
    const caso = sql.join(rangos.map(([nom, a, b]) => sql`WHEN ${dias} BETWEEN ${a} AND ${b} THEN ${nom}`), sql` `);
    const edad = await db.execute(sql`SELECT CASE ${caso} END AS rango, COUNT(*)::int AS cantidad, SUM(monto_pendiente) AS total FROM ${t} WHERE estado <> 'PAGADA' GROUP BY 1`);
    const top = kind === "cobrar"
      ? await db.execute(sql`SELECT cl.nombre AS nombres, '' AS apellidos, SUM(c.monto_pendiente) AS deuda FROM cuentas_por_cobrar c JOIN clientes cl ON cl.id = c.id_cliente
          WHERE c.estado <> 'PAGADA' AND c.fecha_creacion::date <= ${hasta} GROUP BY cl.id, cl.nombre ORDER BY deuda DESC LIMIT 10`)
      : await db.execute(sql`SELECT pr.nombre_razon_social, SUM(c.monto_pendiente) AS deuda FROM cuentas_por_pagar c JOIN proveedores pr ON pr.id = c.id_proveedor
          WHERE c.estado <> 'PAGADA' GROUP BY pr.id, pr.nombre_razon_social ORDER BY deuda DESC LIMIT 10`);
    return kind === "cobrar"
      ? json({ resumen_cobranza: resumen.rows, edad_deudores: edad.rows, top_deudores: top.rows })
      : json({ resumen_pagos: resumen.rows, edad_acreedores: edad.rows, top_acreedores: top.rows });
  });
}
