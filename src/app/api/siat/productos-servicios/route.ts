import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
export const GET = con("impuestos|configuraciones", "ver", async (_a, req) => {
  const b = new URL(req.url).searchParams.get("buscar") ?? "";
  const rows = await q(sql`SELECT * FROM siat_productos_servicios WHERE ${b} = '' OR descripcion_producto ILIKE ${"%" + b + "%"} OR codigo_producto::text ILIKE ${"%" + b + "%"} ORDER BY id LIMIT 200`);
  return { success: true, data: rows };
});
export const POST = con("impuestos|configuraciones", "editar", async (_a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  if (!b.id_producto) return Response.json({ success: false, message: "id_producto requerido" }, { status: 422 });
  await q(sql`UPDATE productos SET codigo_producto_sin = ${b.codigo_producto_sin ?? null} WHERE id = ${Number(b.id_producto)}`);
  return { success: true };
});
