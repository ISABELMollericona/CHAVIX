import { enviarCorreoDocumento } from "@/lib/siat/correo-documento";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { db } from "@/db";
import { facturas } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revertir } from "@/lib/siat/anulacion";
export const POST = con<{ id: string }>("ventas_facturacion|impuestos", "editar", async (a, req, p) => {
  const [f] = await db.select({ cuf: facturas.cuf }).from(facturas).where(eq(facturas.id, Number(p.id))).limit(1);
  if (!f?.cuf) return Response.json({ success: false, message: "La factura no tiene CUF" }, { status: 422 });
  const r = await revertir(f.cuf, { idUsuario: a.usuario.id, req });
  if (r.success) await enviarCorreoDocumento(Number(p.id), "reversion", { idUsuario: a.usuario.id, req });
  if (r.success) return Response.json({ ...r, message: "Anulación revertida en el SIN. La factura vuelve a estar vigente." + (r.aviso ? " " + r.aviso : "") });
  return Response.json({ ...r, message: r.error }, { status: 422 });
});
