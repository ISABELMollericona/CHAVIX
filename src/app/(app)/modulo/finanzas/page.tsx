import FinanzasLayout from "../../finanzas/layout";
import Tablero from "../../finanzas/Tablero";
import { requerirVer } from "@/lib/finanzas/impresion";

// Tablero financiero del Laravel (/modulo/finanzas).
export default async function Page() {
  await requerirVer("finanzas");
  return <FinanzasLayout><Tablero /></FinanzasLayout>;
}
