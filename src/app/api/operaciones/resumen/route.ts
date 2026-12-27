import { establecerConfig, obtenerConfig } from "@/lib/nucleo/configuraciones";
import { CLAVE_NUMERO, resumenDiario } from "@/lib/operaciones/resumen";
import { requerir } from "@/lib/inventario/acceso";
import { cuerpo, fail, manejar, ok } from "@/lib/inventario/http";

// El resumen reúne ventas y cajas de todas las sucursales: solo administradores.
async function soloAdmin() {
  const u = await requerir("reportes_ventas", "ver");
  return u.esAdmin;
}

export async function GET() {
  try {
    if (!(await soloAdmin())) return fail("Solo un administrador puede ver el resumen.", 403);
    return ok({ ...(await resumenDiario()), numero: (await obtenerConfig(CLAVE_NUMERO, "")) ?? "" });
  } catch (e) { return manejar(e); }
}

export async function POST(req: Request) {
  try {
    if (!(await soloAdmin())) return fail("Solo un administrador puede cambiar el número.", 403);
    const numero = String((await cuerpo(req)).numero ?? "").replace(/[^\d+]/g, "").slice(0, 20);
    await establecerConfig(CLAVE_NUMERO, numero, "texto", "reportes", "WhatsApp que recibe el resumen diario");
    return ok({ numero });
  } catch (e) { return manejar(e); }
}
