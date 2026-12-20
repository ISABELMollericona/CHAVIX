import { NextResponse } from "next/server";
import { registrarDevolucionCliente } from "@/lib/inventario/movimientos";
import { requerir } from "@/lib/inventario/acceso";
import { cuerpo, manejar } from "@/lib/inventario/http";

export async function POST(req: Request) {
  try { const u = await requerir("inventario_movimientos", "crear"); return NextResponse.json({ success: true, ...(await registrarDevolucionCliente(u, await cuerpo(req), req)) }); } catch (e) { return manejar(e); }
}
