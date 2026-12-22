import { redirect } from "next/navigation";

// El Inicio vive en /modulo/inicio, como en el original (PanelController@index redirige allí).
export default function Page() {
  redirect("/modulo/inicio");
}
