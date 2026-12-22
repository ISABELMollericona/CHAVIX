import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { COOKIE_LICENCIA, consultarLicencia, equipoDe, guardarEquipo, licenciaActiva, nuevoEquipo, sellar } from "@/lib/licencia";

// Pública (se usa antes de iniciar sesión). La usa la página /licencia; el .exe/.apk se identifica con x-device-id.
const Cuerpo = z.object({
  accion: z.enum(["estado", "solicitar"]),
  nombre: z.string().trim().max(120).optional(),
  cliente: z.string().trim().max(120).optional(),
});

const tipoDe = (ua: string) =>
  /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? "tablet" : /Mobi|iPhone|Android/i.test(ua) ? "celular" : /Electron/i.test(ua) ? "escritorio" : "web";

export async function POST(req: NextRequest) {
  if (!licenciaActiva()) return NextResponse.json({ activa: false, valid: true, estado: "desactivada", message: "La licencia por equipo está desactivada." });
  // Exigir JSON impide que un formulario de otro sitio envíe solicitudes.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json({ message: "Petición inválida." }, { status: 415 });
  const p = Cuerpo.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ message: "Petición inválida." }, { status: 400 });

  const conocido = equipoDe(req);
  const id = conocido ?? nuevoEquipo();
  const ua = req.headers.get("user-agent") ?? "";
  const cliente = process.env.LICENCIA_CLIENTE || process.env.NOMBRE_COMERCIAL_NEGOCIO || p.data.cliente;
  const c = await consultarLicencia(p.data.accion, id, p.data.accion === "solicitar"
    ? { cliente, nombre: p.data.nombre, tipo: tipoDe(ua), so: ua.slice(0, 160) }
    : {});

  const res = NextResponse.json({
    activa: true,
    valid: c.valid,
    estado: c.estado,
    message: c.message,
    vence_en: c.vence_en,
    codigo: id.slice(0, 8).toUpperCase(),
    pideCliente: !(process.env.LICENCIA_CLIENTE || process.env.NOMBRE_COMERCIAL_NEGOCIO),
  });
  guardarEquipo(res, id);
  if (c.respondio && c.valid) sellar(res, id, c.vence_en);
  else if (c.respondio) res.cookies.delete(COOKIE_LICENCIA);
  return res;
}
