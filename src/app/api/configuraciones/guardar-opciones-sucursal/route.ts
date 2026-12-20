import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { establecerConfig } from "@/lib/nucleo/configuraciones";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";

export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const b = await leerJson<{ precios_habilitado?: unknown; precios_sucursales?: unknown }>(req);
  if (b.precios_habilitado === undefined) return validacion({ precios_habilitado: ["El campo precios habilitado es obligatorio."] });
  if (!Array.isArray(b.precios_sucursales)) return validacion({ precios_sucursales: ["El campo precios sucursales debe estar presente."] });
  const hab = b.precios_habilitado === true || b.precios_habilitado === 1 || b.precios_habilitado === "1" || b.precios_habilitado === "true";
  const ids = [...new Set((b.precios_sucursales as unknown[]).map((x) => Math.trunc(Number(x))))];
  await establecerConfig("precios_sucursal_habilitado", hab ? "1" : "0", "booleano", "multisucursal", "Usar precios de venta diferentes por sucursal");
  await establecerConfig("precios_sucursal_lista", JSON.stringify(ids), "json", "multisucursal", "Sucursales que manejan precio propio (las demás usan el precio general)");
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: 0, operacion: "OPCIONES_SUCURSAL", despues: { precios_habilitado: hab, precios_sucursales: ids } });
  return NextResponse.json({ success: true, message: "Opciones de sucursal guardadas." });
}
