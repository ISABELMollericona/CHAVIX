import { ejecutarCron } from "@/lib/cron/auth";
import { sincronizarCatalogosSiat } from "@/lib/cron/tareas";

export const maxDuration = 300;

export async function GET(req: Request) {
  return ejecutarCron(req, "siat-sincronizar-catalogos", () => sincronizarCatalogosSiat());
}
