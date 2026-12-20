import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/historial";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_historial" vista={vista} permiso="ventas_historial" />;
}
