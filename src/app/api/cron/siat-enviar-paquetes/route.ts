import { ejecutarCron } from "@/lib/cron/auth";
import { enviarPaquetesPendientes } from "@/lib/cron/tareas";

export const maxDuration = 300;

export async function GET(req: Request) {
  return ejecutarCron(req, "siat-enviar-paquetes", () => enviarPaquetesPendientes());
}
