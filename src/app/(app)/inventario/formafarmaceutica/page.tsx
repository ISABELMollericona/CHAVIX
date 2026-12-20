import CatalogoCrud from "../CatalogoCrud";

export default function Page() {
  return <CatalogoCrud cfg={{"tipo": "formafarmaceutica", "titulo": "Formas farmacéuticas", "singular": "la forma farmacéutica", "conDescripcion": false, "conEstado": false, "elimina": true}} />;
}
