"use client";
import BotonesExportar from "@/components/comunes/BotonesExportar";
// Port de inventario/sin-lote.blade.php, mixto.blade.php y diagnostico-origen.blade.php.
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, btn, Campo, confirmar, input, Modal, notificar, Pagina, useApi } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const celda: CSSProperties = { borderBottom: "1px solid #eee", padding: "7px 9px", textAlign: "left" };
const n = (v: unknown) => Number(v || 0);
// La base guarda created_at en UTC; se muestra en hora de Bolivia.
const local = (s: unknown) => { const t = String(s ?? "").replace(" ", "T"); const d = new Date(/(Z|[+-]\d\d(:?\d\d)?)$/.test(t) ? t.replace(/([+-]\d\d)$/, "$1:00") : `${t}Z`); return Number.isNaN(d.getTime()) ? String(s ?? "") : d.toLocaleString("sv-SE", { timeZone: "America/La_Paz" }).slice(0, 16); };
const fecha = (v: unknown) => String(v ?? "").slice(0, 10);

function Pestanas({ activa }: { activa: "sin" | "mixto" | "diag" }) {
  return (
    <nav style={{ display: "flex", gap: 4, borderBottom: "1px solid #ddd", marginBottom: 12, flexWrap: "wrap" }}>
      {([["sin", "Sin lote", "/inventario/stock-sin-lote"], ["mixto", "Mixto", "/inventario/stock-mixto"], ["diag", "Diagnóstico de origen", "/inventario/diagnostico-origen"]] as const).map(([k, t, href]) =>
        <Link key={k} href={href} style={{ padding: "8px 16px", fontWeight: 600, textDecoration: "none", borderBottom: activa === k ? "3px solid var(--primary, #0d6efd)" : "3px solid transparent" }}>{t}</Link>)}
    </nav>
  );
}
const Kpi = ({ t, v }: { t: string; v: ReactNode }) => <div style={{ border: "1px solid #ddd", borderRadius: 8, padding: "10px 18px", minWidth: 150 }}><div style={{ fontSize: "0.8rem", color: "#888" }}>{t}</div><div style={{ fontSize: "1.35rem", fontWeight: 700 }}>{v}</div></div>;
const Lista = ({ cabeceras, children }: { cabeceras: string[]; children: ReactNode }) => (
  <div style={{ overflow: "auto", maxHeight: "60vh", border: "1px solid #ddd", borderRadius: 6 }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
    <thead><tr>{cabeceras.map((c) => <th key={c} style={celda}>{c}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);

type Forma = { modo: "regularizar" | "editar" | "baja"; p: any; lote?: any };

export default function StockPanel({ mixto = false }: { mixto?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [todos, setTodos] = useState(false);
  const lista = useApi<any[]>(`/api/inventario/${mixto ? "stock-mixto" : "stock-sin-lote"}?todos=${todos ? 1 : 0}&q=${encodeURIComponent(q)}`, (j) => j.productos, []);
  const [detalle, setDetalle] = useState<any>(null);
  const [lotes, setLotes] = useState<any[] | null>(null);
  const [forma, setForma] = useState<Forma | null>(null);
  const [v, setV] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function cargarLotes(id: number) {
    setLotes(null);
    try { setLotes((await api(`/api/inventario/stock-sin-lote/${id}/lotes`)).lotes); } catch (e) { setLotes([]); notificar((e as Error).message, true); }
  }
  const ver = (p: any) => { setDetalle(p); void cargarLotes(p.id); };
  function abrir(modo: Forma["modo"], p: any, lote?: any) {
    setForma({ modo, p, lote });
    setV(lote ? { numero_lote: lote.numero_lote ?? "", cantidad: String(lote.cantidad_actual), fecha_vencimiento: fecha(lote.fecha_vencimiento), fecha_fabricacion: fecha(lote.fecha_fabricacion), costo_unitario: String(lote.costo_unitario ?? "") } : {});
    if (modo === "regularizar") void cargarLotes(p.id);
  }
  async function refrescar(id: number) {
    await lista.cargar();
    if (detalle) {
      // El total por producto cambió: se vuelve a pedir para que el detalle no muestre cifras viejas.
      try {
        const j = await api(`/api/inventario/${mixto ? "stock-mixto" : "stock-sin-lote"}?todos=1&q=${encodeURIComponent(detalle.Nombre_comercial)}`);
        const p = j.productos.find((x: any) => x.id === id);
        if (p) setDetalle(p); else setDetalle(null);
      } catch { setDetalle(null); }
      await cargarLotes(id);
    }
  }
  const maximo = forma ? n(forma.p.sin_lote) + (forma.modo === "editar" ? n(forma.lote.cantidad_actual) : 0) : 0;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!forma || enviando) return;
    const base = `/api/inventario/stock-sin-lote/${forma.p.id}`;
    if (forma.modo === "baja" && !(await confirmar(`¿Dar de baja ${v.cantidad} unidades sin lote de «${forma.p.Nombre_comercial}»? No se puede deshacer.`))) return;
    setEnviando(true);
    try {
      const j = forma.modo === "regularizar" ? await api(`${base}/regularizar`, "POST", v)
        : forma.modo === "baja" ? await api(`${base}/baja`, "POST", { cantidad: v.cantidad, motivo: v.motivo })
        : await api(`${base}/lotes/${forma.lote.id}`, "PUT", v);
      notificar(j.message || "Listo.");
      setForma(null);
      await refrescar(forma.p.id);
    } catch (err) { notificar((err as Error).message, true); }
    finally { setEnviando(false); }
  }
  async function inactivar(l: any) {
    if (enviando || !(await confirmar(`¿Inactivar el lote «${l.numero_lote}»? Sus ${l.cantidad_actual} unidades volverán a "sin lote".`))) return;
    setEnviando(true);
    try {
      const j = await api(`/api/inventario/stock-sin-lote/${detalle.id}/lotes/${l.id}`, "PATCH");
      notificar(j.message || "Lote inactivado.");
      await refrescar(detalle.id);
    } catch (e) { notificar((e as Error).message, true); }
    finally { setEnviando(false); }
  }
  const facturar = (id?: number) => { if (id) sessionStorage.setItem("sl_producto_precargar", String(id)); router.push("/modulo/ventas_facturacion"); };
  const campo = (k: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input style={input} value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} {...extra} />;
  const unidades = lista.datos.reduce((a, p) => a + n(p.sin_lote), 0);
  const valor = lista.datos.reduce((a, p) => a + n(p.sin_lote) * n(p.Precio_venta), 0);

  return (
    <Pagina>
      <Pestanas activa={mixto ? "mixto" : "sin"} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <Kpi t="Productos" v={lista.datos.length} /><Kpi t="Unidades sin lote" v={unidades} />{mixto && <Kpi t="Unidades en lotes" v={lista.datos.reduce((a, p) => a + n(p.en_lotes), 0)} />}<Kpi t="Valor sin lote (Bs)" v={valor.toFixed(2)} />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        <input placeholder="Buscar producto o marca" style={{ ...input, width: 320 }} value={q} onChange={(e) => setQ(e.target.value)} />
        {!mixto && <label><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} /> Mostrar todos los productos</label>}
        <button type="button" style={{ ...btn("#6c757d"), marginLeft: "auto" }} onClick={() => facturar()}>Ir a Facturación</button>
      </div>
      {lista.error && <div style={{ color: "#c62828" }}>{lista.error}</div>}
      <BotonesExportar datos={() => ({ titulo: mixto ? "Productos con stock mixto" : "Productos con stock sin lote", resumen: { "Productos": lista.datos.length, "Unidades sin lote": unidades, "Valor sin lote (Bs)": valor.toFixed(2), ...(q ? { "Búsqueda": q } : {}) },
        cabeceras: ["#", "Producto", "Marca", "Concentración", "Precio venta", "Stock total", "En lotes", "Sin lote"],
        filas: lista.datos.map((p, i) => [i + 1, p.Nombre_comercial, p.marca, p.Concentracion, n(p.Precio_venta).toFixed(2), n(p.stock_total), n(p.en_lotes), n(p.sin_lote)]) })} />
      <Lista cabeceras={["#", "Producto", "Marca", "Concentración", "Precio venta", "Stock total", "En lotes", "SIN LOTE", "Acción"]}>
        {lista.datos.map((p, i) => (
          <tr key={p.id} onDoubleClick={() => ver(p)}>
            <td style={celda}>{i + 1}</td><td style={celda}>{p.Nombre_comercial}</td><td style={celda}>{p.marca}</td><td style={celda}>{p.Concentracion}</td><td style={celda}>{n(p.Precio_venta).toFixed(2)}</td>
            <td style={celda}>{n(p.stock_total)}</td><td style={celda}>{n(p.en_lotes)}</td><td style={{ ...celda, fontWeight: 700, color: "#c62828" }}>{n(p.sin_lote)}</td>
            <td style={{ ...celda, whiteSpace: "nowrap" }}>
              <button type="button" onClick={() => ver(p)}>Detalle</button>{" "}
              <button type="button" disabled={n(p.sin_lote) < 1} onClick={() => abrir("regularizar", p)}>Regularizar</button>{" "}
              <button type="button" disabled={n(p.sin_lote) < 1} onClick={() => abrir("baja", p)}>Dar de baja</button>{" "}
              <button type="button" onClick={() => facturar(p.id)}>Facturar</button>
            </td>
          </tr>))}
      </Lista>

      {detalle && !forma && <Modal titulo={detalle.Nombre_comercial} onClose={() => setDetalle(null)}>
        <p>Stock total: <b>{n(detalle.stock_total)}</b> · En lotes: <b>{n(detalle.en_lotes)}</b> · Sin lote: <b>{n(detalle.sin_lote)}</b></p>
        {!lotes ? <p>Cargando lotes…</p> : !lotes.length ? <p>Este producto no tiene lotes.</p> :
          <Lista cabeceras={["Lote", "Fabricación", "Vencimiento", "Cantidad", "Costo", "Estado", "Observación", ""]}>{lotes.map((l) => (
            <tr key={l.id}><td style={celda}>{l.numero_lote}</td><td style={celda}>{fecha(l.fecha_fabricacion)}</td><td style={celda}>{fecha(l.fecha_vencimiento)}</td><td style={celda}>{l.cantidad_actual}</td><td style={celda}>{n(l.costo_unitario).toFixed(2)}</td><td style={celda}>{l.estado}</td><td style={celda}>{l.observacion}</td>
              <td style={{ ...celda, whiteSpace: "nowrap" }}><button type="button" onClick={() => abrir("editar", detalle, l)}>Editar</button>{" "}<button type="button" disabled={enviando} onClick={() => void inactivar(l)}>Inactivar</button></td></tr>))}</Lista>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
          {n(detalle.sin_lote) > 0 && <button type="button" style={btn("#28a745")} onClick={() => abrir("regularizar", detalle)}>Regularizar</button>}
          <button type="button" style={btn("var(--primary, #0d6efd)")} onClick={() => facturar(detalle.id)}>Facturar</button>
        </div>
      </Modal>}

      {forma && <Modal titulo={`${forma.modo === "editar" ? "Editar lote" : forma.modo === "baja" ? "Dar de baja" : "Regularizar"} — ${forma.p.Nombre_comercial}`} onClose={() => setForma(null)}>
        <form onSubmit={enviar}>
          {forma.modo !== "baja" && <Campo label="Número de lote" req>{campo("numero_lote", { required: true, list: "lotes-existentes" })}</Campo>}
          <datalist id="lotes-existentes">{forma.modo === "regularizar" && lotes?.map((l) => <option key={l.id} value={l.numero_lote} />)}</datalist>
          <Campo label={`Cantidad (máximo ${maximo})`} req>{campo("cantidad", { type: "number", min: forma.modo === "editar" ? 0 : 1, max: maximo, required: true })}</Campo>
          {forma.modo === "baja" ? <Campo label="Motivo" req>{campo("motivo", { required: true })}</Campo> : <>
            <Campo label="Fecha de vencimiento" req>{campo("fecha_vencimiento", { type: "date", required: true })}</Campo>
            <Campo label="Fecha de fabricación">{campo("fecha_fabricacion", { type: "date" })}</Campo>
            <Campo label="Costo unitario">{campo("costo_unitario", { type: "number", min: 0, step: "0.01" })}</Campo>
          </>}
          {forma.modo === "regularizar" && <Campo label="Observación">{campo("observacion")}</Campo>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" style={btn("#6c757d")} onClick={() => setForma(null)}>Cancelar</button>
            <button type="submit" disabled={enviando} style={btn(forma.modo === "baja" ? "#dc3545" : "#28a745")}>{enviando ? "Guardando…" : "Confirmar"}</button>
          </div>
        </form>
      </Modal>}
    </Pagina>
  );
}

export function DiagnosticoOrigen() {
  const d = useApi<{ resumen: any[]; detalle: any[] }>("/api/inventario/diagnostico-origen", (j) => ({ resumen: j.resumen ?? [], detalle: j.detalle ?? [] }), { resumen: [], detalle: [] });
  return (
    <Pagina>
      <Pestanas activa="diag" />
      <p style={{ color: "#888" }}>Movimientos de inventario sin lote: ayuda a ubicar de dónde sale el stock sin lote. Resumen por tipo y motivo, y los últimos 200 movimientos.</p>
      {d.error && <div style={{ color: "#c62828" }}>{d.error}</div>}
      <BotonesExportar datos={() => ({ titulo: "Diagnóstico de stock sin lote", secciones: [
        { titulo: "Resumen por tipo y motivo", cabeceras: ["Tipo", "Motivo", "Movimientos", "Unidades"], filas: d.datos.resumen.map((r) => [r.tipo, r.motivo, r.total_movimientos, r.total_unidades]) },
        { titulo: "Últimos movimientos", cabeceras: ["Fecha", "Tipo", "Motivo", "Producto", "Cantidad", "Usuario"], filas: d.datos.detalle.map((r) => [local(r.created_at), r.tipo, r.motivo, r.Nombre_comercial, r.cantidad, r.usuario]) }] })} />
      <Lista cabeceras={["Tipo", "Motivo", "Movimientos", "Unidades"]}>
        {d.datos.resumen.map((r, i) => <tr key={i}><td style={celda}>{r.tipo}</td><td style={celda}>{r.motivo}</td><td style={celda}>{r.total_movimientos}</td><td style={celda}>{r.total_unidades}</td></tr>)}
      </Lista>
      <div style={{ height: 14 }} />
      <Lista cabeceras={["Fecha", "Tipo", "Motivo", "Producto", "Cantidad", "Usuario"]}>
        {d.datos.detalle.map((r, i) => <tr key={r.id ?? i}><td style={celda}>{local(r.created_at)}</td><td style={celda}>{r.tipo}</td><td style={celda}>{r.motivo}</td><td style={celda}>{r.Nombre_comercial}</td><td style={celda}>{r.cantidad}</td><td style={celda}>{r.usuario}</td></tr>)}
      </Lista>
      {!d.error && !d.datos.detalle.length && <p>No hay movimientos de inventario sin lote registrados.</p>}
    </Pagina>
  );
}
