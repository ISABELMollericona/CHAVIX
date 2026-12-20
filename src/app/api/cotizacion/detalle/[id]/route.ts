import { con } from "@/lib/ventas/api";
import { detalle } from "@/lib/ventas/cotizaciones";
export const GET = con<{ id: string }>("ventas_cotizacion", "ver", async (_a, _r, p) => (await detalle(Number(p.id))) ?? Response.json({ message: "No encontrada" }, { status: 404 }));
