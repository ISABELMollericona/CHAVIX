import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema, clientes, facturas } from "@/db/schema";
import { smtpConfigurado } from "@/lib/mail/enviar";
import { con } from "@/lib/ventas/api";

const TIPOS = ["emision", "emision_offline", "nota_venta", "anulacion", "reversion"];

/**
 * FacturasController::estadoCorreoFactura. Aquí no hay cola: el correo sale dentro de la misma petición de emisión,
 * así que el resultado se lee de la auditoría que deja el envío.
 */
export const GET = con<{ id: string; tipo: string }>("ventas_facturacion|ventas_historial", "ver", async (_a, _req, p) => {
  if (!TIPOS.includes(p.tipo)) return Response.json({ success: false, message: "Tipo de correo inválido." }, { status: 422 });
  const id = Number(p.id);
  const [f] = Number.isInteger(id)
    ? await db.select({ correo: clientes.correo }).from(facturas).leftJoin(clientes, eq(clientes.id, facturas.idCliente)).where(eq(facturas.id, id)).limit(1)
    : [];
  if (!f) return Response.json({ success: false, message: "Factura no encontrada." }, { status: 404 });
  const envios = await db.select({ accion: auditoriaSistema.accion, d: auditoriaSistema.valoresNuevos }).from(auditoriaSistema)
    .where(and(eq(auditoriaSistema.tabla, "facturas"), eq(auditoriaSistema.registroId, String(id)), inArray(auditoriaSistema.accion, ["CORREO_ENVIADO", "CORREO_ERROR"])))
    .orderBy(desc(auditoriaSistema.id)).limit(10);
  const evento = p.tipo === "nota_venta" || p.tipo === "emision_offline" ? "emision" : p.tipo;
  const ultimo = envios.find((e) => (e.d as { evento?: string } | null)?.evento === evento);
  const correo = ultimo
    ? ultimo.accion === "CORREO_ENVIADO" ? { estado: "enviado", mensaje: "Correo enviado al cliente" } : { estado: "error", mensaje: "No se pudo enviar el correo al cliente" }
    : !(f.correo ?? "").trim() ? { estado: "sin_destinatario", mensaje: "" }
    : { estado: "sin_registro", mensaje: smtpConfigurado() ? "No se envió correo automático; use el botón de correo" : "El servidor no tiene SMTP configurado" };
  return { success: true, correo };
});
