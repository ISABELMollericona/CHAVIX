import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/cotizacion";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_cotizacion" vista={vista} permiso="ventas_cotizacion" />;
}
