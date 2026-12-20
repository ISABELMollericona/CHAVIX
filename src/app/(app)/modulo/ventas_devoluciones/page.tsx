import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/devoluciones";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_devoluciones" vista={vista} permiso="ventas_devoluciones" />;
}
