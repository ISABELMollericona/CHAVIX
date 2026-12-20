import { con } from "@/lib/ventas/api";

export const maxDuration = 300;

import { sincronizarTodo, sincronizarCatalogo, CATALOGOS } from "@/lib/siat/sincronizacion";
export const GET = con("impuestos|configuraciones", "ver", async () => ({ success: true, catalogos: Object.keys(CATALOGOS) }));
export const POST = con("impuestos|configuraciones", "editar", async (a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const pv = Number(b.pv ?? 0);
  if (b.catalogo) return { success: true, resultado: await sincronizarCatalogo(String(b.catalogo), pv) };
  return { success: true, resultado: await sincronizarTodo(pv, a.usuario.id) };
}, );
