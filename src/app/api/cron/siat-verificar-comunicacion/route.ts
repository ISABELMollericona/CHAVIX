import { ejecutarCron } from "@/lib/cron/auth";
import { verificarComunicacionSiat } from "@/lib/cron/tareas";

export const maxDuration = 60;

export async function GET(req: Request) {
  return ejecutarCron(req, "siat-verificar-comunicacion", () => verificarComunicacionSiat());
}
