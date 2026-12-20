import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { leerJson, validacion } from "@/lib/nucleo/http";
import * as T from "@/lib/comunes/test-permisos";

type Ctx = { params: Promise<{ ruta: string[] }> };
const no = () => NextResponse.json({ message: "No encontrado." }, { status: 404 });

async function pre() {
  if (!T.diagnosticoActivo()) return { res: no() };
  return autorizar("usuariosyroles", "ver");
}

export async function GET(_req: Request, { params }: Ctx) {
  const a = await pre(); if ("res" in a) return a.res;
  const [r0, r1] = (await params).ruta;
  if (r0 === "usuarios") return NextResponse.json(await T.listarUsuarios());
  if (r0 === "reporte-permisos") return NextResponse.json(await T.reportePermisos());
  if (r0 === "usuario" && r1) {
    const d = await T.pruebasUsuario(Number(r1));
    return d ? NextResponse.json(d) : NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  }
  return no();
}

export async function POST(req: Request, { params }: Ctx) {
  const a = await pre(); if ("res" in a) return a.res;
  const r0 = (await params).ruta[0];
  const aud = (accion: string, despues?: unknown) => registrarAuditoria({ idUsuario: a.ok.usuario.id, modulo: "test_permisos", accion, despues, req });
  if (r0 === "ejecutar") { await aud("EJECUTAR_PRUEBAS"); return NextResponse.json(await T.ejecutarPruebas()); }
  const b = await leerJson<{ usuario_id?: number; modulo?: string; accion?: string }>(req);
  const uid = Number(b.usuario_id);
  if (!Number.isInteger(uid) || uid < 1) return validacion({ usuario_id: ["El campo usuario id es obligatorio."] });
  if (r0 === "simular-acceso") {
    if (!b.modulo) return validacion({ modulo: ["El campo modulo es obligatorio."] });
    if (!T.ACCIONES.includes(String(b.accion))) return validacion({ accion: ["El campo accion es inválido."] });
    const d = await T.simularAcceso(uid, b.modulo, String(b.accion));
    await aud("SIMULAR_ACCESO", { uid, modulo: b.modulo, accion: b.accion });
    return d ? NextResponse.json(d) : validacion({ usuario_id: ["El usuario seleccionado no existe."] });
  }
  if (r0 === "test-seguridad") {
    const d = await T.testSeguridad(uid);
    await aud("TEST_SEGURIDAD", { uid });
    return d ? NextResponse.json(d) : validacion({ usuario_id: ["El usuario seleccionado no existe."] });
  }
  return no();
}
