import { NextResponse } from "next/server";
import { auditar } from "@/lib/nucleo/auditar";
import { autorizar } from "@/lib/auth/guard";
import { MASCARA_SECRETO, esClaveMultisucursal, esClaveSecreta, esClaveSiatCentral } from "@/lib/nucleo/config-reglas";
import { establecerConfig, obtenerConfig } from "@/lib/nucleo/configuraciones";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { MENSAJE_ACTIVIDAD, actividadValida } from "@/lib/nucleo/actividad";

export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const b = await leerJson<Record<string, unknown>>(req);
  const clave = String(b.clave ?? "");
  if (!clave) return validacion({ clave: ["El campo clave es obligatorio."] });
  if (clave.length > 100) return validacion({ clave: ["El campo clave no debe ser mayor a 100 caracteres."] });
  const valor = b.valor == null ? "" : String(b.valor);

  if (esClaveSecreta(clave) && valor === MASCARA_SECRETO)
    return NextResponse.json({ success: true, message: "Sin cambios (el valor secreto no se modificó)." });
  if (esClaveMultisucursal(clave))
    return NextResponse.json({ success: false, message: "Esta clave la administra el modo multisucursal; no se puede editar como un campo suelto." }, { status: 422 });
  if (clave === "actividad_economica" && !actividadValida(valor))
    return NextResponse.json({ success: false, message: MENSAJE_ACTIVIDAD }, { status: 422 });
  const antes = await obtenerConfig(clave, "");
  if (esClaveSiatCentral(clave) && valor !== String(antes ?? ""))
    return NextResponse.json({ success: false, message: "Esta clave la administra la sección «Servicios SIAT (WSDL y QR)» de Configuraciones, que valida la coherencia entre ambiente y URLs. No se puede editar como un campo suelto." }, { status: 422 });

  const config = await establecerConfig(clave, valor, (b.tipo as string) ?? "texto", (b.grupo as string) ?? "general", (b.descripcion as string) ?? null);
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: config.id, operacion: "GUARDAR_CONFIGURACION",
    antes: { clave, valor: esClaveSecreta(clave) ? "***" : antes }, despues: { clave, valor: esClaveSecreta(clave) ? "***" : valor } });
  return NextResponse.json({ success: true, message: "Configuración guardada correctamente.", config });
}
