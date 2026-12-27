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
  // Sin la clave no se toca nada (antes borraba el código guardado); para quitarlo se envía null explícito.
  if (!("codigo_producto_sin" in b)) return Response.json({ success: false, message: "Escriba el código SIAT" }, { status: 422 });
  const cod = b.codigo_producto_sin === null ? null : String(b.codigo_producto_sin).trim();
  if (cod !== null && (!cod || cod.length > 20)) return Response.json({ success: false, message: "El código SIAT debe tener de 1 a 20 caracteres" }, { status: 422 });
  // Solo códigos del catálogo SIN (si aún no se sincronizó, no se puede comprobar).
  if (cod !== null) {
    const [c] = await q(sql`SELECT count(*)::int AS total, count(*) FILTER (WHERE codigo_producto = ${cod})::int AS hay FROM siat_productos_servicios`);
    if (c?.total && !c.hay) return Response.json({ success: false, message: "Ese código no está en el catálogo del SIN. Elíjalo de la lista." }, { status: 422 });
  }
  const filas = await q(sql`UPDATE productos SET codigo_producto_sin = ${cod} WHERE id = ${Number(b.id_producto) || 0} RETURNING id`);
  if (!filas.length) return Response.json({ success: false, message: "Producto no encontrado" }, { status: 404 });
  return { success: true };
});
