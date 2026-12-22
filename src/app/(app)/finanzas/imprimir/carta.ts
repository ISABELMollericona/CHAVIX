import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";
import { numeroEnLetras } from "@/lib/siat/letras";
import { informeCartaHtml, datosHtml, tablaHtml, totalesHtml, sonHtml, notaHtml, f2, type FilaDato } from "@/lib/impresion/informe-carta";

export type DocCarta = {
  documentType: string; documentNumber?: string; documentDate: string; titulo?: string;
  clientInfo?: { nombre: string; nit?: string }; supplierInfo?: { nombre: string };
  additionalInfo?: Record<string, string | undefined>; items: { description: string }[]; total: number; observations?: string;
};

/** Documento de finanzas (comprobantes de cobro/pago, recibos, caja chica, conciliación) en hoja carta: mismo formato que la factura, sin QR ni firmas. */
export async function respuestaCarta(d: DocCarta): Promise<Response> {
  const emp = await datosEmpresaImpresion();
  const todo: FilaDato[] = [];
  if (d.supplierInfo) todo.push(["PROVEEDOR / PAGAR A:", d.supplierInfo.nombre || "-"]);
  if (d.clientInfo) { todo.push(["CLIENTE:", d.clientInfo.nombre || "-"]); if (d.clientInfo.nit) todo.push(["NIT/CI:", d.clientInfo.nit]); }
  for (const [k, v] of Object.entries(d.additionalInfo ?? {})) if (v) todo.push([k.toUpperCase() + ":", v]);
  const mitad = Math.ceil(todo.length / 2), izq = todo.slice(0, mitad), der = todo.slice(mitad);
  const cuerpo = [
    datosHtml({ izq, der, compacto: true }),
    d.items.length ? tablaHtml({ columnas: [{ titulo: "N°", ancho: 8, align: "c" }, { titulo: "Descripción", ancho: 92, align: "l" }], filas: d.items.map((it, i) => [String(i + 1), it.description]) }) : "",
    totalesHtml([["TOTAL:", "Bs. " + f2(d.total, emp.decimales), { grande: true }]]),
    sonHtml(numeroEnLetras(d.total)),
    d.observations ? notaHtml(d.observations, "Observaciones:") : "",
  ];
  const html = informeCartaHtml({
    emp, titulo: d.titulo ?? d.documentType, tituloVentana: `${d.documentType} ${d.documentNumber ?? ""}`.trim(),
    identificacion: [[d.documentType + " N°:", d.documentNumber ?? "-"], ["FECHA:", d.documentDate]], cuerpo,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export const fechaDMY = (d?: string | Date | null) => { const x = d ? new Date(d) : new Date(); return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`; };
export const pad = (p: string, id: number) => p + String(id).padStart(6, "0");
