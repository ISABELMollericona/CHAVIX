import { NextResponse } from "next/server";
import { lt } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";

export async function POST(req: Request) {
  const a = await autorizar("administracion_auditoria", "estado");
  if ("res" in a) return a.res;
  const limite = new Date(); limite.setFullYear(limite.getFullYear() - 1);
  const borrados = await db.delete(auditoriaSistema).where(lt(auditoriaSistema.fechaAccion, limite)).returning({ id: auditoriaSistema.id });
  // La propia limpieza queda registrada (la bitácora no puede borrarse sin dejar rastro).
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "administracion_auditoria", tabla: "auditoria_sistema", registroId: 0, operacion: "LIMPIAR_AUDITORIA_ANTIGUA", accion: "DELETE", despues: { eliminados: borrados.length, anteriores_a: limite.toISOString() } });
  return NextResponse.json({ success: true, message: `Se eliminaron ${borrados.length} registros de auditoría antigua` });
}
