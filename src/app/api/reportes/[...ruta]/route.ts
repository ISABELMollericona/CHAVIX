import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { csv } from "@/lib/reportes/q";
import { resumenVentas, listadoVentas, esVentas } from "@/lib/reportes/ventas";
import { resumenInventario, listadoInventario, opcionesFiltro, movimientosInv, entradasSalidas, caducidades, kardex } from "@/lib/reportes/inventario";
import { avanzados, Invalido } from "@/lib/reportes/avanzados";


type H = (p: URLSearchParams) => Promise<unknown>;
const ventas: Record<string, H> = { resumen: resumenVentas, listado: listadoVentas, es: esVentas };
const inventario: Record<string, H> = {
  resumen: resumenInventario, listado: listadoInventario, movimientos: movimientosInv, caducidades, kardex, es: entradasSalidas, "opciones-filtro": opcionesFiltro,
};
const EXPORTABLES: Record<string, string> = { "ventas-vendedor": "ventas-vendedor", top10: "top-10-productos", margenes: "margenes-ganancia", "sin-movimiento": "productos-sin-movimiento" };

function resolver(ruta: string[]): { modulo: string; fn: H } | null {
  if (ruta[0] === "ventas" && ventas[ruta[1]]) return { modulo: "reportes_ventas", fn: ventas[ruta[1]] };
  if (ruta[0] === "inventario" && inventario[ruta[1]]) return { modulo: "reportes_inventario", fn: inventario[ruta[1]] };
  if (ruta.length === 1 && avanzados[ruta[0]]) return { modulo: "reportes_avanzados", fn: avanzados[ruta[0]] };
  return null;
}
function error(e: unknown) {
  if (e instanceof Invalido) return NextResponse.json({ message: e.message, errors: { fecha: [e.message] } }, { status: 422 });
  console.error(e);
  return NextResponse.json({ success: false, message: "Error interno del servidor" }, { status: 500 });
}

export async function GET(req: Request, ctx: { params: Promise<{ ruta: string[] }> }) {
  const { ruta } = await ctx.params;
  const r = resolver(ruta);
  if (!r) return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  const a = await autorizar(r.modulo, "ver");
  if ("res" in a) return a.res;
  try { return NextResponse.json(await r.fn(new URL(req.url).searchParams)); } catch (e) { return error(e); }
}

/** POST /api/reportes/exportar — CSV del reporte pedido (tipo, formato, fecha_inicio, fecha_fin). */
export async function POST(req: Request, ctx: { params: Promise<{ ruta: string[] }> }) {
  const { ruta } = await ctx.params;
  if (ruta.join("/") !== "exportar") return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  const a = await autorizar("reportes_avanzados", "descargar");
  if ("res" in a) return a.res;
  try {
    const b = (await req.json().catch(() => ({}))) as Record<string, string>;
    const url = new URL(req.url).searchParams;
    const g = (k: string) => b[k] ?? url.get(k) ?? "";
    if (g("formato") === "excel") return NextResponse.json({ error: "Excel export coming soon" });
    const clave = EXPORTABLES[g("tipo")];
    const p = new URLSearchParams({ fecha_inicio: g("fecha_inicio"), fecha_fin: g("fecha_fin") });
    const res = clave ? ((await avanzados[clave](p)) as { data: Record<string, unknown>[] }) : { data: [] };
    const data = res.data ?? [];
    const cab = data.length ? Object.keys(data[0]) : ["datos"];
    const cuerpo = csv(cab, data.map((f) => cab.map((c) => f[c])));
    return new NextResponse(cuerpo, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="reporte_${g("tipo")}_${new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)}.csv"` } });
  } catch (e) { return error(e); }
}
