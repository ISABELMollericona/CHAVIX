import { NextResponse } from "next/server";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";

export async function POST(req: Request) {
  const a = await autorizar("administracion_auditoria", "estado");
  if ("res" in a) return a.res;
  const limite = new Date(); limite.setFullYear(limite.getFullYear() - 1);
  const archivados = await db.update(auditoriaSistema).set({ archivado: 1 })
    .where(and(lt(auditoriaSistema.fechaAccion, limite), eq(auditoriaSistema.archivado, 0))).returning({ id: auditoriaSistema.id });
  // La bitácora no se borra: lo antiguo se archiva y el archivado también queda registrado.
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "administracion_auditoria", tabla: "auditoria_sistema", registroId: 0, operacion: "ARCHIVAR_AUDITORIA_ANTIGUA", accion: "ARCHIVAR", despues: { archivados: archivados.length, anteriores_a: limite.toISOString() } });
  return NextResponse.json({ success: true, message: `Se archivaron ${archivados.length} registros de auditoría antigua` });
}
