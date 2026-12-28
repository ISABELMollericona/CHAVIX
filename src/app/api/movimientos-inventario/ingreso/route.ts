import { NextResponse } from "next/server";
import { registrarIngreso } from "@/lib/inventario/movimientos";
import { requerir } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";
import { unaVez } from "@/lib/inventario/envio";

export async function POST(req: Request) {
  try {
    const u = await requerir("inventario_ingresos", "crear");
    let body: unknown = null;
    try { body = await req.json(); } catch { /* vacío */ }
    return await unaVez(req, async () => NextResponse.json({ success: true, ...(await registrarIngreso(u, body as never, req)) }));
  } catch (e) { return manejar(e); }
}
