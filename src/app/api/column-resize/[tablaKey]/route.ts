import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { columnResizes } from "@/db/schema";
import { autenticado } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { leerJson } from "@/lib/nucleo/http";

type Ctx = { params: Promise<{ tablaKey: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const a = await autenticado();
  if ("res" in a) return a.res;
  const { tablaKey } = await params;
  try {
    const r = await db.select({ k: columnResizes.columnaTitulo, w: columnResizes.ancho }).from(columnResizes)
      .where(and(eq(columnResizes.idUsuario, a.ok.usuario.id), eq(columnResizes.tablaKey, tablaKey)));
    return NextResponse.json({ ok: true, data: r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: Ctx) {
  const a = await autenticado();
  if ("res" in a) return a.res;
  const { tablaKey } = await params;
  const body = await leerJson<{ columnas?: { k?: string; w?: number }[] }>(req);
  const cols = body.columnas;
  if (!Array.isArray(cols) || cols.length === 0) return NextResponse.json({ ok: false, error: "Payload vacío" }, { status: 422 });
  try {
    const guardadas: { k: string; w: number }[] = [];
    for (const c of cols) {
      if (!c?.k || c.w == null) continue;
      const w = Math.round(Number(c.w));
      if (!Number.isFinite(w) || w <= 0) continue;
      await db.insert(columnResizes).values({ idUsuario: a.ok.usuario.id, tablaKey, columnaTitulo: String(c.k).slice(0, 200), ancho: w })
        .onConflictDoUpdate({ target: [columnResizes.idUsuario, columnResizes.tablaKey, columnResizes.columnaTitulo], set: { ancho: w, updatedAt: new Date() } });
      guardadas.push({ k: String(c.k), w });
    }
    await registrarAuditoria({ idUsuario: a.ok.usuario.id, modulo: "ui", tabla: "column_resizes", registroId: tablaKey, accion: "GUARDAR_ANCHOS", despues: guardadas, req });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
