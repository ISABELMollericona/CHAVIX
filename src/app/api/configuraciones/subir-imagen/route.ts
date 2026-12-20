import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { establecerConfig } from "@/lib/nucleo/configuraciones";

const PERMITIDAS = ["empresa_logo_path", "invoice_logo_path", "invoice_letter_background_path"];

/**
 * Vercel no tiene disco persistente: la imagen (máx. 2 MB) se guarda como data-URL en la propia
 * configuración en lugar de public/images/logos.
 */
export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const f = await req.formData();
  const clave = String(f.get("clave") ?? "");
  const img = f.get("imagen");
  if (!(img instanceof File)) return NextResponse.json({ success: false, error: "Validación fallida: No se envió ningún archivo." }, { status: 422 });
  if (!PERMITIDAS.includes(clave)) return NextResponse.json({ success: false, error: "Clave de imagen no permitida: " + clave }, { status: 422 });
  if (!img.type.startsWith("image/")) return NextResponse.json({ success: false, error: "Validación fallida: El archivo debe ser una imagen." }, { status: 422 });
  if (img.size > 2048 * 1024) return NextResponse.json({ success: false, error: "Validación fallida: La imagen no debe pesar más de 2048 kilobytes." }, { status: 422 });
  const url = `data:${img.type};base64,${Buffer.from(await img.arrayBuffer()).toString("base64")}`;
  await establecerConfig(clave, url);
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: 0, operacion: "SUBIR_IMAGEN", despues: { clave, bytes: img.size } });
  return NextResponse.json({ success: true, ruta: url, url, message: "Imagen subida exitosamente" });
}
