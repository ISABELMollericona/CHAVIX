import { con } from "@/lib/ventas/api";
import { lotesDeProducto } from "@/lib/ventas/pos";
export const GET = con<{ idProducto: string }>("ventas_facturacion", "ver", async (_a, _r, p) =>
  (await lotesDeProducto(Number(p.idProducto))) ?? Response.json({ success: false, message: "Producto no encontrado", lotes: [], stock_total: 0 }, { status: 404 }));
