import { sql } from "drizzle-orm";
import { db } from "@/db";
import { con } from "@/lib/ventas/api";

/** Historial de ventas (facturas/notas de venta) con filtros; el detalle fiscal y anulaciones los atiende el módulo SIAT. */
export const GET = con("ventas_facturacion|ventas_historial", "ver", async (_a, req) => {
  const q = new URL(req.url).searchParams;
  const buscar = q.get("buscar")?.trim() ? `%${q.get("buscar")!.trim()}%` : null;
  const desde = q.get("fecha_desde"), hasta = q.get("fecha_hasta"), estado = q.get("estado");
  const r = (await db.execute(sql`SELECT f.id, f.numero_factura, f.fecha_emision, f.total, f.estado, f.estado_siat, f.forma_pago, f.id_caja_sesion,
      COALESCE(c.nombre, f.cliente_nombre) AS cliente, COALESCE(c.nit_ci, f.cliente_nit_ci) AS nit_ci, u.nombre AS usuario
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente LEFT JOIN usuarios u ON u.id = f.id_usuario
    WHERE (${buscar}::text IS NULL OR f.numero_factura ILIKE ${buscar} OR c.nombre ILIKE ${buscar} OR c.nit_ci ILIKE ${buscar})
      AND (${desde}::text IS NULL OR (f.fecha_emision - interval '4 hours')::date >= ${desde}::date) AND (${hasta}::text IS NULL OR (f.fecha_emision - interval '4 hours')::date <= ${hasta}::date)
      AND (${estado}::text IS NULL OR f.estado = ${estado})
    ORDER BY f.id DESC LIMIT 200`)) as unknown as { rows: object[] };
  return { success: true, data: r.rows };
});
