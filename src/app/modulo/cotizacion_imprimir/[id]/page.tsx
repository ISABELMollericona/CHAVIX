import { notFound, redirect } from "next/navigation";
import PrintDocument from "@/components/comunes/PrintDocument";
import { offsetTicketMm } from "@/components/comunes/TicketAlineacion";
import { datosEmpresa } from "@/lib/comunes/empresa";
import { getPermisos } from "@/lib/auth/usuario";
import { detalle } from "@/lib/ventas/cotizaciones";

const n = (v: unknown) => Number(v ?? 0);

/** GET /modulo/cotizacion_imprimir/{id}?formato=thermal|carta&autoprint=1 — CotizacionController::imprimir (carta o ticket 80 mm). */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string; autoprint?: string }> }) {
  const { usuario, can } = await getPermisos();
  if (!usuario) return <p style={{ padding: 24 }}>No autenticado.</p>;
  if (!can("ventas_cotizacion", "ver")) return <p style={{ padding: 24 }}>No tienes permiso para ver cotizaciones.</p>;
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const c = await detalle(Number(id));
  if (!c) notFound();
  const termico = sp.formato === "thermal";
  // Hoja carta: mismo formato que la factura (informe compartido), servido por /api/imprimir/cotizacion-carta/{id}
  if (!termico) redirect(`/api/imprimir/cotizacion-carta/${c.id}${sp.autoprint === "1" ? "?autoprint=1" : ""}`);
  const descuento = n(c.descuento), total = n(c.total);
  return (
    <PrintDocument
      empresa={await datosEmpresa()} termico={termico} autoprint={sp.autoprint === "1"} offsetMm={termico ? await offsetTicketMm() : 0}
      documentType="COTIZACIÓN" documentTitle={`Cotización ${c.nro_cotizacion ?? c.id}`} documentNumber={c.nro_cotizacion ?? String(c.id).padStart(7, "0")}
      documentDate={c.created_at ? new Date(c.created_at).toLocaleString("es-BO", { timeZone: "America/La_Paz", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""}
      showParties={!!(c.nombre_cliente || c.nit_ci)} clientInfo={{ nombre: c.nombre_cliente ?? "", nit: c.nit_ci ?? "" }}
      additionalInfo={{ Estado: c.estado, "Oferta válida": c.oferta_valida || "5 días", "Forma de pago": c.forma_pago, "Lugar de entrega": c.lugar_entrega, "Disposición entrega": c.disposicion_entrega }}
      showItemCode showQuantity showUnitPrice showLineTotal
      items={c.detalles.map((d) => ({ code: d.codigo || "-", description: d.nombre_producto || "—", quantity: d.cantidad, unit_price: n(d.precio_unitario), total_linea: n(d.sub_total) || d.cantidad * n(d.precio_unitario) }))}
      totals={{ subtotal: n(c.importe) || total + descuento, discount: descuento, total, total_final: total }}
      observations={c.glosa ?? ""} legalNotice="Cotización sujeta a disponibilidad de stock. Precios en Bolivianos (Bs). No constituye factura."
    />
  );
}
