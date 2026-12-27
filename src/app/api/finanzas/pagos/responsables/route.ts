import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json } from "@/lib/finanzas/http";

// Solo usuarios activos; basta el permiso de Finanzas (no hace falta "usuariosyroles").
export const GET = () => conAcceso("finanzas", "ver", async () => {
  const r = await db.execute(sql`SELECT id, trim(concat_ws(' ', nombre, apellidos)) AS nombre FROM usuarios WHERE COALESCE(estado, 1) = 1 ORDER BY 2`);
  return json(r.rows);
});
