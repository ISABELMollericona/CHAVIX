import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { autenticado } from "@/lib/auth/guard";
import { filas, N } from "@/lib/reportes/q";


export async function GET() {
  const a = await autenticado();
  if ("res" in a) return a.res;
  const c = async (q: ReturnType<typeof sql>) => { try { return N((await filas(q))[0].n); } catch { return 0; } };
  const [ventas, clientes, productos, compras] = await Promise.all([
    c(sql`SELECT COUNT(*) AS n FROM facturas WHERE DATE(COALESCE(fecha_emision, fecha) - interval '4 hours') = (now() AT TIME ZONE 'America/La_Paz')::date AND estado <> 'ANULADA'`),
    c(sql`SELECT COUNT(*) AS n FROM clientes`),
    c(sql`SELECT COUNT(*) AS n FROM productos`),
    c(sql`SELECT COUNT(*) AS n FROM compras WHERE date_trunc('month', created_at) = date_trunc('month', NOW())`),
  ]);
  return NextResponse.json({ ventas, clientes, productos, compras });
}
