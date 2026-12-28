import { NextResponse } from "next/server";
import { registrarSalida } from "@/lib/inventario/movimientos";
import { requerir } from "@/lib/inventario/acceso";
import { cuerpo, manejar } from "@/lib/inventario/http";
import { unaVez } from "@/lib/inventario/envio";

export async function POST(req: Request) {
  try {
    const u = await requerir("inventario_salidas", "crear");
    const body = await cuerpo(req);
    return await unaVez(req, async () => {
      const r = await registrarSalida(u, body, req);
      return NextResponse.json({ success: true, data: r.data, message: r.message });
    });
  } catch (e) { return manejar(e); }
}
