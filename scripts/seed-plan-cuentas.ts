/**
 * Siembra el plan de cuentas estándar boliviano (create_contabilidad_tables.php). Idempotente.
 * Uso: DATABASE_URL=... npx tsx scripts/seed-plan-cuentas.ts
 */
import { neon } from "@neondatabase/serverless";

type C = [string, string, string, string, number, string | null, boolean]; // codigo, nombre, tipo, naturaleza, nivel, padre(codigo), detalle
const D = "DEUDORA", A = "ACREEDORA";
const CUENTAS: C[] = [
  ["1", "ACTIVO", "ACTIVO", D, 1, null, false], ["2", "PASIVO", "PASIVO", A, 1, null, false], ["3", "PATRIMONIO", "PATRIMONIO", A, 1, null, false],
  ["4", "INGRESOS", "INGRESO", A, 1, null, false], ["5", "GASTOS", "GASTO", D, 1, null, false], ["6", "COSTOS", "COSTO", D, 1, null, false],
  ["1.1", "ACTIVO CORRIENTE", "ACTIVO", D, 2, "1", false], ["1.2", "ACTIVO NO CORRIENTE", "ACTIVO", D, 2, "1", false],
  ["1.1.01", "CAJA", "ACTIVO", D, 3, "1.1", true], ["1.1.02", "CAJA CHICA", "ACTIVO", D, 3, "1.1", true], ["1.1.03", "BANCOS", "ACTIVO", D, 3, "1.1", true],
  ["1.1.04", "CUENTAS POR COBRAR", "ACTIVO", D, 3, "1.1", true], ["1.1.05", "INVENTARIO DE MERCADERIAS", "ACTIVO", D, 3, "1.1", true],
  ["1.1.06", "ANTICIPOS A PROVEEDORES", "ACTIVO", D, 3, "1.1", true], ["1.1.07", "CREDITO FISCAL IVA", "ACTIVO", D, 3, "1.1", true],
  ["1.2.01", "MUEBLES Y ENSERES", "ACTIVO", D, 3, "1.2", true], ["1.2.02", "EQUIPO DE COMPUTACION", "ACTIVO", D, 3, "1.2", true],
  ["1.2.03", "VEHICULOS", "ACTIVO", D, 3, "1.2", true], ["1.2.04", "DEPRECIACION ACUMULADA", "ACTIVO", A, 3, "1.2", true],
  ["2.1", "PASIVO CORRIENTE", "PASIVO", A, 2, "2", false], ["2.2", "PASIVO NO CORRIENTE", "PASIVO", A, 2, "2", false],
  ["2.1.01", "CUENTAS POR PAGAR", "PASIVO", A, 3, "2.1", true], ["2.1.02", "DEBITO FISCAL IVA", "PASIVO", A, 3, "2.1", true], ["2.1.03", "IT POR PAGAR", "PASIVO", A, 3, "2.1", true],
  ["2.1.04", "SUELDOS POR PAGAR", "PASIVO", A, 3, "2.1", true], ["2.1.05", "APORTES PATRONALES POR PAGAR", "PASIVO", A, 3, "2.1", true], ["2.2.01", "PRESTAMOS BANCARIOS", "PASIVO", A, 3, "2.2", true],
  ["3.1", "CAPITAL", "PATRIMONIO", A, 2, "3", false], ["3.1.01", "CAPITAL SOCIAL", "PATRIMONIO", A, 3, "3.1", true], ["3.1.02", "RESULTADOS ACUMULADOS", "PATRIMONIO", A, 3, "3.1", true],
  ["3.1.03", "RESULTADO DEL EJERCICIO", "PATRIMONIO", A, 3, "3.1", true],
  ["4.1", "INGRESOS OPERATIVOS", "INGRESO", A, 2, "4", false], ["4.1.01", "VENTAS", "INGRESO", A, 3, "4.1", true], ["4.1.02", "DEVOLUCIONES SOBRE VENTAS", "INGRESO", D, 3, "4.1", true],
  ["4.1.03", "DESCUENTOS SOBRE VENTAS", "INGRESO", D, 3, "4.1", true], ["4.2", "OTROS INGRESOS", "INGRESO", A, 2, "4", false], ["4.2.01", "INGRESOS FINANCIEROS", "INGRESO", A, 3, "4.2", true],
  ["5.1", "GASTOS DE ADMINISTRACION", "GASTO", D, 2, "5", false], ["5.1.01", "SUELDOS Y SALARIOS", "GASTO", D, 3, "5.1", true], ["5.1.02", "APORTES PATRONALES", "GASTO", D, 3, "5.1", true],
  ["5.1.03", "ALQUILERES", "GASTO", D, 3, "5.1", true], ["5.1.04", "SERVICIOS BASICOS", "GASTO", D, 3, "5.1", true], ["5.1.05", "DEPRECIACION", "GASTO", D, 3, "5.1", true],
  ["5.1.06", "MATERIAL DE ESCRITORIO", "GASTO", D, 3, "5.1", true], ["5.2", "GASTOS DE VENTA", "GASTO", D, 2, "5", false], ["5.2.01", "COMISIONES SOBRE VENTAS", "GASTO", D, 3, "5.2", true],
  ["5.2.02", "PUBLICIDAD Y PROPAGANDA", "GASTO", D, 3, "5.2", true], ["5.3", "GASTOS FINANCIEROS", "GASTO", D, 2, "5", false], ["5.3.01", "INTERESES BANCARIOS", "GASTO", D, 3, "5.3", true],
  ["5.3.02", "COMISIONES BANCARIAS", "GASTO", D, 3, "5.3", true], ["6.1", "COSTO DE VENTAS", "COSTO", D, 2, "6", false], ["6.1.01", "COSTO DE MERCADERIAS VENDIDAS", "COSTO", D, 3, "6.1", true],
];

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const ids = new Map<string, number>();
  for (const [codigo, nombre, tipo, naturaleza, nivel, padre, det] of CUENTAS) {
    const idPadre = padre ? ids.get(padre) ?? null : null;
    const r = await sql`INSERT INTO plan_cuentas (codigo, nombre, tipo, naturaleza, nivel, id_padre, es_detalle, estado)
      VALUES (${codigo}, ${nombre}, ${tipo}, ${naturaleza}, ${nivel}, ${idPadre}, ${det}, 'ACTIVO')
      ON CONFLICT (codigo) DO UPDATE SET codigo = EXCLUDED.codigo RETURNING id`;
    ids.set(codigo, Number(r[0].id));
  }
  console.log(`Plan de cuentas: ${CUENTAS.length} cuentas.`);
}
main();
