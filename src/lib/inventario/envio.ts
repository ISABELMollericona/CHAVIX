import { sql } from "drizzle-orm";
import { db } from "@/db";
import { fail } from "./http";

/**
 * Si la pantalla repite un envío (se cortó la señal y se vuelve a pulsar Guardar) no se guarda dos veces.
 * La marca llega en la cabecera x-envio; sin ella se trabaja como siempre.
 */
export async function unaVez(req: Request, tarea: () => Promise<Response>): Promise<Response> {
  const id = req.headers.get("x-envio")?.slice(0, 80);
  if (!id) return tarea();
  // Una marca que quedó a medias hace más de 5 minutos (servidor caído) se puede volver a usar.
  const nueva = (await db.execute(sql`INSERT INTO envios_unicos (id) VALUES (${id})
    ON CONFLICT (id) DO UPDATE SET creado = now() WHERE envios_unicos.hecho = false AND envios_unicos.creado < now() - interval '5 minutes'
    RETURNING id`)) as unknown as { rows: unknown[] };
  if (!nueva.rows.length) return fail("Esto ya se envió. Revisa el historial antes de repetirlo.", 409);
  let res: Response | undefined;
  try {
    res = await tarea();
    return res;
  } finally {
    if (res?.ok) await db.execute(sql`UPDATE envios_unicos SET hecho = true WHERE id = ${id}`);
    else await db.execute(sql`DELETE FROM envios_unicos WHERE id = ${id}`);
  }
}
