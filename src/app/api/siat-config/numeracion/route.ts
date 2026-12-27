import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { exigirCodigo } from "@/lib/comunes/guard-oculto";
import { contadores, establecerContador } from "@/lib/comunes/numeracion-admin";
import { cargarCredenciales } from "@/lib/siat/credenciales-bd";

/** GET: configuraciones.ver. POST: configuraciones.editar, administrador y código del correo (como `acceso.avanzado`). */
export async function GET() {
  const a = await autorizar("configuraciones", "ver"); if ("res" in a) return a.res;
  await cargarCredenciales();
  try { return NextResponse.json({ success: true, ...(await contadores()), puede_editar: a.ok.can("configuraciones", "editar") }); }
  catch (e) { return NextResponse.json({ success: false, message: (e as Error).message }, { status: 422 }); }
}
export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar"); if ("res" in a) return a.res;
  const u = a.ok.usuario;
  if (!u.esAdmin) return NextResponse.json({ success: false, message: "Esta función es solo para administradores." }, { status: 403 });
  const sinCodigo = await exigirCodigo(u.id, req); if (sinCodigo) return sinCodigo;
  await cargarCredenciales();
  const b = (await req.json().catch(() => ({}))) as { ambiente?: number; ultimo?: number | null };
  const amb = Number(b.ambiente), ult = typeof b.ultimo === "number" ? b.ultimo : NaN; // "" o true no deben convertirse en 0 o 1
  const errores = await establecerContador(amb, ult, u.nombre);
  if (errores.length) return NextResponse.json({ success: false, message: "No se guardó nada.", errores }, { status: 422 });
  await registrarAuditoria({ idUsuario: u.id, modulo: "siat", tabla: "configuraciones", registroId: amb, accion: "GUARDAR_NUMERACION", despues: { ambiente: amb, ultimo: ult }, req });
  return NextResponse.json({ success: true, message: `Último número de factura guardado. La próxima factura será la ${ult + 1}.` });
}
