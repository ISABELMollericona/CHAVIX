import { con } from "@/lib/ventas/api";
import { ventasSesionActual } from "@/lib/ventas/caja";
export const GET = con(null, "ver", async (a) => ventasSesionActual(a.usuario.id));
