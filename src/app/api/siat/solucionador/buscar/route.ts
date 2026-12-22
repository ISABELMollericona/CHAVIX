import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

/** Busca una factura por número, id, CUF, cliente, NIT o código de recepción. Solo lectura. */
export const GET = con("impuestos|ventas_facturacion", "ver", async (_a, req) => {
  const t = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!t) return { success: true, facturas: [] };
  const like = "%" + t + "%";
  const facturas = await q(sql`SELECT f.id, f.numero_factura, f.fecha_emision, f.estado, f.estado_siat, f.cuf, sf.id AS id_siat, sf.estado_siat AS estado_envio, sf.mensaje_error, sf.paquete_id, sf.numero_recepcion, sf.intentos_envio
    FROM facturas f
    LEFT JOIN LATERAL (SELECT * FROM siat_facturas s WHERE s.id_factura = f.id ORDER BY s.id DESC LIMIT 1) sf ON true
    LEFT JOIN clientes c ON c.id = f.id_cliente
    WHERE f.numero_factura ILIKE ${like} OR f.id::text = ${t} OR f.cuf ILIKE ${like} OR sf.numero_recepcion ILIKE ${like} OR row_to_json(c)::text ILIKE ${like}
    ORDER BY f.id DESC LIMIT 25`);
  return { success: true, facturas };
});
