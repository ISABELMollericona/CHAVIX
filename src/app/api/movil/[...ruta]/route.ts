import { despachar } from "@/lib/movil/rutas";

// API de la app móvil: mismas URLs que routes/api-movil.php (prefijo /api/movil). Ver src/lib/movil/rutas.ts.
type Ctx = { params: Promise<{ ruta: string[] }> };
const manejar = async (req: Request, { params }: Ctx) => despachar(req, (await params).ruta);
export const GET = manejar, POST = manejar, PUT = manejar, DELETE = manejar, PATCH = manejar;
