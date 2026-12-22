import CatalogoCrud from "../CatalogoCrud";

export default function Page() {
  return <CatalogoCrud cfg={{"tipo": "unidadmedida", "titulo": "Unidades de medida", "singular": "la unidad de medida", "conDescripcion": false, "conEstado": true, "abreviatura": true, "soloLectura": true}} />;
}
