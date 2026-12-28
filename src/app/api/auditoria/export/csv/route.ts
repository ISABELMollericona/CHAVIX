import { aLaPaz } from "@/lib/siat/tiempo";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema, usuarios } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { condiciones } from "@/lib/nucleo/auditoria";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export async function GET(req: Request) {
  const a = await autorizar("administracion_auditoria", "descargar");
  if ("res" in a) return a.res;
  const sp = new URL(req.url).searchParams;
  const filas = await db.select({ id: auditoriaSistema.id, u: usuarios.nombre, modulo: auditoriaSistema.modulo, tabla: auditoriaSistema.tabla, accion: auditoriaSistema.accion, ip: auditoriaSistema.ipAddress, f: auditoriaSistema.fechaAccion })
    .from(auditoriaSistema).leftJoin(usuarios, eq(usuarios.id, auditoriaSistema.idUsuario))
    .where(condiciones({ fecha_desde: sp.get("fecha_desde"), fecha_hasta: sp.get("fecha_hasta"), accion: sp.get("accion"), modulo: sp.get("modulo") })).orderBy(desc(auditoriaSistema.fechaAccion));
  const lineas = [["ID", "Usuario", "Módulo", "Tabla", "Acción", "IP", "Fecha"].map(csv).join(";")];
  for (const r of filas) lineas.push([r.id, r.u ?? "N/A", r.modulo, r.tabla, r.accion, r.ip, aLaPaz(r.f).toISOString().replace("T", " ").slice(0, 19)].map(csv).join(";"));
  const nombre = `auditoria_${aLaPaz().toISOString().replace(/[-:T]/g, "").slice(0, 14)}.csv`;
  return new NextResponse("\uFEFF" + lineas.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}"` } });
}
