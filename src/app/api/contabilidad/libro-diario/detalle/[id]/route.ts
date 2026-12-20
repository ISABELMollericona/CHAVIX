import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, err } from "@/lib/finanzas/http";
import { detallesDe } from "@/lib/finanzas/asientos";

export const GET = (_r: Request, ctx: { params: Promise<{ id: string }> }) =>
  conAcceso("contabilidad_plancuentas|contabilidad_librodiario|contabilidad_libromayor", "ver", async () => {
    const id = Number((await ctx.params).id);
    const r = await db.execute(sql`SELECT * FROM libro_diario WHERE id = ${id}`);
    if (!r.rows.length) return err("Asiento no encontrado", 404);
    const [asiento] = await detallesDe(r.rows as Record<string, unknown>[]);
    return json({ success: true, asiento });
  });
