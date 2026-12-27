import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { autenticado } from "@/lib/auth/guard";
import { filas, N } from "@/lib/reportes/q";


export async function GET() {
  const a = await autenticado();
  if ("res" in a) return a.res;
  // Si una consulta falla se omite esa cifra (queda "—" en pantalla) en vez de mostrar un 0 falso.
  const c = async (q: ReturnType<typeof sql>) => { try { return N((await filas(q))[0].n); } catch (e) { console.error("dashboard-stats", e); return undefined; } };
  const [ventas, clientes, productos, compras] = await Promise.all([
    c(sql`SELECT COUNT(*) AS n FROM facturas WHERE DATE(COALESCE(fecha_emision, fecha) - interval '4 hours') = (now() AT TIME ZONE 'America/La_Paz')::date AND COALESCE(estado, '') <> 'ANULADA'`),
    // No se borra nada: los inactivos y anulados siguen en la base, pero no se cuentan.
    c(sql`SELECT COUNT(*) AS n FROM clientes WHERE upper(COALESCE(estado, '')) NOT IN ('INACTIVO', '0')`),
    c(sql`SELECT COUNT(*) AS n FROM productos WHERE upper(COALESCE(estado, '')) NOT IN ('INACTIVO', '0')`),
    // Mes de Bolivia (UTC-4), por fecha de factura como en los reportes.
    c(sql`SELECT COUNT(*) AS n FROM compras WHERE COALESCE(estado, '') <> 'ANULADO'
      AND date_trunc('month', COALESCE(fecha_factura, (created_at - interval '4 hours')::date)) = date_trunc('month', now() AT TIME ZONE 'America/La_Paz')`),
  ]);
  return NextResponse.json({ ventas, clientes, productos, compras });
}
