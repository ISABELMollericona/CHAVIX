import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { enviarCorreo } from "@/lib/mail/enviar";

/** Único camino de correo de la app: src/lib/mail/enviar.ts (SMTP por variables de entorno). */
export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const b = await leerJson<{ correo?: string }>(req);
  const correo = String(b.correo ?? "").trim();
  if (!correo) return validacion({ correo: ["El campo correo es obligatorio."] });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return validacion({ correo: ["El campo correo debe ser una dirección de correo válida."] });
  const empresa = (await obtenerConfig("empresa_nombre", "CHAVIX")) || "CHAVIX";
  const r = await enviarCorreo({
    para: correo, asunto: `Correo de prueba — ${empresa}`,
    html: "<p>Este es un correo de prueba enviado desde <strong>Configuraciones → Modo Pruebas de Correo</strong>. Si lo recibiste, las credenciales SMTP configuradas funcionan correctamente.</p>",
  });
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: 0, operacion: "PROBAR_CORREO", despues: { ok: r.ok } });
  return NextResponse.json({
    success: r.ok, detalle: r.ok ? null : r.error ?? null,
    message: r.ok ? "Correo de prueba enviado correctamente." : `No se pudo enviar. ${r.error ?? "Revisa SMTP_HOST/SMTP_USER/SMTP_PASS/MAIL_FROM en las variables de entorno."}`,
  });
}
