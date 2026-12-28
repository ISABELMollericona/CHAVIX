import { redirect } from "next/navigation";

/** GET /modulo/cotizacion_imprimir/{id}?formato=thermal|carta&autoprint=1 — la sirve /api/imprimir/cotizacion-carta/{id} (allí van permisos y diseño). */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string; autoprint?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const q = new URLSearchParams();
  if (sp.formato === "thermal") q.set("formato", "thermal");
  if (sp.autoprint === "1") q.set("autoprint", "1");
  redirect(`/api/imprimir/cotizacion-carta/${Number(id) || 0}${q.size ? `?${q}` : ""}`);
}
