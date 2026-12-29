import type { Metadata } from "next";
import Pendientes from "./Pendientes";

export const metadata: Metadata = { title: "Ventas por enviar" };

// La misma lista de /offline/index.html, dentro del sistema (menú, encabezado y estilo). Sin permiso propio:
// muestra lo guardado en este equipo y el envío lo comprueba el servidor.
export default function VentasPorEnviar() {
  return <Pendientes />;
}
