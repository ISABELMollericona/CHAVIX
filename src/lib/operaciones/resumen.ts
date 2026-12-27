import { sql } from "drizzle-orm";
import { db } from "@/db";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = async (q: ReturnType<typeof sql>) => (await db.execute(q) as unknown as { rows: Row[] }).rows;
const bs = (n: unknown) => "Bs " + Number(n ?? 0).toFixed(2);

export const CLAVE_NUMERO = "resumen_diario_whatsapp";

/** Resumen del día (hora de Bolivia) de todas las sucursales, en texto listo para WhatsApp. */
export async function resumenDiario() {
  const hoy = sql`(now() - interval '4 hours')::date`;
  const [v] = await rows(sql`SELECT count(*)::int AS n, COALESCE(sum(total::numeric), 0)::float AS total,
      COALESCE(sum(GREATEST(0, total::numeric - COALESCE(monto_qr, 0)::numeric - COALESCE(monto_tarjeta, 0)::numeric - COALESCE(monto_transferencia, 0)::numeric - COALESCE(monto_deposito, 0)::numeric)), 0)::float AS efectivo,
      COALESCE(sum(COALESCE(monto_transferencia, 0)::numeric + COALESCE(monto_deposito, 0)::numeric), 0)::float AS banco, COALESCE(sum(monto_qr::numeric), 0)::float AS qr, COALESCE(sum(monto_tarjeta::numeric), 0)::float AS tarjeta
    FROM facturas WHERE upper(estado) NOT LIKE 'ANULAD%' AND (fecha - interval '4 hours')::date = ${hoy}`);
  const top = await rows(sql`SELECT p."Nombre_comercial" AS nombre, sum(d.cantidad::numeric)::float AS n FROM detalle_factura d
    JOIN facturas f ON f.id = d.id_factura JOIN productos p ON p.id = d.id_producto
    WHERE upper(f.estado) NOT LIKE 'ANULAD%' AND (f.fecha - interval '4 hours')::date = ${hoy} GROUP BY p.id, p."Nombre_comercial" ORDER BY n DESC LIMIT 5`);
  const cajas = await rows(sql`SELECT COALESCE(NULLIF(concat_ws(' ', u.nombre, u.apellidos), ''), 'Usuario ' || c.id_usuario) AS usuario, c.estado, c.diferencia::float AS diferencia
    FROM caja_sesiones c LEFT JOIN usuarios u ON u.id = c.id_usuario
    WHERE c.estado = 'ABIERTA' OR (c.fecha_cierre - interval '4 hours')::date = ${hoy} ORDER BY c.id`);
  const faltan = await rows(sql`SELECT p."Nombre_comercial" AS nombre, COALESCE(sum(s.stock_total), 0)::int AS stock FROM productos p LEFT JOIN stock s ON s.id_producto = p.id
    WHERE p."Cant_min_inventario" > 0 AND upper(p.estado) IN ('ACTIVO','1') GROUP BY p.id HAVING COALESCE(sum(s.stock_total), 0) <= p."Cant_min_inventario" ORDER BY stock, nombre`);
  const [vence] = await rows(sql`SELECT
      count(*) FILTER (WHERE fecha_vencimiento < ${hoy})::int AS vencidos,
      count(*) FILTER (WHERE fecha_vencimiento BETWEEN ${hoy} AND ${hoy} + 30)::int AS pronto,
      COALESCE(sum(cantidad_actual * COALESCE(costo_unitario, 0)) FILTER (WHERE fecha_vencimiento <= ${hoy} + 30), 0)::float AS valor
    FROM lotes_medicamentos WHERE cantidad_actual > 0 AND estado IN ('ACTIVO','VENCIDO')`);
  const [dev] = await rows(sql`SELECT count(*)::int AS n, COALESCE(sum(total), 0)::float AS total FROM devoluciones_proveedor WHERE estado = 'PENDIENTE'`);
  const [f] = await rows(sql`SELECT to_char(${hoy}, 'DD/MM/YYYY') AS f`);
  const nombre = await obtenerConfig("empresa_nombre", "CHAVIX");

  const lineas = [
    `*${nombre}* · resumen del ${f.f}`,
    "",
    `*Ventas:* ${v.n} · ${bs(v.total)}`,
    `Efectivo ${bs(v.efectivo)} · QR ${bs(v.qr)} · Tarjeta ${bs(v.tarjeta)} · Transferencia/depósito ${bs(v.banco)}`,
    ...(top.length ? ["", "*Más vendidos:*", ...top.map((t) => `• ${t.nombre}: ${t.n}`)] : []),
    "",
    "*Cajas:*",
    ...(cajas.length ? cajas.map((c) => `• ${c.usuario}: ${c.estado === "ABIERTA" ? "sigue abierta" : `cerrada, diferencia ${bs(c.diferencia)}`}`) : ["• Sin movimiento"]),
    "",
    `*Faltantes (en el mínimo o menos):* ${faltan.length}`,
    ...faltan.slice(0, 8).map((x) => `• ${x.nombre}: ${x.stock}`),
    "",
    `*Vencimientos:* ${vence.pronto} lote(s) en 30 días y ${vence.vencidos} ya vencido(s) con stock · ${bs(vence.valor)} al costo`,
    ...(dev.n ? [`*Devoluciones a proveedor pendientes:* ${dev.n} (${bs(dev.total)})`] : []),
  ];
  return { texto: lineas.join("\n") };
}

export const soloDigitos = (n: string) => { const d = n.replace(/\D/g, ""); return d.length === 8 ? "591" + d : d; };

/**
 * Envío automático. WhatsApp usa la API oficial de Meta (WHATSAPP_TOKEN y WHATSAPP_PHONE_ID). Meta solo entrega texto libre
 * si el destinatario escribió al número en las últimas 24 h; para enviar siempre hace falta una plantilla aprobada.
 */
export async function enviarResumen() {
  const { enviarCorreo, smtpConfigurado } = await import("@/lib/mail/enviar");
  const { texto } = await resumenDiario();
  const resultado: Record<string, string> = {};

  const para = process.env.RESUMEN_EMAIL || process.env.ALERTAS_EMAIL;
  if (para && smtpConfigurado()) {
    const esc = texto.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!).replace(/\*/g, "");
    const r = await enviarCorreo({ para, asunto: "Resumen diario de la farmacia", html: `<pre style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap">${esc}</pre>` });
    resultado.correo = r.ok ? "enviado" : r.error ?? "error";
  } else resultado.correo = "omitido (sin RESUMEN_EMAIL o SMTP)";

  const numero = soloDigitos((await obtenerConfig(CLAVE_NUMERO, "")) ?? "");
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_ID: phone } = process.env;
  if (numero && token && phone) {
    const r = await fetch(`https://graph.facebook.com/v21.0/${phone}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: numero, type: "text", text: { body: texto.slice(0, 4000) } }),
    });
    resultado.whatsapp = r.ok ? "aceptado por WhatsApp" : `error ${r.status}`;
  } else resultado.whatsapp = "omitido (sin número o API de WhatsApp)";
  return resultado;
}
