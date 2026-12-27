import { ejecutarCron } from "@/lib/cron/auth";
import { enviarResumen } from "@/lib/operaciones/resumen";

export const maxDuration = 60;

export async function GET(req: Request) {
  return ejecutarCron(req, "resumen-diario", () => enviarResumen());
}
