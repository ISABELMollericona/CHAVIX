import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { listar, snake, suma } from "@/lib/compras/consultas";

export async function GET(req: Request) {
  const a = await autorizar("compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes", "ver");
  if ("res" in a) return a.res;
  const cs = await listar(new URL(req.url).searchParams, true);
  return NextResponse.json({
    compras: cs.map((c) => ({ ...snake(c), responsable_compra: c.responsableCompra })),
    totales: { total_compras: cs.length, importe: suma(cs, "importeTotal"), descuento: suma(cs, "descuento"), total: suma(cs, "totalPagar"), a_cuenta: suma(cs, "totalPagado"), saldo: suma(cs, "totalSaldo") },
  });
}
