import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { autorizarAdmin } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { activo } from "@/lib/comunes/acceso-avanzado";
import { asegurarTabla, cargarCredenciales, cifrar } from "@/lib/siat/credenciales-bd";
import { ambienteOrNull } from "@/lib/siat/config";

const FRASE = "PRODUCCION";
const no = (message: string, status = 422) => NextResponse.json({ success: false, message }, { status });
async function guard(req: Request) {
  const a = await autorizarAdmin(); if ("res" in a) return { res: a.res };
  if (!(await activo(a.ok.usuario.id, req.headers.get("user-agent")))) return { res: no("Se requiere el código enviado al correo.", 403) };
  return { u: a.ok.usuario };
}
/** El token nunca se devuelve: solo sus 4 últimos caracteres. */
async function estado() {
  await cargarCredenciales(true);
  const r = (await db.execute(sql`SELECT ambiente, codigo_sistema, nit, modalidad, token IS NOT NULL AS tiene_token, actualizado_por, to_char(updated_at - interval '4 hours','DD/MM/YYYY HH24:MI') AS cuando FROM siat_credenciales`)).rows;
  return { success: true, activo: ambienteOrNull(), filas: r, frase: FRASE };
}
export async function GET(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  await asegurarTabla();
  return NextResponse.json(await estado());
}
export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const b = (await req.json().catch(() => ({}))) as Record<string, string | boolean>;
  const amb = Number(b.ambiente), tk = String(b.token ?? "").trim().replace(/^TokenApi\s+/i, ""), cs = String(b.codigo_sistema ?? "").trim(),
    nit = String(b.nit ?? "").trim(), mod = Number(b.modalidad) || null, activar = b.activar === true;
  if (amb !== 1 && amb !== 2) return no("Ambiente no válido.");
  if (tk.length > 4096 || cs.length > 60) return no("Token o código de sistema demasiado largo.");
  if (nit && !/^\d{7,13}$/.test(nit)) return no("El NIT debe tener de 7 a 13 dígitos.");
  if (mod && mod !== 1 && mod !== 2) return no("Modalidad no válida (1 o 2).");
  if (activar && amb === 1 && b.frase !== FRASE) return no(`Para activar PRODUCCIÓN escriba ${FRASE}.`);
  await asegurarTabla();
  await db.execute(sql`INSERT INTO siat_credenciales (ambiente, token, codigo_sistema, nit, modalidad, actualizado_por)
    VALUES (${amb}, ${tk ? cifrar(tk) : null}, ${cs || null}, ${nit || null}, ${mod}, ${g.u.nombre})
    ON CONFLICT (ambiente) DO UPDATE SET token = COALESCE(EXCLUDED.token, siat_credenciales.token), codigo_sistema = COALESCE(EXCLUDED.codigo_sistema, siat_credenciales.codigo_sistema),
      nit = COALESCE(EXCLUDED.nit, siat_credenciales.nit), modalidad = COALESCE(EXCLUDED.modalidad, siat_credenciales.modalidad), actualizado_por = EXCLUDED.actualizado_por, updated_at = now()`);
  if (activar) await db.execute(sql`UPDATE siat_credenciales SET activo = (ambiente = ${amb})`);
  await db.execute(sql`UPDATE siat_config SET nit = COALESCE(${nit || null}, nit), codigo_sistema = COALESCE(${cs || null}, codigo_sistema),
    codigo_modalidad = COALESCE(${mod}, codigo_modalidad), updated_at = now() WHERE codigo_ambiente = ${amb}`);
  await registrarAuditoria({ idUsuario: g.u.id, modulo: "siat", tabla: "siat_credenciales", registroId: amb, accion: "GUARDAR_CREDENCIALES",
    despues: { ambiente: amb, activar, campos: [tk && "token", cs && "codigo_sistema", nit && "nit", mod && "modalidad"].filter(Boolean) }, req });
  return NextResponse.json({ ...(await estado()), message: "Guardado. No se contactó al SIN; renueve CUIS y CUFD." });
}
