import { NextResponse } from "next/server";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { siatConfig } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { establecerConfig } from "@/lib/nucleo/configuraciones";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { ambienteActivo } from "@/lib/siat/config";
import { MARGEN_TOLERANCIA_MIN, renovarCufd } from "@/lib/siat/credenciales";

export const maxDuration = 60;

export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const b = await leerJson<{ pv?: unknown }>(req);
  const pv = Number(b.pv);
  if (b.pv === undefined || ![0, 1].includes(pv)) return validacion({ pv: ["El punto de venta debe ser 0 o 1."] });

  const amb = ambienteActivo();
  const donde = (extra: ReturnType<typeof eq>) => and(eq(siatConfig.codigoAmbiente, amb), extra);
  const [target] = await db.select().from(siatConfig).where(donde(eq(siatConfig.codigoPuntoVenta, String(pv)))).orderBy(desc(siatConfig.id)).limit(1);
  if (!target) return NextResponse.json({ success: false, message: `El Punto de Venta ${pv} no está registrado en SIAT. Habilítalo antes de poder emitir con él.` }, { status: 422 });
  if (!target.cuis?.trim()) return NextResponse.json({ success: false, message: `El Punto de Venta ${pv} no tiene CUIS asignado. No se puede activar.` }, { status: 422 });

  const previos = (await db.select({ id: siatConfig.id }).from(siatConfig).where(donde(eq(siatConfig.activo, true)))).map((x) => x.id);
  // En UNA sola sentencia: con dos (apagar y luego encender) había un instante sin configuración activa y el panel SIAT mostraba "Sin CUFD activo".
  await db.update(siatConfig).set({ activo: sql`(${siatConfig.id} = ${target.id})` }).where(donde(or(eq(siatConfig.activo, true), eq(siatConfig.id, target.id))!));

  let fila = target;
  const vence = target.fechaVigenciaCufd?.getTime() ?? 0;
  if (!target.cufd?.trim() || vence + MARGEN_TOLERANCIA_MIN * 60_000 < Date.now()) {
    const r = await renovarCufd(target, a.ok.usuario.id);
    if (!r.success) {
      // revertir: vuelven a quedar activas las configuraciones anteriores
      await db.update(siatConfig).set({ activo: previos.length ? sql`(${siatConfig.id} IN (${sql.join(previos.map((i) => sql`${i}`), sql`, `)}))` : sql`false` }).where(donde(or(eq(siatConfig.activo, true), eq(siatConfig.id, target.id))!));
      return NextResponse.json({ success: false, message: `No se pudo renovar el CUFD del PV ${pv}: ${r.mensaje || "error desconocido"}` }, { status: 502 });
    }
    fila = (await db.select().from(siatConfig).where(eq(siatConfig.id, target.id)))[0] ?? target;
  }
  await establecerConfig("siat_codigo_punto_venta", String(pv));
  await establecerConfig("siat_codigo_sucursal", String(fila.codigoSucursal ?? 0));
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "siat_config", registroId: target.id, operacion: "CAMBIAR_PUNTO_VENTA", antes: { activos: previos }, despues: { pv } });
  return NextResponse.json({
    success: true, pv, cufd_vigencia: fila.fechaVigenciaCufd ? fila.fechaVigenciaCufd.toISOString().slice(0, 16).replace("T", " ") : undefined,
    message: `Punto de Venta ${pv} activado. Las facturas ahora se emiten con este punto de venta.`,
  });
}
