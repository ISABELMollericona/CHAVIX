import CatalogoCrud from "../CatalogoCrud";

export default function Page() {
  return <CatalogoCrud cfg={{"tipo": "subcategoria", "titulo": "Subcategorías", "singular": "la subcategoría", "conDescripcion": true, "conEstado": true, "categoria": true}} />;
}
