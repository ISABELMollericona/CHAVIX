import { con } from "@/lib/ventas/api";
import { productosPos } from "@/lib/ventas/pos";
/** GET /api/ventas/productos?search=&solo_tienda=1&solo_activos=1 (original: /api/productos de VentasController::apiProductos). */
export const GET = con("ventas_facturacion|ventas_cotizacion", "ver", async (_a, req) => {
  const q = new URL(req.url).searchParams;
  return productosPos({ search: q.get("search"), solo_tienda: !!q.get("solo_tienda"), solo_activos: q.get("solo_activos") === "1" || q.get("solo_activos") === "true" });
});
