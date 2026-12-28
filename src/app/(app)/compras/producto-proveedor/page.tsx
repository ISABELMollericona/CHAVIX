"use client";
import React from "react";
import { api, btn, box, money, Tabla, RespCompras } from "../ui";

type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const vacio = { id: 0, id_producto: 0, id_proveedor: 0, codigo_proveedor: "", precio_compra: "", cantidad_minima_pedido: "1", dias_entrega: "0", es_principal: false, activo: true };
const lbl: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#495057", textTransform: "uppercase", display: "block", marginBottom: 4 };

export default function ProductoProveedor() {
  const [lista, setLista] = React.useState<Fila[]>([]); const [prods, setProds] = React.useState<Fila[]>([]); const [provs, setProvs] = React.useState<Fila[]>([]);
  const [q, setQ] = React.useState(""); const [sel, setSel] = React.useState<number | null>(null);
  const [f, setF] = React.useState<typeof vacio | null>(null);
  const cargar = React.useCallback(async () => { const r = await api("/api/producto-proveedor"); setLista((Array.isArray(r.data) ? r.data : []).map((x: Fila) => ({ ...x, id_producto: x.id_producto ?? x.idProducto, id_proveedor: x.id_proveedor ?? x.idProveedor, codigo_proveedor: x.codigo_proveedor ?? x.codigoProveedor, precio_compra: x.precio_compra ?? x.precioCompra, cantidad_minima_pedido: x.cantidad_minima_pedido ?? x.cantidadMinimaPedido, dias_entrega: x.dias_entrega ?? x.diasEntrega, es_principal: x.es_principal ?? x.esPrincipal }))); setSel(null); }, []);
  React.useEffect(() => { cargar(); api("/api/compras/productos-stock").then((r) => setProds(r.data.productos ?? [])); api("/api/proveedores").then((r) => setProvs(r.data.proveedores ?? [])); }, [cargar]);
  const vis = lista.filter((x) => `${x.producto} ${x.proveedor} ${x.codigo_proveedor}`.toLowerCase().includes(q.toLowerCase()));
  const guardar = async () => {
    if (!f?.id_producto || !f.id_proveedor || f.precio_compra === "") return alert("Producto, proveedor y precio de compra son obligatorios.");
    const r = await api("/api/producto-proveedor", "POST", { ...f, precio_compra: Number(f.precio_compra) });
    if (r.data.success) { setF(null); cargar(); } else alert(r.data.message || "Error al guardar");
  };
  const sele = vis[sel ?? -1];
  const alternar = async () => {
    const x = sele; if (!x) return alert("Selecciona un registro primero");
    if (!(await confirm(`¿${x.activo ? "Inactivar" : "Activar"} la relación ${x.producto} — ${x.proveedor}?`))) return;
    const r = await api(`/api/producto-proveedor/${x.id}`, "PATCH"); if (r.data.success) cargar(); else alert(r.data.message || "Error");
  };
  const set = (k: string, v: unknown) => setF({ ...(f as typeof vacio), [k]: v });
  return (
    <div className="cz-wrap" style={{ padding: 15, display: "flex", flexDirection: "column", height: "100%", fontFamily: "'Segoe UI',Arial,sans-serif" }}>
      <RespCompras />
      <input placeholder="Buscar producto o proveedor" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...box, marginBottom: 10 }} />
      <Tabla informe={{ titulo: "Productos por proveedor", resumen: q ? { "Búsqueda": q } : undefined }} cols={["PRODUCTO", "PROVEEDOR", "CÓD. PROVEEDOR", "PRECIO COMPRA", "CANT. MÍN.", "DÍAS ENTREGA", "PRINCIPAL", "ACTIVO"]} sel={sel} onRow={setSel}
        onDbl={(i) => { const x = vis[i]; setF({ id: x.id, id_producto: x.id_producto, id_proveedor: x.id_proveedor, codigo_proveedor: x.codigo_proveedor ?? "", precio_compra: String(x.precio_compra), cantidad_minima_pedido: String(x.cantidad_minima_pedido), dias_entrega: String(x.dias_entrega), es_principal: x.es_principal, activo: x.activo }); }}
        rows={vis.map((x) => [x.producto, x.proveedor, x.codigo_proveedor ?? "", money(x.precio_compra), x.cantidad_minima_pedido, x.dias_entrega, x.es_principal ? "Sí" : "No", x.activo ? "Sí" : "No"])} />
      <div className="cz-bar" style={{ marginTop: 14, display: "flex", gap: 10 }}>
        <button style={btn("#28a745")} onClick={() => setF({ ...vacio })}>+ Agregar nuevo</button>
        <button style={btn("#e67700")} onClick={alternar}>{sele && !sele.activo ? "Activar" : "Inactivar"}</button>
      </div>
      {f && (
        <div className="cz-modal-bg" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div className="cz-modal" style={{ background: "#fff", borderRadius: 14, width: 520, maxWidth: "92vw", overflow: "hidden" }}>
            <div style={{ background: "linear-gradient(135deg,#17a2b8,#138496)", color: "#fff", padding: "16px 22px", fontWeight: 700 }}>Producto — Proveedor</div>
            <div className="cz-pp-grid" style={{ padding: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div style={{ gridColumn: "1 / 3" }}><label style={lbl}>Producto *</label><select style={{ ...box, width: "100%" }} value={f.id_producto} onChange={(e) => set("id_producto", Number(e.target.value))}><option value={0}>— Seleccione —</option>{f.id_producto > 0 && !prods.some((p) => p.id === f.id_producto) && <option value={f.id_producto}>{lista.find((x) => x.id_producto === f.id_producto)?.producto ?? `Producto #${f.id_producto}`} (inactivo)</option>}{prods.map((p) => <option key={p.id} value={p.id}>{p.nombre_comercial}</option>)}</select></div>
              <div style={{ gridColumn: "1 / 3" }}><label style={lbl}>Proveedor *</label><select style={{ ...box, width: "100%" }} value={f.id_proveedor} onChange={(e) => set("id_proveedor", Number(e.target.value))}><option value={0}>— Seleccione —</option>{provs.filter((p) => p.estado === "ACTIVO" || p.id === f.id_proveedor).map((p) => <option key={p.id} value={p.id}>{p.nombre_fiscal}</option>)}</select></div>
              <div><label style={lbl}>Código proveedor</label><input style={{ ...box, width: "100%" }} maxLength={100} value={f.codigo_proveedor} onChange={(e) => set("codigo_proveedor", e.target.value)} /></div>
              <div><label style={lbl}>Precio compra *</label><input type="number" step="0.01" min={0} style={{ ...box, width: "100%" }} value={f.precio_compra} onChange={(e) => set("precio_compra", e.target.value)} /></div>
              <div><label style={lbl}>Cantidad mínima pedido</label><input type="number" min={1} style={{ ...box, width: "100%" }} value={f.cantidad_minima_pedido} onChange={(e) => set("cantidad_minima_pedido", e.target.value)} /></div>
              <div><label style={lbl}>Días de entrega</label><input type="number" min={0} style={{ ...box, width: "100%" }} value={f.dias_entrega} onChange={(e) => set("dias_entrega", e.target.value)} /></div>
              <label><input type="checkbox" checked={f.es_principal} onChange={(e) => set("es_principal", e.target.checked)} /> Proveedor principal</label>
              <label><input type="checkbox" checked={f.activo} onChange={(e) => set("activo", e.target.checked)} /> Activo</label>
            </div>
            <div className="cz-modal-foot" style={{ padding: "14px 22px", background: "#f8f9fa", display: "flex", justifyContent: "flex-end", gap: 10 }}><button style={btn("#6c757d")} onClick={() => setF(null)}>Cancelar</button><button style={btn("#27ae60")} onClick={guardar}>Guardar</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
