import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clientes, facturas } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { enviarCorreo, smtpConfigurado, type Adjunto } from "@/lib/mail/enviar";
import { plantillaDocumento } from "@/lib/mail/plantillas";
import { cargarDocumento } from "@/lib/siat/impresion";
import { xmlDeFactura } from "@/lib/siat/emision";
import { adjuntosCorreo } from "@/lib/siat/ticket-pdf";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

const fallo = (message: string, status = 422) => Response.json({ success: false, message }, { status });

/**
 * FacturasController::enviarCorreoFactura: reenvío a demanda. Acepta JSON {correo?} o el formulario del historial
 * (correo, formato=letter y el PDF de la vista en hoja carta).
 */
export const POST = con<{ id: string }>("ventas_facturacion|ventas_historial", "ver", async (a, req, p) => {
  const id = Number(p.id);
  const form = (req.headers.get("content-type") ?? "").includes("multipart/form-data") ? await req.formData() : null;
  const json = form ? null : ((await req.json().catch(() => ({}))) as Record<string, unknown>);
  const campo = (k: string) => String(form?.get(k) ?? json?.[k] ?? "").trim();

  const [f] = Number.isInteger(id) ? await db.select({ idCliente: facturas.idCliente }).from(facturas).where(eq(facturas.id, id)).limit(1) : [];
  if (!f) return fallo("Factura no encontrada.", 404);
  let para = campo("correo");
  if (!para && f.idCliente) {
    const [c] = await db.select({ correo: clientes.correo }).from(clientes).where(eq(clientes.id, f.idCliente)).limit(1);
    para = (c?.correo ?? "").trim();
  }
  if (!para) return fallo("Esta venta no tiene correo de cliente. Registra un correo en el cliente.");
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(para)) return fallo("Correo inválido.");
  if (!smtpConfigurado()) return fallo("No se pudo enviar el correo: el servidor no tiene SMTP configurado.", 500);

  const doc = await cargarDocumento(id);
  if (!doc) return fallo("Factura no encontrada.", 404);
  const numero = (doc.f.numeroFactura ?? "").trim() || `ID-${id}`;

  let adjuntos: Adjunto[] | null = null;
  const pdf = form?.get("pdf");
  if (campo("formato") === "letter" && pdf instanceof File) {
    if (pdf.size > 12 * 1024 * 1024) return fallo("El PDF de la hoja carta es demasiado grande.");
    const contenido = Buffer.from(await pdf.arrayBuffer());
    if (!contenido.subarray(0, 5).toString("latin1").startsWith("%PDF-")) return fallo("El archivo exportado de la hoja carta no es un PDF válido.");
    adjuntos = [{ filename: `${doc.esFactura ? "Factura_" : "Nota_de_Venta_"}${numero.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`, content: contenido, contentType: "application/pdf" }];
    const xml = doc.esFactura ? await xmlDeFactura(id) : null;
    if (xml) adjuntos.push({ filename: `${doc.f.cuf || "F" + id}.xml`, content: xml, contentType: "application/xml" });
  }
  adjuntos ??= await adjuntosCorreo(id);

  const fecha = doc.fecha ? new Date(doc.fecha.getTime() - 4 * 3600_000).toISOString().replace("T", " ").slice(0, 16).replace(/(\d{4})-(\d\d)-(\d\d)/, "$3/$2/$1") : "";
  const { asunto, html } = plantillaDocumento({ empresaNombre: doc.emp.nombre, empresaNit: doc.emp.nit, clienteNombre: doc.f.clienteNombre ?? doc.xml.cliente?.nombre,
    numero, fecha, total: doc.total, cuf: doc.f.cuf, estadoSiat: doc.f.estadoSiat,
    detalles: doc.detalles.map((d) => ({ nombre: String(d.nombre), cantidad: d.cantidad, precioUnitario: d.precio, descuento: d.descuento })) }, "emision");
  const r = await enviarCorreo({ para, asunto, html, adjuntos });
  await registrarAuditoria({ idUsuario: a.usuario.id, modulo: "siat", tabla: "facturas", registroId: id, accion: r.ok ? "CORREO_ENVIADO" : "CORREO_ERROR",
    despues: { evento: "emision", reenvio: true, error: r.error }, req });
  if (!r.ok) return fallo("No se pudo enviar el correo. Revisa las credenciales SMTP.", 500);
  return { success: true, destino: para, message: `Correo enviado a ${para}` };
});
