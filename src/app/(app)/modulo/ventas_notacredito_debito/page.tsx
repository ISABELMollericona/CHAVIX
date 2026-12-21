import PaginaVentas from "@/lib/ventas/pagina";
import vista from "@/legacy/ventas/notacredito_debito";

export default function Page() {
  return <PaginaVentas id="modulo-ventas_notacredito_debito" vista={vista} permiso="ventas_notacredito_debito" />;
}
