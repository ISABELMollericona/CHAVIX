import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { con } from "@/lib/ventas/api";
import { apiCliente } from "@/lib/ventas/clientes";
export const GET = con<{ id: string }>("ventas_clientes|ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito", "ver", async (_a, _r, p) => {
  const [c] = await db.select().from(clientes).where(eq(clientes.id, Number(p.id)));
  return c ? { success: true, cliente: apiCliente(c) } : Response.json({ success: false, message: "Cliente no encontrado" }, { status: 404 });
});
