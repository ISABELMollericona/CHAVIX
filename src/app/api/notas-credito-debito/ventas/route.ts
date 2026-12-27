import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

/** Facturas disponibles para elegir como "factura original" (equivale a NotaCreditoDebitoController@listarVentas; responde un arreglo). */
export const GET = con("ventas_notacredito_debito", "ver", async (_a, req) => {
  const s = new URL(req.url).searchParams;
  const ini = s.get("fecha_inicio") || null, fin = s.get("fecha_fin") || null;
  const campo = s.get("campo"), b = s.get("buscar");
  const like = b && campo ? `%${b}%` : null;
  const porNro = campo === "nro_factura" ? like : null, porNit = campo === "nit" ? like : null, porNombre = campo === "nombre" ? like : null;
  const rows = await q<any>(sql`
    SELECT f.id, (f.fecha_emision - interval '4 hours')::date::text AS fecha_bo, f.total, COALESCE(c.nit_ci, f.cliente_nit_ci, '1') AS nit, COALESCE(c.nombre, f.cliente_nombre, 'CONSUMIDOR FINAL') AS nombre
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente
    WHERE (${ini}::text IS NULL OR ${fin}::text IS NULL OR (f.fecha_emision >= ${ini}::date AND f.fecha_emision < ${fin}::date + 1))
      AND UPPER(COALESCE(f.estado, '')) <> 'ANULADA'
      AND (${porNro}::text IS NULL OR f.id::text ILIKE ${porNro})
      AND (${porNit}::text IS NULL OR COALESCE(c.nit_ci, f.cliente_nit_ci) ILIKE ${porNit})
      AND (${porNombre}::text IS NULL OR COALESCE(c.nombre, f.cliente_nombre) ILIKE ${porNombre})
    ORDER BY f.fecha_emision DESC NULLS LAST, f.id DESC LIMIT 200`);
  return rows.map((f) => {
    const fecha = f.fecha_bo ?? new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
    return { id: f.id, nro_factura: f.id, factura_id: f.id, fecha_factura: fecha, fecha, nit: f.nit, nombre_fiscal: f.nombre, nombre_cliente: f.nombre, cliente_nit: f.nit, cliente_nombre: f.nombre, total: Number(f.total ?? 0) };
  });
});
