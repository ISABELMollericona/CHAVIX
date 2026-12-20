import { NextResponse } from "next/server";
import { listarMovimientos } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const q = Object.fromEntries(new URL(req.url).searchParams);
    const r = await listarMovimientos({ fecha_inicio: q.fecha_inicio, fecha_fin: q.fecha_fin }, (await usuarioActual())?.sucursalId);
    return NextResponse.json({ message: "Exportación de movimientos", data: r.data, total: r.total });
  } catch (e) { return manejar(e); }
}
