import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { autorizarAdmin } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { activo } from "@/lib/comunes/acceso-avanzado";
import { asegurarTabla, cargarCredenciales, cifrar, descifrar } from "@/lib/siat/credenciales-bd";
import { ambienteOrNull, SERVICIOS, urlDe, type Servicio } from "@/lib/siat/config";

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
  // Del token solo salen sus 4 últimos caracteres y la fecha de vencimiento (si es un JWT legible).
  const toks = (await db.execute(sql`SELECT ambiente, token FROM siat_credenciales WHERE token IS NOT NULL`)).rows as { ambiente: number; token: string }[];
  for (const t of toks) {
    const claro = descifrar(t.token); if (!claro) continue;
    let vence: string | null = null, vencido = false;
    try { const exp = Number(JSON.parse(Buffer.from(claro.split(".")[1], "base64url").toString()).exp); if (exp) { vence = new Date(exp * 1000).toLocaleDateString("es-BO", { timeZone: "America/La_Paz" }); vencido = exp * 1000 < Date.now(); } } catch { /* sin fecha legible */ }
    const f = (r as Record<string, unknown>[]).find((x) => Number(x.ambiente) === Number(t.ambiente));
    if (f) Object.assign(f, { token_final: claro.slice(-4), vence, vencido });
  }
  const servicios = (Object.keys(SERVICIOS) as Servicio[]).map((id) => ({ id, nombre: SERVICIOS[id].path, urls: { 1: urlDe(id, 1), 2: urlDe(id, 2) } }));
  const historial = (await db.execute(sql`SELECT to_char(a.fecha_accion - interval '4 hours','DD/MM/YYYY HH24:MI') AS fecha, COALESCE(u.nombre, a.id_usuario::text) AS usuario, a.valores_nuevos AS datos
    FROM auditoria_sistema a LEFT JOIN usuarios u ON u.id = a.id_usuario WHERE a.accion = 'GUARDAR_CREDENCIALES' ORDER BY a.id DESC LIMIT 10`)).rows;
  return { success: true, activo: ambienteOrNull(), filas: r, frase: FRASE, servicios, historial };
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
