import CatalogoCrud from "../CatalogoCrud";

export default function Page() {
  return <CatalogoCrud cfg={{"tipo": "categoria", "titulo": "Categorías", "singular": "la categoría", "conDescripcion": true, "conEstado": true}} />;
}
