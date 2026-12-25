import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Neon por HTTP: cada consulta es un fetch. Con varias sesiones/peticiones a la vez el fetch a veces falla
 * ("fetch failed": reinicio de la conexión, DNS o timeout al conectar) y la ruta devolvía 500.
 * Se reintenta con espera corta: las lecturas ante cualquier fallo de red; las escrituras solo si el fallo
 * ocurrió al conectar (la petición no llegó a salir, no puede duplicarse).
 */
const CONECTAR = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "ENETUNREACH", "EHOSTUNREACH"]);
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchConReintentos(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const cuerpo = typeof init?.body === "string" ? init.body : "";
  const lectura = /^\s*\{\s*"query"\s*:\s*"\s*(select|with|show)\b/i.test(cuerpo);
  let ultimo: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      return await fetch(input, init);
    } catch (e) {
      ultimo = e;
      const causa = (e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code ?? "";
      const seguro = lectura || CONECTAR.has(causa);
      if (!(e instanceof TypeError || causa) || !seguro || i === 3) break;
      await esperar(150 * 2 ** i);
    }
  }
  throw ultimo;
}

neonConfig.fetchFunction = fetchConReintentos;
const sql = neon(process.env.DATABASE_URL!);
export const db = drizzle(sql, { schema });
