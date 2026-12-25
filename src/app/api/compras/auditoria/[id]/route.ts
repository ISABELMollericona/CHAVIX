import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { compras, detalleCompras, proveedores, siatCompras } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";

type It = { campo: string; mensaje: string; valor: unknown };
/** Port de CompraAuditController::audit — validaciones SIAT de una compra. */
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_registrodecompra|compras_informes_reportes", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const [c] = await db.select().from(compras).where(eq(compras.id, id));
  if (!c) return NextResponse.json({ success: false, error: "No query results for model [App\\Models\\Compra]." }, { status: 404 });
  const [p] = c.idProveedor ? await db.select().from(proveedores).where(eq(proveedores.id, c.idProveedor)) : [];
  const dets = await db.select().from(detalleCompras).where(and(eq(detalleCompras.idCompra, id), eq(detalleCompras.activo, true)));
  const [siat] = await db.select().from(siatCompras).where(eq(siatCompras.compraId, id));
  const errores: It[] = [], advertencias: It[] = [], ok: string[] = [];
  if (!p) errores.push({ campo: "proveedor", mensaje: "No hay proveedor asociado", valor: c.idProveedor });
  else {
    ok.push(`Proveedor asociado: ${p.nombreFiscal}`);
    if (!p.numeroDocumento) errores.push({ campo: "proveedor.nit", mensaje: "Proveedor sin NIT", valor: null });
    else if (!/^\d{1,12}$/.test(p.numeroDocumento)) errores.push({ campo: "proveedor.nit", mensaje: "NIT inválido (debe ser 1-12 dígitos)", valor: p.numeroDocumento });
    else ok.push(`NIT válido: ${p.numeroDocumento}`);
  }
  if (Number(c.importeTotal) <= 0) errores.push({ campo: "importe_total", mensaje: "Total debe ser mayor a cero", valor: c.importeTotal }); else ok.push(`Total válido: $${c.importeTotal}`);
  if (!dets.length) errores.push({ campo: "detalles", mensaje: "Sin líneas de detalle", valor: 0 }); else ok.push(`Detalles: ${dets.length} líneas`);
  const ca = (c.codigoAutorizacion ?? "").trim();
  if (!ca) errores.push({ campo: "codigo_autorizacion", mensaje: "Sin código de autorización (CUF)", valor: null });
  else if (ca.length > 100) errores.push({ campo: "codigo_autorizacion", mensaje: "Código de autorización > 100 caracteres", valor: ca });
  else if (ca === "0") errores.push({ campo: "codigo_autorizacion", mensaje: "Código de autorización es cero", valor: ca });
  else ok.push(`Código autorización válido: ${ca}`);
  if (!c.nroFactura) errores.push({ campo: "nro_factura", mensaje: "Sin número de factura", valor: null });
  else if (!/^\d{1,20}$/.test(c.nroFactura)) errores.push({ campo: "nro_factura", mensaje: "Número de factura inválido (debe ser 1-20 dígitos)", valor: c.nroFactura });
  else ok.push(`Número factura válido: ${c.nroFactura}`);
  ok.push("Tipo compra válido: 1");
  if (c.nroDuiDim && c.nroDuiDim !== "0" && (c.nroDuiDim.length < 14 || c.nroDuiDim.length > 15)) advertencias.push({ campo: "nro_dui_dim", mensaje: "DUI/DIM tiene formato incorrecto", valor: c.nroDuiDim });
  if (c.codigoControl && c.codigoControl !== "0" && /O/.test(c.codigoControl)) advertencias.push({ campo: "codigo_control", mensaje: 'Código control contiene letra "O" (debe ser hexadecimal)', valor: c.codigoControl });
  return NextResponse.json({ success: true, compra: c, proveedor: p ?? null, detalles: dets, siat_compra: siat ?? null, validaciones: { errores, advertencias, ok, es_valida: !errores.length }, datos_enviados: null });
}
