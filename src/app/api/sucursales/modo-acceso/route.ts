import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { exigirCodigo } from "@/lib/comunes/guard-oculto";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { CFG_MODO_ACCESO, multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import { establecerConfig } from "@/lib/nucleo/configuraciones";
import { modoAcceso } from "@/lib/nucleo/sucursales";

export async function GET(req: Request) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  const sinCodigo = await exigirCodigo(a.ok.usuario.id, req);
  if (sinCodigo) return sinCodigo;
  return NextResponse.json({ success: true, modo_acceso: await modoAcceso() });
}

export async function POST(req: Request) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  const sinCodigo = await exigirCodigo(a.ok.usuario.id, req);
  if (sinCodigo) return sinCodigo;
  const b = await leerJson(req);
  if (!["asignacion", "libre"].includes(String(b.modo_acceso))) return validacion({ modo_acceso: ["El modo de acceso seleccionado es inválido."] });
  const antes = await modoAcceso();
  await establecerConfig(CFG_MODO_ACCESO, String(b.modo_acceso), "texto", "multisucursal", "Acceso a sucursales: asignacion (solo las asignadas) o libre (todas)");
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "sucursales", tabla: "configuraciones", registroId: 0, operacion: "MODO_ACCESO_SUCURSALES", antes: { modo_acceso: antes }, despues: { modo_acceso: b.modo_acceso } });
  return NextResponse.json({ success: true, message: "Modo de acceso guardado.", modo_acceso: b.modo_acceso });
}
