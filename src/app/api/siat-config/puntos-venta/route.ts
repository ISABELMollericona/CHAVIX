import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { autorizarAdmin } from "@/lib/auth/guard";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { siatConfig } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
export async function GET() {
  const a = await autorizarAdmin(); if ("res" in a) return a.res;
  const rows = await db.select({ id: siatConfig.id, codigoPuntoVenta: siatConfig.codigoPuntoVenta, codigoSucursal: siatConfig.codigoSucursal, activo: siatConfig.activo }).from(siatConfig);
  return NextResponse.json({ success: true, data: rows });
}
export async function POST(req: Request) {
  const a = await autorizarAdmin(); if ("res" in a) return a.res;
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const [r] = await db.insert(siatConfig).values({ codigoPuntoVenta: String(b.codigo_punto_venta ?? 0), codigoSucursal: String(b.codigo_sucursal ?? 0), activo: true } as typeof siatConfig.$inferInsert).returning();
  await registrarAuditoria({ idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "siat_config", registroId: r.id, accion: "CREAR", despues: r, req });
  return NextResponse.json({ success: true, data: r });
}
