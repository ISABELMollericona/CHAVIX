import CatalogoCrud from "../CatalogoCrud";

export default function Page() {
  return <CatalogoCrud cfg={{"tipo": "laboratorio", "titulo": "Laboratorios", "singular": "el laboratorio", "conDescripcion": false, "conEstado": false, "elimina": true}} />;
}
