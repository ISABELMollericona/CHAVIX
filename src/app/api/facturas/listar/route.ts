import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
export const GET = con("ventas_facturacion|impuestos", "ver", async (_a, req) => {
  const u = new URL(req.url); const b = u.searchParams.get("buscar") ?? ""; const e = u.searchParams.get("estado") ?? "";
  const rows = await q(sql`SELECT id, numero_factura, cuf, fecha_emision, nombre_razon_social, numero_documento, monto_total, estado, estado_siat, estado_recepcion FROM facturas
    WHERE (${b} = '' OR numero_factura::text ILIKE ${"%" + b + "%"} OR nombre_razon_social ILIKE ${"%" + b + "%"} OR numero_documento ILIKE ${"%" + b + "%"})
    AND (${e} = '' OR estado_siat = ${e}) ORDER BY id DESC LIMIT 200`);
  return { success: true, data: rows };
});
