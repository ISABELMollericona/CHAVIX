import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { facturas, siatFacturas } from "@/db/schema";
import { con } from "@/lib/ventas/api";
import { formatearXml } from "@/lib/ventas/xml";

/** FacturasController::apiVerXml: JSON que consume el modal "Ver XML". La descarga está en /factura/{id}/descargar-xml. */
export const GET = con<{ id: string }>("ventas_facturacion|impuestos", "ver", async (_a, _req, p) => {
  const id = Number(p.id);
  if (!Number.isInteger(id)) return Response.json({ success: false, message: "Identificador inválido" }, { status: 422 });
  const [sf] = await db.select().from(siatFacturas).where(eq(siatFacturas.idFactura, id)).orderBy(desc(siatFacturas.id)).limit(1);
  if (!sf) {
    const [f] = await db.select({ estado: facturas.estado, estadoSiat: facturas.estadoSiat }).from(facturas).where(eq(facturas.id, id)).limit(1);
    return Response.json({ success: false, message: "Esta factura no tiene XML generado (no fue enviada a SIAT).", estado_siat: f?.estadoSiat ?? null,
      diagnostico: `Estado de la factura: ${f?.estado ?? "—"} / SIAT: ${f?.estadoSiat ?? "—"}. No existe registro en siat_facturas.` }, { status: 404 });
  }
  const respuesta = sf.respuestaSiat == null ? null : typeof sf.respuestaSiat === "string" ? sf.respuestaSiat : JSON.stringify(sf.respuestaSiat, null, 2);
  const comun = { codigo_error: sf.codigoErrorSiat, mensaje_error: sf.mensajeError, respuesta_siat: respuesta, estado_siat: sf.estadoSiat, fecha_envio_siat: sf.fechaEnvioSiat };
  if (!sf.xmlGenerado) return Response.json({ success: false, message: "El XML no fue guardado para esta factura.", ...comun }, { status: 404 });
  return { success: true, xml: formatearXml(sf.xmlGenerado), ...comun, intentos_envio: sf.intentosEnvio, codigo_documento_sector: sf.codigoDocumentoSector ?? 1,
    tipo_factura_documento: sf.tipoFacturaDocumento ?? 1, codigo_punto_venta: sf.codigoPuntoVenta ?? 0, numero_recepcion: sf.numeroRecepcion, cuf: sf.cuf, cufd: sf.cufdUsado };
});
