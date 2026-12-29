import { enviarCorreoDocumento } from "@/lib/siat/correo-documento";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { db } from "@/db";
import { facturas } from "@/db/schema";
import { eq } from "drizzle-orm";
import { anular } from "@/lib/siat/anulacion";
import { anularSinSiat } from "@/lib/ventas/anulacion-local";
export const POST = con<{ id: string }>("ventas_facturacion|impuestos", "editar", async (a, req, p) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const [f] = await db.select({ cuf: facturas.cuf }).from(facturas).where(eq(facturas.id, Number(p.id))).limit(1);
  if (!f) return Response.json({ success: false, message: "Factura no encontrada" }, { status: 404 });
  if (!f.cuf) {
    const rl = await anularSinSiat(Number(p.id), String(b.motivo ?? "Anulación").slice(0, 255), a.usuario.id, req);
    // el front distingue éxito total por `code`; sin él mostraba "Anulación parcial"
    return Response.json({ ...rl, code: "CANCELLED_LOCAL" });
  }
  const r = await anular(f.cuf, { motivo: Number(b.codigo_motivo ?? 1), descripcion: b.motivo, idUsuario: a.usuario.id, req });
  if (r.success) await enviarCorreoDocumento(Number(p.id), "anulacion", { idUsuario: a.usuario.id, req });
  if (r.success) return Response.json({ ...r, code: "CANCELLED_OK", message: "Factura anulada en el SIN. " + (r.aviso ?? "Stock repuesto.") });
  // [924] = el SIN no tiene el documento: ocurre con facturas que el SIN rechazó al emitir (nunca quedaron registradas allá)
  const err = String(r.error ?? "");
  const noExiste = /\[?924\]?/.test(err) || /NO EXISTE EN LA BASE DE DATOS DEL SIN/i.test(err);
  const message = noExiste
    ? "El SIN no tiene esta factura (no existe en su base: fue rechazada al emitir), por eso no se puede anular ante el SIN. Corrija el motivo del rechazo con el Solucionador y reenvíela, o consulte cómo regularizarla (stock y caja siguen contados). " + err
    : err;
  return Response.json({ ...r, message, code: noExiste ? "SIN_NO_TIENE_DOCUMENTO" : undefined }, { status: 422 });
});
