import { eq } from "drizzle-orm";
import { db } from "@/db";
import { planCuentas } from "@/db/schema";
import { conAcceso, json, q, hoy, inicioMes, r2 } from "@/lib/finanzas/http";
import { CUENTA } from "@/lib/finanzas/cuentas-contables";
import { saldoCuenta } from "@/lib/finanzas/contabilidad";

export const GET = (req: Request) => conAcceso("impuestos", "ver", async () => {
  const p = q(req); const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const defs = [
    { codigo: CUENTA.DEBITO_FISCAL, nombre: "Débito Fiscal IVA", tipo: "debito_fiscal" },
    { codigo: CUENTA.CREDITO_FISCAL, nombre: "Crédito Fiscal IVA", tipo: "credito_fiscal" },
    { codigo: CUENTA.IT_POR_PAGAR, nombre: "IT por Pagar", tipo: "it" },
    { codigo: "2.1.04", nombre: "IUE por Pagar", tipo: "iue" },
  ];
  const cuentas: { codigo: string; nombre: string; tipo: string; saldo: number; total_debe: number; total_haber: number; existe: boolean }[] = [];
  for (const ci of defs) {
    const [c] = await db.select().from(planCuentas).where(eq(planCuentas.codigo, ci.codigo));
    if (!c) { cuentas.push({ ...ci, saldo: 0, total_debe: 0, total_haber: 0, existe: false }); continue; }
    const s = await saldoCuenta(c.id, c.naturaleza, desde, hasta);
    cuentas.push({ ...ci, saldo: r2(s.saldo), total_debe: r2(s.debe), total_haber: r2(s.haber), existe: true, nombre: c.nombre });
  }
  const g = (t: string) => cuentas.find((c) => c.tipo === t)?.saldo ?? 0;
  const iva = g("debito_fiscal") - g("credito_fiscal");
  return json({ periodo: { desde, hasta }, cuentas, debito_fiscal: r2(g("debito_fiscal")), credito_fiscal: r2(g("credito_fiscal")),
    iva_a_pagar: r2(Math.max(0, iva)), credito_favor: r2(Math.max(0, -iva)), it_a_pagar: r2(g("it")) });
});
