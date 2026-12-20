import { ejecutarCron } from "@/lib/cron/auth";
import { renovarCufdProximos } from "@/lib/cron/tareas";

export const maxDuration = 60;

export async function GET(req: Request) {
  return ejecutarCron(req, "siat-renovar-cufd", () => renovarCufdProximos(60));
}
