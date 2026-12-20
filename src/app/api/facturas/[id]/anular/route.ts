import { enviarCorreoDocumento } from "@/lib/siat/correo-documento";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { db } from "@/db";
import { facturas } from "@/db/schema";
import { eq } from "drizzle-orm";
import { anular } from "@/lib/siat/anulacion";
export const POST = con<{ id: string }>("ventas_facturacion|impuestos", "editar", async (a, req, p) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const [f] = await db.select({ cuf: facturas.cuf }).from(facturas).where(eq(facturas.id, Number(p.id))).limit(1);
  if (!f?.cuf) return Response.json({ success: false, message: "La factura no tiene CUF" }, { status: 422 });
  const r = await anular(f.cuf, { motivo: Number(b.codigo_motivo ?? 1), descripcion: b.motivo, idUsuario: a.usuario.id, req });
  if (r.success) await enviarCorreoDocumento(Number(p.id), "anulacion", { idUsuario: a.usuario.id, req });
  return Response.json(r, { status: r.success ? 200 : 422 });
});
