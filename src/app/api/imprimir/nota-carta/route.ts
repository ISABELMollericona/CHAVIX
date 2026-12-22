import { autorizar } from "@/lib/auth/guard";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";
import { htmlNotaCDCarta, type NotaCDDatos } from "@/lib/impresion/ventas-carta";

/** POST /api/imprimir/nota-carta — nota de crédito/débito (datos de la pantalla) en hoja carta, formato informe. */
export async function POST(req: Request) {
  const a = await autorizar("ventas_notacredito_debito|ventas_devoluciones|ventas_facturacion", "ver");
  if ("res" in a) return a.res;
  const b = (await req.json().catch(() => null)) as Partial<NotaCDDatos> | null;
  if (!b || !Array.isArray(b.items)) return new Response("Datos inválidos", { status: 400 });
  const s = (v: unknown) => String(v ?? "").slice(0, 300), n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const d: NotaCDDatos = { tipo: s(b.tipo), notaNo: s(b.notaNo), fecha: s(b.fecha), cliente: s(b.cliente), nit: s(b.nit), facturaNo: s(b.facturaNo), fechaFactura: s(b.fechaFactura), glosa: s(b.glosa), descuento: n(b.descuento),
    items: b.items.slice(0, 500).map((i) => ({ codigo: s(i.codigo), nombre: s(i.nombre), lote: s(i.lote), cantidad: n(i.cantidad), precio: n(i.precio) })) };
  return new Response(htmlNotaCDCarta(d, await datosEmpresaImpresion()), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
