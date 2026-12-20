import { db } from "@/db";
import { auditoriaSistema } from "@/db/schema";

export async function registrarAuditoria(p: {
  idUsuario?: number | null; modulo: string; tabla?: string; registroId?: string | number;
  accion: string; antes?: unknown; despues?: unknown; req?: Request;
}) {
  await db.insert(auditoriaSistema).values({
    idUsuario: p.idUsuario ?? null, modulo: p.modulo, tabla: p.tabla,
    registroId: p.registroId != null ? String(p.registroId) : undefined,
    accion: p.accion, valoresAnteriores: p.antes as never, valoresNuevos: p.despues as never,
    ipAddress: p.req?.headers.get("x-forwarded-for") ?? undefined,
    userAgent: p.req?.headers.get("user-agent") ?? undefined,
  });
}
