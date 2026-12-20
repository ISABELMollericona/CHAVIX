import { con } from "@/lib/ventas/api";
import { detalleSesion } from "@/lib/ventas/caja";
export const GET = con<{ id: string }>("ventas_cajayarqueo", "ver", async (_a, _r, p) => detalleSesion(Number(p.id)));
