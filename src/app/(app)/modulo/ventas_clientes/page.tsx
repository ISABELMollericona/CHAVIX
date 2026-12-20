import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/clientes";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_clientes" vista={vista} permiso="ventas_clientes" />;
}
