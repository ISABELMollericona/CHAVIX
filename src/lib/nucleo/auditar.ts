import { registrarAuditoria } from "@/lib/audit";

// Igual que AuditoriaService::limpiar(): nunca se guardan secretos en la bitácora.
const SECRETAS = ["password", "contrasena", "contraseña", "token", "api_key", "apikey", "secret", "clave", "cuis", "cufd", "authorization", "remember_token"];

export function limpiar(d: unknown): unknown {
  if (Array.isArray(d)) return d.map(limpiar);
  if (d && typeof d === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
      if (SECRETAS.some((s) => k.toLowerCase().includes(s))) continue;
      o[k] = limpiar(v);
    }
    return o;
  }
  return d;
}

/** Bitácora de operaciones sensibles. Nunca interrumpe la operación de negocio. */
export async function auditar(p: {
  req?: Request; idUsuario?: number | null; modulo: string; tabla: string; registroId?: number | string;
  operacion: string; antes?: unknown; despues?: unknown; accion?: "CREATE" | "UPDATE" | "DELETE" | "RESTORE" | string;
}) {
  try {
    await registrarAuditoria({
      idUsuario: p.idUsuario, modulo: p.modulo.slice(0, 100), tabla: p.tabla.slice(0, 100),
      registroId: p.registroId ?? 0, accion: p.accion ?? "UPDATE",
      antes: p.antes == null ? undefined : limpiar(p.antes),
      despues: { ...((limpiar(p.despues ?? {}) as object) ?? {}), operacion: p.operacion },
      req: p.req,
    });
  } catch (e) {
    console.warn("auditar: no se pudo registrar la operación", p.operacion, e);
  }
}
