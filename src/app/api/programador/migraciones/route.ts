import { NextResponse } from "next/server";
import { duenoActual, mismoOrigen, noExiste, tienePase } from "@/lib/programador/acceso";
import { aplicar, estado, mensajeSeguro } from "@/lib/programador/migraciones";
import { auditar } from "@/lib/nucleo/auditar";

export const maxDuration = 60;

async function permitido() {
  const u = await duenoActual();
  if (!u) return { res: noExiste() };
  if (!(await tienePase(u.id))) {
    return { res: NextResponse.json({ success: false, message: "Vuelve a escribir la clave de programador.", codigo: "SIN_PASE" }, { status: 403 }) };
  }
  return { u };
}

const fallo = (e: unknown) => NextResponse.json({ success: false, message: mensajeSeguro(e) }, { status: 500 });

export async function GET() {
  const p = await permitido();
  if (!p.u) return p.res;
  try {
    return NextResponse.json({ success: true, ...(await estado()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fallo(e);
  }
}

export async function POST(req: Request) {
  const p = await permitido();
  if (!p.u) return p.res;
  if (!mismoOrigen(req)) return noExiste();
  const cuerpo = (await req.json().catch(() => null)) as { confirmar?: unknown; ids?: unknown } | null;
  if (cuerpo?.confirmar !== true || !Array.isArray(cuerpo.ids)) {
    return NextResponse.json({ success: false, message: "Falta la confirmación." }, { status: 400 });
  }
  try {
    const r = await aplicar(cuerpo.ids.map(String), p.u.email);
    if ("error" in r) return NextResponse.json({ success: false, message: r.error }, { status: 409 });
    await auditar({ req, idUsuario: p.u.id, modulo: "programador", tabla: "programador_migraciones", operacion: "APLICAR_MIGRACIONES", despues: { resultados: r.resultados } });
    return NextResponse.json({ success: r.resultados.every((x) => x.ok), resultados: r.resultados });
  } catch (e) {
    return fallo(e);
  }
}
