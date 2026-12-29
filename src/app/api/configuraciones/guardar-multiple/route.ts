import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { MASCARA_SECRETO, esClaveMultisucursal, esClaveSecreta, esClaveSiatCentral } from "@/lib/nucleo/config-reglas";
import { establecerConfig, obtenerConfig } from "@/lib/nucleo/configuraciones";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { MENSAJE_ACTIVIDAD, actividadValida } from "@/lib/nucleo/actividad";

type Cfg = { clave: string; valor?: string | null; tipo?: string; grupo?: string; descripcion?: string };

export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const b = await leerJson<{ configuraciones?: Cfg[] }>(req);
  if (!Array.isArray(b.configuraciones) || b.configuraciones.some((c) => !c || typeof c.clave !== "string" || !c.clave))
    return validacion({ configuraciones: ["El campo configuraciones es obligatorio y cada una necesita su clave."] });

  for (const c of b.configuraciones) {
    if (esClaveSiatCentral(c.clave) && String(c.valor ?? "") !== String((await obtenerConfig(c.clave, "")) ?? ""))
      return NextResponse.json({ success: false, message: `La clave «${c.clave}» la administra la sección «Servicios SIAT (WSDL y QR)»; no se guardó nada.` }, { status: 422 });
  }
  const actividad = b.configuraciones.find((c) => c.clave === "actividad_economica");
  if (actividad && !actividadValida(String(actividad.valor ?? "")))
    return NextResponse.json({ success: false, message: MENSAJE_ACTIVIDAD }, { status: 422 });
  let guardados = 0;
  const cambios: Record<string, { antes: unknown; despues: unknown }> = {};
  for (const c of b.configuraciones) {
    if (esClaveMultisucursal(c.clave) || esClaveSiatCentral(c.clave)) continue;
    if (esClaveSecreta(c.clave) && String(c.valor ?? "") === MASCARA_SECRETO) continue;
    const antes = await obtenerConfig(c.clave, null);
    await establecerConfig(c.clave, c.valor == null ? "" : String(c.valor), c.tipo, c.grupo, c.descripcion);
    guardados++;
    if (antes !== (c.valor ?? "")) cambios[c.clave] = { antes: esClaveSecreta(c.clave) ? "***" : antes, despues: esClaveSecreta(c.clave) ? "***" : c.valor ?? "" };
  }
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: 0, operacion: "GUARDAR_CONFIGURACIONES", despues: { guardados, cambios } });
  return NextResponse.json({ success: true, message: `${guardados} configuraciones guardadas.` });
}
