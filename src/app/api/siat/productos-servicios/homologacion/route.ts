import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

export const maxDuration = 30;

export const GET = con("impuestos|configuraciones", "ver", async () => {
  const rows = await q(sql`SELECT id, codigo, "Nombre_generico" AS nombre_generico, "Nombre_comercial" AS nombre_comercial, codigo_producto_sin
    FROM productos WHERE estado = 'ACTIVO' ORDER BY "Nombre_generico", "Nombre_comercial" LIMIT 2000`);
  return { success: true, data: rows };
});
