/** Port de EnviarCorreoDocumento::enviarDirecto: correo al cliente con el PDF ticket (+ XML si es factura). Mejor esfuerzo; nunca lanza. */
import { q, sql } from "./db";
import { cargarDocumento } from "./impresion";
import { adjuntosCorreo } from "./ticket-pdf";
import { plantillaDocumento, type EventoDocumento } from "@/lib/mail/plantillas";
import { enviarCorreo, smtpConfigurado } from "@/lib/mail/enviar";
import { registrarAuditoria } from "@/lib/audit";

export async function enviarCorreoDocumento(idFactura: number, evento: EventoDocumento = "emision", o: { idUsuario?: number | null; req?: Request } = {}): Promise<{ ok: boolean; error?: string; omitido?: string }> {
  try {
    if (!smtpConfigurado()) return { ok: false, omitido: "SMTP no configurado" };
    const doc = await cargarDocumento(idFactura);
    if (!doc) return { ok: false, error: "Factura no encontrada" };
    const [c] = doc.f.idCliente ? await q<{ correo: string | null }>(sql`SELECT correo FROM clientes WHERE id = ${doc.f.idCliente}`) : [];
    const para = (c?.correo ?? "").trim();
    if (!para || !/^\S+@\S+\.\S+$/.test(para)) return { ok: false, omitido: "El cliente no tiene correo válido" };
    const fecha = doc.fecha ? new Date(doc.fecha.getTime() - 4 * 3600_000).toISOString().replace("T", " ").slice(0, 16).replace(/(\d{4})-(\d\d)-(\d\d)/, "$3/$2/$1") : "";
    const { asunto, html } = plantillaDocumento({ empresaNombre: doc.emp.nombre, empresaNit: doc.emp.nit, clienteNombre: doc.f.clienteNombre ?? doc.xml.cliente?.nombre,
      numero: doc.f.numeroFactura ?? `ID-${doc.f.id}`, fecha, total: doc.total, cuf: doc.f.cuf, estadoSiat: doc.f.estadoSiat,
      detalles: doc.detalles.map((d) => ({ nombre: String(d.nombre), cantidad: d.cantidad, precioUnitario: d.precio, descuento: d.descuento })) }, evento);
    const adjuntos = await adjuntosCorreo(idFactura);
    const r = await enviarCorreo({ para, asunto, html, adjuntos });
    await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "facturas", registroId: idFactura, accion: r.ok ? "CORREO_ENVIADO" : "CORREO_ERROR", despues: { evento, error: r.error }, req: o.req });
    return r;
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}
