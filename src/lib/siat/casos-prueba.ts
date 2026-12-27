/** Port de SiatSecretTestController (casos CP): facturas de prueba para la certificación SIAT, solo en Pruebas/Piloto. */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { cajaSesiones, clientes, detalleFactura, facturas, productos, siatFacturas, sinCatalogos } from "@/db/schema";
import { establecerConfig, obtenerConfig } from "@/lib/nucleo/configuraciones";
import { filaConfig } from "./credenciales";
import { emitirFactura, xmlDeFactura } from "./emision";
import DEFINICIONES from "./datos/casos-prueba.json";

type Def = { modulo: string; enunciado: string; td: string; nit: string; nom: string; comp?: string; bonif?: boolean; bonif_pct?: number; desc_pct?: number; monto_especial?: number };
const DEFS = DEFINICIONES as unknown as Record<string, Def>;

/* La emisión reemplaza el número por el F-000000 del ambiente: la relación caso → factura se guarda aparte. */
const CLAVE = "siat_test_casos";
async function mapa(): Promise<Record<string, number>> {
  try { return JSON.parse((await obtenerConfig(CLAVE, "{}")) || "{}"); } catch { return {}; }
}
const guardarMapa = (m: Record<string, number>) => establecerConfig(CLAVE, JSON.stringify(m), "json", "siat", "Casos de prueba SIAT (CP → id de factura)");

async function existentes(m: Record<string, number>) {
  const ids = Object.values(m);
  return ids.length ? db.select().from(facturas).where(inArray(facturas.id, ids)) : [];
}

export async function generar(idUsuario: number) {
  const prods = await db.select({ id: productos.id, precio: productos.precioVenta }).from(productos).where(eq(productos.estado, "ACTIVO")).orderBy(productos.id).limit(4);
  if (!prods.length) return { success: false, error: "No hay productos activos" };
  let [caja] = await db.select({ id: cajaSesiones.id }).from(cajaSesiones).where(and(eq(cajaSesiones.idUsuario, idUsuario), eq(cajaSesiones.estado, "ABIERTA"))).limit(1);
  if (!caja) [caja] = await db.insert(cajaSesiones).values({ idUsuario }).returning({ id: cajaSesiones.id });
  const leyendas = await db.select({ d: sinCatalogos.descripcion }).from(sinCatalogos).where(eq(sinCatalogos.catalogo, "leyenda"));
  const leyenda = () => leyendas[Math.floor(Math.random() * leyendas.length)]?.d ?? "Ley N 453: El proveedor debe brindar atencion sin discriminacion";
  const pv = Number((await filaConfig())?.codigoPuntoVenta ?? 0);

  const m = await mapa();
  const vivos = new Set((await existentes(m)).map((f) => f.id));
  let total = 0;
  for (const [cp, c] of Object.entries(DEFS)) {
    if (m[cp] && vivos.has(m[cp])) continue;
    const datos = { tipoDocumento: c.td, nombre: c.nom, complemento: c.comp ?? "", correo: "test@test.com", estado: "ACTIVO" };
    const [cli] = await db.insert(clientes).values({ nitCi: c.nit, ...datos }).onConflictDoUpdate({ target: clientes.nitCi, set: datos }).returning({ id: clientes.id });
    let suma = 0;
    const items = prods.map((p, i) => {
      const precio = Number(p.precio ?? 50) + i * 10;
      const esBonif = !!c.bonif && i === 0;
      const pct = esBonif ? (c.bonif_pct ?? 0) : !c.bonif && i === 0 ? (c.desc_pct ?? 0) : 0;
      const desc = Math.round(precio * pct) / 100;
      const sub = esBonif ? precio : precio - desc;
      suma += sub;
      return { idProducto: p.id, cantidad: "1", precioUnitario: precio.toFixed(2), descuentoTipo: pct > 0 ? "%" : "BS", descuentoValor: desc.toFixed(2), esBonificacion: esBonif, subtotal: sub.toFixed(2) };
    });
    const monto = (suma || c.monto_especial || 100).toFixed(2);
    const [f] = await db.insert(facturas).values({ idCliente: cli.id, idUsuario, idCajaSesion: caja.id, numeroFactura: cp, total: monto, estado: "PENDIENTE_SIAT",
      formaPago: "EFECTIVO", fechaEmision: new Date(), descuentoTipo: "BS", descuentoValor: "0", montoEfectivo: monto, totalPagado: monto, totalSaldo: "0",
      leyendaSeleccionada: leyenda(), codigoEmisionSiat: 1, codigoPuntoVenta: pv }).returning({ id: facturas.id });
    await db.insert(detalleFactura).values(items.map((it) => ({ ...it, idFactura: f.id })));
    m[cp] = f.id; total++;
    await guardarMapa(m); // se guarda caso por caso: si se corta, al repetir no se duplica
  }
  return { success: true, total };
}

/** Anula (no borra) los casos que nunca se enviaron al SIAT y vuelve a crearlos; los ya enviados conservan su registro. */
export async function reintegrar(idUsuario: number) {
  const m = await mapa();
  const ids = Object.values(m);
  if (ids.length) {
    const enviados = new Set((await db.select({ id: siatFacturas.idFactura }).from(siatFacturas).where(inArray(siatFacturas.idFactura, ids))).map((x) => Number(x.id)));
    const borrar = ids.filter((id) => !enviados.has(id));
    if (borrar.length) {
      await db.update(facturas).set({ estado: "ANULADA", updatedAt: new Date() }).where(inArray(facturas.id, borrar));
    }
  }
  await guardarMapa({});
  return generar(idUsuario);
}

export async function listar() {
  const m = await mapa();
  const porId = new Map((await existentes(m)).map((f) => [f.id, f]));
  return Object.entries(m).flatMap(([cp, id]) => {
    const f = porId.get(id);
    return f ? [{ id, cp, enunciado: DEFS[cp]?.enunciado ?? cp, modulo: DEFS[cp]?.modulo ?? "General", total: Number(f.total ?? 0).toFixed(2),
      estado: String((f.estado === "ANULADA" && f.estado) || f.estadoSiat || f.estado || "PENDIENTE").toUpperCase() }] : [];
  });
}

const esCaso = async (id: number) => Object.values(await mapa()).includes(id);

export async function emitir(id: number, idUsuario: number, req: Request) {
  if (!(await esCaso(id))) return { success: false, error: "No es un caso de prueba" };
  // Lo anulado y lo que el SIN ya tiene no se vuelve a enviar
  const [f] = await db.select({ estado: facturas.estado, siat: facturas.estadoSiat }).from(facturas).where(eq(facturas.id, id)).limit(1);
  if (f?.estado === "ANULADA") return { success: false, error: "El caso está anulado: no se puede emitir" };
  if (["VALIDADA", "ACEPTADA", "ENVIADA", "REVERTIDA"].includes(f?.siat ?? "")) return { success: false, error: "El caso ya fue enviado al SIAT" };
  const bonif = await db.select({ id: detalleFactura.id }).from(detalleFactura).where(and(eq(detalleFactura.idFactura, id), sql`${detalleFactura.esBonificacion} is true`)).limit(1);
  // Se usa el punto de venta seleccionado para facturar: es el único con configuración activa
  const pv = Number((await filaConfig())?.codigoPuntoVenta ?? 0);
  return emitirFactura(id, { idUsuario, sector: bonif.length ? 35 : 1, pv, req });
}

export async function detalle(id: number) {
  if (!(await esCaso(id))) return { success: false, error: "No es un caso de prueba" };
  const [f] = await db.select().from(facturas).where(eq(facturas.id, id)).limit(1);
  if (!f) return { success: false, error: "Factura no encontrada" };
  const [r] = await db.select().from(siatFacturas).where(eq(siatFacturas.idFactura, id)).limit(1);
  return { success: true, estado: f.estadoSiat || f.estado, cuf: f.cuf, codigo_recepcion: f.codigoRecepcion, total: f.total,
    mensaje_error: r?.mensajeError ?? null, estado_general: r?.estadoGeneral ?? null, xml: await xmlDeFactura(id) };
}
