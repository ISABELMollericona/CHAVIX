import { timingSafeEqual } from "node:crypto";

/** Vercel Cron envía `Authorization: Bearer ${CRON_SECRET}`. Devuelve una Response de error o null si es válido. */
export function verificarCron(req: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET no configurado" }, { status: 500 });
  const dado = Buffer.from(req.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${secret}`);
  if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) return Response.json({ error: "No autorizado" }, { status: 401 });
  return null;
}

/** Ejecuta la tarea, la audita y responde JSON (no lanza). */
export async function ejecutarCron(req: Request, nombre: string, tarea: () => Promise<Record<string, unknown>>) {
  const no = verificarCron(req);
  if (no) return no;
  const inicio = Date.now();
  try {
    const r = await tarea();
    return Response.json({ cron: nombre, ok: true, ms: Date.now() - inicio, ...r });
  } catch (e) {
    console.error(`cron ${nombre} falló`, e);
    return Response.json({ cron: nombre, ok: false, ms: Date.now() - inicio, error: (e as Error).message }, { status: 500 });
  }
}
