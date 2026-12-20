import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/facturacion";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_facturacion" vista={vista} permiso="ventas_facturacion" />;
}
