// Pruebas sin servidor ni base de datos:  node --experimental-strip-types scripts/ventas/probar-anulaciones.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ajustesDeStock, cambioDeAsiento, esDevolucionDeDinero, metodoDevolucion } from "../../src/lib/ventas/reglas-anulacion.ts";
import { bloqueDeNota } from "../../src/lib/siat/reglas-cliente.ts";

const linea = (idLote, vendido, devuelto = 0, anulado = 0, idProducto = 1) => ({ idProducto, idLote, vendido, devuelto, anulado });
/** Aplica los ajustes como lo haría la base: lo que entra o sale queda como «anulado» en su lote. */
const aplicar = (lineas, ajustes) => lineas.map((l) => ({ ...l, anulado: l.anulado + ajustes.filter((a) => a.idProducto === l.idProducto && a.idLote === l.idLote).reduce((s, a) => s + a.cantidad, 0) }));

test("anular devuelve a los mismos lotes, una sola vez", () => {
  const venta = [linea(10, 2), linea(11, 3)];
  const a = ajustesDeStock(venta, true);
  assert.deepEqual(a.map((x) => [x.idLote, x.cantidad]), [[10, 2], [11, 3]]);
  assert.deepEqual(ajustesDeStock(aplicar(venta, a), true), []);
});

test("revertir la anulación saca lo mismo una sola vez, y se puede volver a anular", () => {
  const anulada = [linea(10, 2, 0, 2), linea(11, 3, 0, 3)];
  const r = ajustesDeStock(anulada, false);
  assert.deepEqual(r.map((x) => x.cantidad), [-2, -3]);
  const vigente = aplicar(anulada, r);
  assert.deepEqual(ajustesDeStock(vigente, false), []);
  assert.deepEqual(ajustesDeStock(vigente, true).map((x) => x.cantidad), [2, 3]);
});

test("lo ya devuelto por nota de crédito no vuelve a entrar", () => {
  assert.deepEqual(ajustesDeStock([linea(10, 2, 1), linea(11, 3)], true).map((x) => [x.idLote, x.cantidad]), [[10, 1], [11, 3]]);
  assert.deepEqual(ajustesDeStock([linea(10, 1, 1)], true), []);
});

test("una devolución anotada en otro lote no hace volver de más", () => {
  const a = ajustesDeStock([linea(10, 2), linea(11, 0, 1)], true);
  assert.equal(a.reduce((s, x) => s + x.cantidad, 0), 1);
});

test("anular la nota de una venta ya anulada no deja el stock corto", () => {
  // venta 1, nota repuso 1, se anuló la venta (no repuso nada) y luego se anuló la nota: falta 1
  assert.deepEqual(ajustesDeStock([linea(10, 1, 0, 0)], true).map((x) => x.cantidad), [1]);
});

test("factura anulada antes del arreglo: revertirla no descuenta nada", () => {
  assert.deepEqual(ajustesDeStock([linea(10, 1)], false), []);
});

test("qué notas son dinero devuelto", () => {
  const n = { tipo: "CREDITO", estado: "ACTIVO", estadoSiat: null, idFactura: 5, total: 0.1 };
  assert.equal(esDevolucionDeDinero(n, "VALIDA"), true);
  assert.equal(esDevolucionDeDinero({ ...n, estadoSiat: "RECHAZADA", estado: "GENERADA" }, "EMITIDA"), true);
  assert.equal(esDevolucionDeDinero(n, "ANULADA"), false); // la venta entera ya se descontó
  assert.equal(esDevolucionDeDinero({ ...n, estadoSiat: "ANULADA" }, "VALIDA"), false);
  assert.equal(esDevolucionDeDinero({ ...n, tipo: "DEBITO" }, "VALIDA"), false);
  assert.equal(esDevolucionDeDinero({ ...n, idFactura: null }, undefined), false);
});

test("cómo se devolvió el dinero: sin dato es efectivo", () => {
  assert.deepEqual(["QR", "qr", "EFECTIVO", null, "", "otro"].map(metodoDevolucion), ["QR", "QR", "EFECTIVO", "EFECTIVO", "EFECTIVO", "EFECTIVO"]);
});

test("el asiento de una nota nunca se duplica", () => {
  assert.deepEqual(cambioDeAsiento(5, []), { anular: false, crear: true });
  assert.deepEqual(cambioDeAsiento(5, [5]), { anular: false, crear: false });
  assert.deepEqual(cambioDeAsiento(3, [5]), { anular: true, crear: true });
  assert.deepEqual(cambioDeAsiento(0, [5]), { anular: true, crear: false });
  assert.deepEqual(cambioDeAsiento(0, []), { anular: false, crear: false });
});

test("nota de consumidor final: se identifica como en su factura", () => {
  const cliente = { nombre: "CONSUMIDOR FINAL", nit_ci: "1", tipo_documento: "", complemento: null };
  const b = bloqueDeNota(cliente, { nit: "1", nombre: "CONSUMIDOR FINAL" }, {}, 1);
  assert.equal(b.numeroDocumento, "1");
  assert.equal(b.nombreRazonSocial, "CONSUMIDOR FINAL");
  assert.equal(b.codigoTipoDocumentoIdentidad, 1);
  assert.equal(bloqueDeNota(null, { nit: "1", nombre: "" }, { tipoDocumento: "" }, 1).numeroDocumento, "1");
});

test("nota de cliente con carnet o NIT: como antes", () => {
  const b = bloqueDeNota({ nombre: "JUAN", nit_ci: "9999999", tipo_documento: "CI", complemento: "1A" }, { nit: "9999999", nombre: "JUAN" }, {}, 1);
  assert.deepEqual([b.codigoTipoDocumentoIdentidad, b.numeroDocumento, b.complemento, b.nombreRazonSocial], [1, "9999999", "1A", "JUAN"]);
  assert.equal(bloqueDeNota({ tipo_documento: "NIT", nit_ci: "123456" }, { nit: "123456", nombre: "EMPRESA" }, {}, 1).codigoTipoDocumentoIdentidad, 5);
});
