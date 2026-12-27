import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { listar, snake, suma } from "@/lib/compras/consultas";

const DIA = 86400000;
export async function GET(req: Request) {
  const a = await autorizar("compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes", "ver");
  if ("res" in a) return a.res;
  const cs = await listar(new URL(req.url).searchParams, true);
  // Fecha de hoy en Bolivia (UTC-4): de noche, la fecha UTC ya es la del día siguiente.
  const hoy = new Date(new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)).getTime();
  const out = cs.map((c) => {
    const dias = c.fechaFactura ? Math.floor(Math.abs(hoy - new Date(c.fechaFactura).getTime()) / DIA) : 0;
    const venc = c.fechaVencimiento ? new Date(c.fechaVencimiento).getTime() : null;
    const mora = Number(c.totalSaldo) > 0 && venc && hoy > venc ? Math.floor((hoy - venc) / DIA) : 0;
    return { ...snake(c), dias, dias_mora: mora, responsable_compra: c.responsableCompra };
  });
  return NextResponse.json({ compras: out, totales: { total_compras: cs.length, total: suma(cs, "totalPagar"), a_cuenta: suma(cs, "totalPagado"), saldo: suma(cs, "totalSaldo") } });
}
