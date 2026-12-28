"use client";
import React from "react";
import Link from "next/link";
import PrintFormatSelector, { type FormatoImpresion } from "@/components/comunes/PrintFormatSelector";
import { api, btn, box, money, th, td, useBorrador, RespCompras } from "../ui";

type Art = { id: number; nombre: string; marca?: string; cantidad: number; precioUnit: number; precioVenta?: number; existencia?: number; existenciaTotal?: number; checked?: boolean };
type Prod = { id: number; codigo?: string; codigo_barras?: string; nombre_comercial?: string; nombre_generico?: string; marca?: string; precio_compra?: number; precio_venta?: number; existencia?: number; existencia_total?: number; vencimiento?: string };
type Col = "nombre_comercial" | "marca" | "existencia" | "vencimiento" | "existencia_total";
const COLS: [Col, string][] = [["nombre_comercial", "NOMBRE COMERCIAL"], ["marca", "MARCA"], ["existencia", "EXISTENCIA"], ["vencimiento", "VENCIMIENTO"], ["existencia_total", "EXISTENCIA TOTAL"]];
const TC = 6.96;
const has = (v: unknown, q: string) => String(v ?? "").toLowerCase().includes(q);
const MAX = 500;

/** Celda numérica: se confirma al salir o con Enter, como al editar una celda en el original. */
function Num({ valor, onOk, step }: { valor: number; onOk: (n: number) => void; step?: string }) {
  const [t, setT] = React.useState<string | null>(null);
  const ok = () => { if (t !== null) onOk(parseFloat(t)); setT(null); };
  return <input type="number" step={step} min={0} style={{ ...box, width: 80, textAlign: "right" }} value={t ?? String(valor)} onChange={(e) => setT(e.target.value)} onBlur={ok} onKeyDown={(e) => e.key === "Enter" && ok()} />;
}

function Menu({ titulo, color, children }: { titulo: string; color: string; children: React.ReactNode }) {
  const [ab, setAb] = React.useState(false);
  return (
    <div style={{ position: "relative", display: "inline-block" }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAb(false); }}>
      <button type="button" title={titulo} onClick={(e) => { e.currentTarget.focus(); setAb(!ab); }} style={{ background: "none", border: "none", cursor: "pointer", color, fontSize: "1.3rem", fontWeight: "bold" }}>⋯</button>
      {ab && <div onClick={() => setAb(false)} style={{ position: "absolute", top: "100%", right: 0, background: "#fff", border: "1px solid #ddd", borderRadius: 6, boxShadow: "0 4px 16px rgba(0,0,0,.15)", minWidth: 180, zIndex: 100 }}>{children}</div>}
    </div>
  );
}
const item: React.CSSProperties = { display: "block", width: "100%", textAlign: "left", padding: "10px 16px", color: "#333", textDecoration: "none", fontSize: "0.93rem", background: "none", border: "none", borderBottom: "1px solid #f0f0f0", cursor: "pointer" };

// Líneas entre filas y columnas, y cada lista con su propio desplazamiento (antes crecía sin fin en pantallas chicas).
const CSS_PEDIDOS = `
.cz-pedidos .ped-lista{flex:none!important;height:44vh;min-height:220px;max-height:none!important;overflow:auto!important}
.cz-pedidos .ped-arts{flex:none!important;min-height:120px;max-height:44vh!important;overflow:auto!important}
.cz-pedidos .ped-lista::-webkit-scrollbar,.cz-pedidos .ped-arts::-webkit-scrollbar{width:10px;height:10px}
.cz-pedidos .ped-lista::-webkit-scrollbar-thumb,.cz-pedidos .ped-arts::-webkit-scrollbar-thumb{background:var(--primary,#1a7f8e);border-radius:8px}
.cz-pedidos table td{border-bottom:1px solid #cbd8da!important;border-right:1px solid #dde7e8}
.cz-pedidos table th{border-right:1px solid rgba(255,255,255,.35)}
.cz-pedidos table tbody tr:nth-child(even){background:#eef6f6}
`;

export default function Pedidos() {
  const [arts, setArts] = React.useState<Art[]>([]);
  const [prov, setProv] = React.useState(""); const [desc, setDesc] = React.useState(0);
  const [prods, setProds] = React.useState<Prod[]>([]);
  const [campo, setCampo] = React.useState("nombre"); const [q, setQ] = React.useState(""); const [q2, setQ2] = React.useState("");
  const [orden, setOrden] = React.useState<{ c: Col; d: 1 | -1 }>({ c: "nombre_comercial", d: 1 });
  const [barras, setBarras] = React.useState("");
  const [formato, setFormato] = React.useState<number | null>(null);
  const [guardando, setGuardando] = React.useState(false);
  const impreso = React.useRef<{ firma: string; id: number } | null>(null);
  const barrasRef = React.useRef<HTMLInputElement>(null); const descRef = React.useRef<HTMLInputElement>(null);
  const focoDesc = () => descRef.current?.focus();

  React.useEffect(() => { api("/api/compras/productos-stock").then((r) => setProds(r.data.productos ?? [])); }, []);
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); barrasRef.current?.focus(); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  const b = useBorrador("pedidoTemporal", { arts, prov, desc }, (v) => !v.arts.length && !v.prov, (v) => { setArts(v?.arts ?? []); setProv(v?.prov ?? ""); setDesc(v?.desc ?? 0); });

  const visibles = React.useMemo(() => {
    const a = q.trim().toLowerCase(), c = q2.trim().toLowerCase();
    const k = campo === "codigo" ? "codigo" : campo === "generico" ? "nombre_generico" : campo === "marca" ? "marca" : "nombre_comercial";
    return prods
      .filter((p) => !a || has(p[k], a))
      .filter((p) => !c || has(p.nombre_comercial, c) || has(p.marca, c) || has(p.codigo, c) || has(p.nombre_generico, c))
      .sort((x, y) => orden.d * (typeof x[orden.c] === "number" ? Number(x[orden.c]) - Number(y[orden.c]) : String(x[orden.c] ?? "").localeCompare(String(y[orden.c] ?? ""))));
  }, [prods, campo, q, q2, orden]);

  const agregar = (p: Prod) => setArts((l) => l.some((x) => x.id === p.id)
    ? l.map((x) => x.id === p.id ? { ...x, cantidad: x.cantidad + 1 } : x)
    : [...l, { id: p.id, nombre: p.nombre_comercial || "", marca: p.marca || "", cantidad: 1, precioUnit: Number(p.precio_compra) || 0, precioVenta: Number(p.precio_venta) || 0, existencia: Number(p.existencia) || 0, existenciaTotal: Number(p.existencia_total) || 0 }]);
  const porBarras = () => {
    const c = barras.trim().toLowerCase(); if (!c) return;
    const p = prods.find((x) => String(x.codigo ?? "").toLowerCase() === c || String(x.codigo_barras ?? "").toLowerCase() === c);
    if (p) agregar(p); else alert("Producto no encontrado");
    setBarras("");
  };
  const upd = (i: number, patch: Partial<Art>) => setArts((l) => l.map((x, j) => j === i ? { ...x, ...patch } : x));
  const cambiarCantidad = (i: number, n: number) => {
    const c = Math.max(1, Math.trunc(n) || 1);
    // Mismo tope que el original: no se puede escribir más que la existencia.
    if (arts[i].existencia !== undefined && c > arts[i].existencia!) return alert("No puedes agregar más de la existencia disponible.");
    upd(i, { cantidad: c });
  };

  const totalBs = arts.reduce((s, a) => s + a.cantidad * a.precioUnit, 0);
  const cantidad = arts.reduce((s, a) => s + a.cantidad, 0);
  const pagar = Math.max(0, totalBs - desc);

  const nuevo = () => { setArts([]); setProv(""); setDesc(0); impreso.current = null; b.limpiar(); };
  const enviar = async (proveedor: string) => {
    setGuardando(true);
    const r = await api("/api/compras/pedidos", "POST", { proveedor, descuento: desc, total: pagar, articulos: arts });
    setGuardando(false);
    return r;
  };
  const guardar = async () => {
    if (!arts.length) return alert("Agrega al menos un artículo.");
    if (desc < 0 || desc > totalBs + 0.005) return alert("El descuento no puede ser negativo ni mayor que el total.");
    // Si ya se guardó al imprimir y no cambió nada, no se crea otro pedido igual.
    if (impreso.current?.firma === JSON.stringify([prov, desc, arts])) { alert("Pedido guardado. ID: " + impreso.current.id); return nuevo(); }
    const r = await enviar(prov);
    if (r.data.success) { alert("Pedido guardado. ID: " + r.data.pedido_id); nuevo(); } else alert(r.data.message || "Error al guardar");
  };
  // Como el original: imprimir guarda el pedido y luego pregunta el formato. Reimprimir sin cambios no lo duplica.
  const imprimir = async () => {
    if (!arts.length) return alert("No hay artículos para imprimir");
    if (desc < 0 || desc > totalBs + 0.005) return alert("El descuento no puede ser negativo ni mayor que el total.");
    const firma = JSON.stringify([prov, desc, arts]);
    if (impreso.current?.firma === firma) return setFormato(impreso.current.id);
    const r = await enviar(prov);
    if (!r.data.success || !r.data.pedido_id) return alert("Error al guardar el pedido: " + (r.data.message || "Desconocido"));
    impreso.current = { firma, id: r.data.pedido_id };
    setFormato(r.data.pedido_id);
  };
  const verFormato = (f: FormatoImpresion) => (window as any).chavixVista.abrir({ url: `/compras/pedidos/${formato}/preview-impresion?formato=${f}`, titulo: "Pedido de compra", formato: f }); // eslint-disable-line @typescript-eslint/no-explicit-any
  const cerrarFormato = React.useCallback(() => setFormato(null), []);

  const cab: React.CSSProperties = { ...th, cursor: "pointer", whiteSpace: "nowrap" };
  const num: React.CSSProperties = { ...td, textAlign: "right" };
  return (
    <div className="cz-wrap cz-pedidos" style={{ display: "flex", flexDirection: "column", height: "100%", background: "#fff", fontFamily: "'Segoe UI', Arial, sans-serif" }}>
      <RespCompras />
      <style>{CSS_PEDIDOS}</style>
      {b.aviso}
      <div style={{ flex: 1, minHeight: 260, display: "flex", flexDirection: "column", borderBottom: "2px solid var(--primary, #1a7f8e)" }}>
        <div className="cz-bar" style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderBottom: "1px solid #eee" }}>
          <select value={campo} onChange={(e) => setCampo(e.target.value)} style={{ ...box, minWidth: 130, background: "var(--primary, #1a7f8e)", color: "#fff" }}>
            <option value="nombre">Nombre Comercial</option><option value="codigo">Código</option><option value="generico">Nombre Genérico</option><option value="marca">Marca</option>
          </select>
          <input placeholder="Buscar" value={q} onChange={(e) => { setQ(e.target.value); setQ2(""); }} style={{ ...box, flex: 1 }} />
          <input placeholder="Buscar en resultados..." value={q2} onChange={(e) => setQ2(e.target.value)} style={{ ...box, flex: 1 }} />
          <input ref={barrasRef} placeholder="Código de barras... (F9)" value={barras} onChange={(e) => setBarras(e.target.value)} onKeyDown={(e) => e.key === "Enter" && porBarras()} style={{ ...box, width: 170 }} />
          <Menu titulo="Opciones" color="#555">
            <Link href="/inventario/productos" style={item}>Productos</Link>
            <Link href="/compras/proveedores" style={item}>Proveedores</Link>
            <Link href="/compras/registro" style={item}>Compra</Link>
          </Menu>
        </div>
        <div className="ped-lista" style={{ flex: 1, overflow: "auto", minHeight: 0 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{COLS.map(([c, t]) => <th key={c} style={cab} onClick={() => setOrden({ c, d: orden.c === c ? (orden.d === 1 ? -1 : 1) : 1 })}>{t}{orden.c === c ? (orden.d === 1 ? " ▲" : " ▼") : ""}</th>)}</tr></thead>
            <tbody>{visibles.slice(0, MAX).map((p) => (
              <tr key={p.id} onClick={() => agregar(p)} style={{ cursor: "pointer" }}>
                <td style={td}>{p.nombre_comercial}</td><td style={td}>{p.marca}</td><td style={num}>{money(p.existencia)}</td><td style={{ ...td, textAlign: "center" }}>{p.vencimiento}</td><td style={num}>{money(p.existencia_total)}</td>
              </tr>))}</tbody>
          </table>
          {visibles.length > MAX && <p style={{ textAlign: "center", color: "#888", fontSize: 12 }}>Se muestran {MAX} de {visibles.length}. Use la búsqueda para ver el resto.</p>}
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 320, display: "flex", flexDirection: "column" }}>
        <div className="cz-bar" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, background: "var(--primary, #1a7f8e)", color: "#fff", padding: "6px 12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <b>Pedido: {arts.length}</b><span>Proveedor</span>
            <input maxLength={255} value={prov} onChange={(e) => setProv(e.target.value)} style={{ ...box, width: 220, maxWidth: "100%" }} />
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button title="Guardar" onClick={guardar} disabled={guardando} style={{ background: "none", border: "none", cursor: "pointer", color: "#fff", fontSize: "1.1rem" }}><i className="fa fa-save" aria-hidden="true" /></button>
            <Menu titulo="Opciones" color="#fff">
              <Link href="/compras/registro" style={item}>Convertir a Compra</Link>
            </Menu>
          </div>
        </div>
        <div className="ped-arts" style={{ flex: 1, overflow: "auto", minHeight: 0 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Nombre Comercial", "Marca", "Cantidad Total", "Precio Unit.", "Precio Total", "P.Unit Venta", "Existencia", "Existencia Total", "Quitar"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{arts.map((a, i) => (
              <tr key={a.id}>
                <td style={td}>{a.nombre}</td><td style={td}>{a.marca}</td>
                <td style={td}><Num valor={a.cantidad} onOk={(n) => cambiarCantidad(i, n)} /></td>
                <td style={td}><Num valor={a.precioUnit} step="0.01" onOk={(n) => upd(i, { precioUnit: Math.max(0, n || 0) })} /></td>
                <td style={num}>{money(a.cantidad * a.precioUnit)}</td><td style={num}>{money(a.precioVenta)}</td><td style={num}>{a.existencia}</td><td style={num}>{a.existenciaTotal}</td>
                <td style={{ ...td, textAlign: "center" }}><button aria-label="Quitar" onClick={() => setArts(arts.filter((_, j) => j !== i))} style={{ background: "none", border: "none", cursor: "pointer" }}>🗑️</button></td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="cz-sum" style={{ display: "flex", justifyContent: "flex-end", gap: 30, padding: "5px 12px", background: "#f9f9f9", borderTop: "1px solid #ddd", fontWeight: 600 }}><span>Total: {money(totalBs)}</span><span>Importe: {money(totalBs)}</span></div>
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, padding: "4px 12px", borderTop: "1px solid #eee" }}>
          <button onClick={focoDesc} style={{ background: "#fff", color: "#dc3545", border: "2px solid #dc3545", padding: "3px 14px", borderRadius: 4, cursor: "pointer", fontWeight: 600 }}>Descuento</button>
          <input ref={descRef} type="number" step="0.01" min={0} style={{ ...box, width: 80, textAlign: "right" }} value={desc} onChange={(e) => setDesc(parseFloat(e.target.value) || 0)} />
        </div>
        <div className="cz-sum" style={{ display: "flex", justifyContent: "space-between", padding: "6px 12px", background: "#f5f5f5", borderTop: "2px solid #ddd" }}>
          <span className="cz-sum" style={{ display: "flex", gap: 20 }}><span>Cantidad: <b>{money(cantidad)}</b></span><span style={{ color: "#28a745" }}>$us: <b>{money(pagar / TC)}</b></span></span>
          <span style={{ fontSize: "1.1rem", fontWeight: 700 }}>Total a pagar: {money(pagar)}</span>
        </div>
        <div className="cz-bar" style={{ display: "flex", justifyContent: "space-between", padding: "6px 12px", borderTop: "1px solid #eee" }}>
          <button style={btn("#343a40")} onClick={nuevo}>+ Nuevo</button>
          <span style={{ display: "flex", gap: 10 }}>
            <button style={btn("#6c757d")} onClick={imprimir} disabled={guardando}><i className="fa fa-print" aria-hidden="true" /> Imprimir</button>
            <button style={btn("var(--primary, #1a7f8e)")} onClick={guardar} disabled={guardando}><i className="fa fa-save" aria-hidden="true" /> Guardar</button>
          </span>
        </div>
      </div>
      <PrintFormatSelector abierto={formato !== null} onElegir={verFormato} onCerrar={cerrarFormato} />
    </div>
  );
}
