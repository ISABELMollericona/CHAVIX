import { NextResponse } from "next/server";
import { guardaPanelOculto } from "@/lib/comunes/guard-oculto";
import { registrarAuditoria } from "@/lib/audit";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { FRASE, idsDesde, renumerar } from "@/lib/comunes/numeracion-admin";

const falla = (errores: string[]) => NextResponse.json({ success: false, message: "No se guardó nada.", errores }, { status: 422 });

export async function POST(req: Request) {
  const a = await guardaPanelOculto(req); if ("res" in a) return a.res;
  const b = await leerJson<{ modo?: string; ids?: unknown[]; numero?: unknown; motivo?: string; confirmacion?: string; vista_previa?: unknown }>(req);
  const modo = String(b.modo ?? "");
  const ids0 = Array.isArray(b.ids) ? b.ids.map(Number) : [];
  const numero = Number(b.numero);
  const motivo = String(b.motivo ?? "").trim();
  const e: Record<string, string[]> = {};
  if (!["uno", "consecutivo", "desde"].includes(modo)) e.modo = ["El modo es inválido."];
  if (!ids0.length || ids0.length > 200 || ids0.some((i) => !Number.isInteger(i) || i < 1)) e.ids = ["Seleccione entre 1 y 200 facturas."];
  if (!Number.isInteger(numero) || numero < 1 || numero > 2000000000) e.numero = ["El número debe ser un entero entre 1 y 2000000000."];
  if (motivo.length < 3 || motivo.length > 200) e.motivo = ["El motivo debe tener entre 3 y 200 caracteres."];
  if (Object.keys(e).length) return validacion(e);

  const soloVista = b.vista_previa === true || b.vista_previa === 1 || b.vista_previa === "1" || b.vista_previa === "true";
  if (!soloVista && String(b.confirmacion ?? "").trim() !== FRASE) return falla([`Para confirmar escriba exactamente «${FRASE}».`]);

  let ids = [...new Set(ids0)].sort((x, y) => x - y);
  if (modo === "uno" && ids.length !== 1) return falla(["El modo «uno» admite una sola factura seleccionada."]);
  if (modo === "desde") {
    if (ids.length !== 1) return falla(["El modo «desde esta en adelante» admite una sola factura: la que será la primera."]);
    const inicio = ids[0];
    ids = await idsDesde(inicio);
    if (!ids.includes(inicio)) return falla(["La factura elegida no se puede renumerar (el SIN ya la procesó o no es una factura SIAT)."]);
  }
  const asig: Record<number, number> = {};
  ids.forEach((id, i) => { asig[id] = numero + i; });

  const u = a.ok.usuario;
  const r = await renumerar(asig, u.nombre || String(u.id), motivo, soloVista, modo === "desde");
  if (soloVista) return NextResponse.json({ success: r.ok, vista_previa: true, cantidad: ids.length, plan: r.ok ? r.cambios : [], errores: r.errores }, { status: r.ok ? 200 : 422 });
  if (!r.ok) return falla(r.errores);
  await registrarAuditoria({ idUsuario: u.id, modulo: "numeracion_facturas", tabla: "facturas", registroId: ids.join(","), accion: "RENUMERAR", antes: r.cambios.map((c) => ({ id: c.id, numero: c.anterior })), despues: { motivo, modo, cambios: r.cambios }, req });
  return NextResponse.json({ success: true, message: `${r.cambios.length} factura(s) renumerada(s).`, cambios: r.cambios });
}
