import { NextResponse } from "next/server";
import { autenticado } from "@/lib/auth/guard";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";

/** Datos del negocio (logo, NIT, dirección…) para armar en el navegador los informes en hoja carta. */
export async function GET() {
  const a = await autenticado();
  if ("res" in a) return a.res;
  return NextResponse.json(await datosEmpresaImpresion());
}
