import { con } from "@/lib/ventas/api";
import { sesionActual } from "@/lib/ventas/caja";
export const GET = con(null, "ver", async (a) => ({ sesion: await sesionActual(a.usuario.id) }));
