import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/cajayarqueo";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_cajayarqueo" vista={vista} permiso="ventas_cajayarqueo" />;
}
