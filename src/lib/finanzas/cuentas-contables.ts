/**
 * Códigos del plan de cuentas (fuente única; coinciden con scripts/seed-plan-cuentas.ts y con
 * ContabilidadAutomaticaService de Laravel). Decisión: el seed manda; el dashboard original usaba
 * 1.1.02 (Bancos) y 1.1.03 (CxC), que en el seed son Caja Chica y Bancos.
 */
export const CUENTA = {
  CAJA: "1.1.01", CAJA_CHICA: "1.1.02", BANCOS: "1.1.03", CUENTAS_POR_COBRAR: "1.1.04", INVENTARIO: "1.1.05",
  CREDITO_FISCAL: "1.1.07", CUENTAS_POR_PAGAR: "2.1.01", DEBITO_FISCAL: "2.1.02", IT_POR_PAGAR: "2.1.03",
  VENTAS: "4.1.01", DEV_VENTAS: "4.1.02", COSTO_VENTAS: "6.1.01",
} as const;
export const IVA_BOLIVIA = 13;
