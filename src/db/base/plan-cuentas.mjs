// Plan de cuentas estándar (mismo contenido que scripts/seed-plan-cuentas.ts).
// Columnas: codigo, nombre, tipo, naturaleza, nivel, código del padre, es de detalle.
const D = "DEUDORA", A = "ACREEDORA";
export const CUENTAS = [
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
