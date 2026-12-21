"use client";
import React from "react";
import { api, btn, box, money, Tabla, useBorrador, RespCompras } from "../ui";

type Art = { id: number; nombre: string; cantidad: number; precioUnit: number };
type Prod = { id: number; nombre_comercial: string; precio_compra: number };

export default function Pedidos() {
  const [arts, setArts] = React.useState<Art[]>([]);
  const [prov, setProv] = React.useState(""); const [desc, setDesc] = React.useState(0);
  const [prods, setProds] = React.useState<Prod[]>([]); const [q, setQ] = React.useState("");
  const [cant, setCant] = React.useState(1); const [precio, setPrecio] = React.useState(""); const [pid, setPid] = React.useState<Prod | null>(null);
  React.useEffect(() => { api("/api/compras/productos-stock").then((r) => setProds(r.data.productos ?? [])); }, []);
  const b = useBorrador("pedidoTemporal", { arts, prov, desc }, (v) => !v.arts.length && !v.prov, (v) => { setArts(v?.arts ?? []); setProv(v?.prov ?? ""); setDesc(v?.desc ?? 0); });
  const total = arts.reduce((s, a) => s + a.cantidad * a.precioUnit, 0);
  const sug = q.length >= 2 ? prods.filter((p) => p.nombre_comercial?.toLowerCase().includes(q.toLowerCase())).slice(0, 15) : [];
  const agregar = () => {
    if (!pid) return alert("Seleccione un producto");
    setArts([...arts, { id: pid.id, nombre: pid.nombre_comercial, cantidad: cant || 1, precioUnit: parseFloat(precio) || 0 }]);
    setPid(null); setQ(""); setCant(1); setPrecio("");
  };
  const guardar = async () => {
    if (!arts.length) return alert("Agregue al menos un artículo");
    const r = await api("/api/compras/pedidos", "POST", { proveedor: prov, descuento: desc, total, articulos: arts });
    if (r.data.success) { alert(`${r.data.message} — ID: ${r.data.pedido_id}`); setArts([]); setProv(""); setDesc(0); b.limpiar(); } else alert(r.data.message || "Error");
  };
  const imprimir = () => {
    if (!arts.length) return alert("No hay artículos en el pedido.");
    const w = window.open("", "_blank"); if (!w) return alert("Permite ventanas emergentes para imprimir.");
    w.document.write(`<html><body style="font-family:Arial"><h2>PEDIDO DE COMPRA</h2><p>Proveedor: ${prov || "Sin especificar"}</p><table border=1 cellpadding=5 style="border-collapse:collapse;width:100%"><tr><th>Producto</th><th>Cantidad</th><th>P. Unitario</th><th>Subtotal</th></tr>${arts.map((a) => `<tr><td>${a.nombre}</td><td>${a.cantidad}</td><td>Bs ${money(a.precioUnit)}</td><td>Bs ${money(a.cantidad * a.precioUnit)}</td></tr>`).join("")}</table><p>Descuento: Bs ${money(desc)}<br><b>Total: Bs ${money(total - desc)}</b></p></body></html>`);
    w.document.close(); w.print();
  };
  return (
    <div className="cz-wrap" style={{ padding: 16, fontFamily: "'Segoe UI', Arial, sans-serif" }}>
      <RespCompras />
      {b.aviso}
      <div style={{ background: "#fff", borderRadius: 8, padding: 14, boxShadow: "0 1px 4px rgba(0,0,0,.06)" }}>
        <h6 style={{ fontWeight: 600, color: "#1a2836" }}>Nuevo Pedido de Compra</h6>
        <div className="cz-bar" style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "flex-end" }}>
          <div style={{ flex: 2 }}><small>Proveedor</small><input style={{ ...box, width: "100%" }} placeholder="Nombre del proveedor" value={prov} onChange={(e) => setProv(e.target.value)} /></div>
          <div style={{ flex: 1 }}><small>Descuento (Bs)</small><input type="number" step="0.01" style={{ ...box, width: "100%" }} value={desc} onChange={(e) => setDesc(parseFloat(e.target.value) || 0)} /></div>
          <button style={btn("#28a745")} onClick={guardar}>Guardar</button><button style={btn("#6c757d")} onClick={imprimir} title="Imprimir pedido">🖨</button><button style={btn("#17a2b8")} title="Imprimir el último pedido guardado" onClick={async () => { const r = await api("/api/compras/pedidos"); const u = Array.isArray(r.data) ? r.data[0] : null; u ? window.open(`/compras/pedidos/${u.id}/preview-impresion`, "_blank") : alert("No hay pedidos guardados."); }}>Ver impresión</button>
        </div>
        <div className="cz-bar" style={{ display: "flex", gap: 8, position: "relative" }}>
          <div style={{ flex: 2, position: "relative" }}>
            <input style={{ ...box, width: "100%" }} placeholder="Buscar producto..." value={q} onChange={(e) => { setQ(e.target.value); setPid(null); }} />
            {sug.length > 0 && !pid && <div className="cz-sug" style={{ position: "absolute", zIndex: 10, background: "#fff", border: "1px solid #ddd", width: "100%", maxHeight: 150, overflowY: "auto", fontSize: 12 }}>
              {sug.map((p) => <div key={p.id} style={{ padding: "4px 8px", cursor: "pointer", borderBottom: "1px solid #eee" }} onClick={() => { setPid(p); setQ(p.nombre_comercial); setPrecio(String(p.precio_compra ?? "")); }}>{p.nombre_comercial}</div>)}
            </div>}
          </div>
          <input type="number" min={1} style={{ ...box, width: 70 }} value={cant} onChange={(e) => setCant(parseInt(e.target.value) || 1)} />
          <input type="number" step="0.01" style={{ ...box, width: 110 }} placeholder="Precio Unit." value={precio} onChange={(e) => setPrecio(e.target.value)} />
          <button style={btn("#0d6efd")} onClick={agregar}>+</button>
        </div>
        <div style={{ marginTop: 8, height: 220, display: "flex" }}>
          <Tabla cols={["PRODUCTO", "CANT.", "P.UNIT.", "SUBTOTAL", ""]} rows={arts.map((a, i) => [a.nombre,
            // La tabla jspreadsheet convierte las celdas a HTML estático: un <input> controlado no funciona ahí,
            // así que la cantidad se edita con botones −/+ (los onClick sí se re-enlazan).
            <span key="c" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <button onClick={() => setArts(arts.map((x, j) => j === i ? { ...x, cantidad: Math.max(1, x.cantidad - 1) } : x))}>−</button>
              <b>{a.cantidad}</b>
              <button onClick={() => setArts(arts.map((x, j) => j === i ? { ...x, cantidad: x.cantidad + 1 } : x))}>+</button>
            </span>,
            `Bs ${money(a.precioUnit)}`, `Bs ${money(a.cantidad * a.precioUnit)}`, <button key="x" onClick={() => setArts(arts.filter((_, j) => j !== i))}>✕</button>])} />
        </div>
        <div style={{ textAlign: "right", fontWeight: 700 }}>Total: Bs {money(total)}</div>
      </div>
      <div style={{ textAlign: "center", color: "#6c757d", fontSize: 13, padding: 12 }}>Los pedidos se guardan como registro temporal para control de requerimientos de compra.</div>
    </div>
  );
}
