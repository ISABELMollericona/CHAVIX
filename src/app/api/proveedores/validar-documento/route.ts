import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { leerJson } from "@/lib/nucleo/http";
import { validarDocumento } from "@/lib/compras/proveedor";

export async function POST(req: Request) {
  const a = await autorizar("compras_proveedores|compras_pedidos|compras_registrodecompra", "ver");
  if ("res" in a) return a.res;
  const d = await leerJson<{ tipo_documento?: string; numero_documento?: string }>(req);
  const errores = validarDocumento(d.tipo_documento ?? "", d.numero_documento ?? "");
  return NextResponse.json({ success: !errores.length, valido: !errores.length, errores });
}
