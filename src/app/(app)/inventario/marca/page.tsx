import CatalogoCrud from "../CatalogoCrud";

export default function Page() {
  return <CatalogoCrud cfg={{"tipo": "marca", "titulo": "Marcas", "singular": "la marca", "conDescripcion": true, "conEstado": true}} />;
}
