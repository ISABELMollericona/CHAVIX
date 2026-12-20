import { NextResponse } from "next/server";
import { gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { estadisticas } from "@/lib/nucleo/auditoria";

export async function GET() {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const e = await estadisticas();
  const acciones = await db.select({ accion: auditoriaSistema.accion, count: sql<number>`count(*)::int` }).from(auditoriaSistema)
    .where(gte(auditoriaSistema.fechaAccion, e.hoyDate)).groupBy(auditoriaSistema.accion);
  const mods = await db.selectDistinct({ modulo: auditoriaSistema.modulo }).from(auditoriaSistema);
  return NextResponse.json({
    total_registros: e.total_registros, registros_hoy: e.hoy, registros_mes: e.mes, usuarios_activos: e.usuarios_activos,
    acciones_hoy: acciones, modulos_activos: mods.map((m) => m.modulo),
  });
}
