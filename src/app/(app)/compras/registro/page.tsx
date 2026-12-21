"use client";
import React from "react";
import { api, btn, box, inp, money, Tabla, useBorrador, RespCompras } from "../ui";

type Lote = { numero_lote: string; vencimiento: string; cantidad: number };
type Art = { id: number; nombre: string; marca: string; codigoBarras: string; cantidad: number; precioUnit: number; precioVenta: number; lotes: Lote[] };
type Prov = { id: number | null; nit: string; razon_social: string };
type Form = { nit: string; razon: string; nroFactura: string; fecha: string; codAut: string; dui: string; docProv: string; glosa: string; control: string; descuento: number; gift: number; tc: number };
type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const F0 = (): Form => ({ nit: "", razon: "", nroFactura: "", fecha: hoy(), codAut: "", dui: "0", docProv: "", glosa: "", control: "0", descuento: 0, gift: 0, tc: 6.96 });
const lab: React.CSSProperties = { fontSize: "0.88rem", color: "#555", whiteSpace: "nowrap" };
const fila: React.CSSProperties = { display: "flex", alignItems: "center", gap: 15, marginBottom: 8 };

export default function Registro() {
  const [f, setF] = React.useState<Form>(F0());
  const [arts, setArts] = React.useState<Art[]>([]);
  const [prov, setProv] = React.useState<Prov>({ id: null, nit: "", razon_social: "" });
  const [edicion, setEdicion] = React.useState<number | null>(null);
  const [panel, setPanel] = React.useState(false);
  const [tab, setTab] = React.useState<"productos" | "pedidos" | "compras" | "proveedores">("productos");
  const [productos, setProductos] = React.useState<Fila[]>([]); const [comprasL, setComprasL] = React.useState<Fila[]>([]);
  const [pedidosL, setPedidosL] = React.useState<Fila[]>([]); const [provsL, setProvsL] = React.useState<Fila[]>([]);
  const [busq, setBusq] = React.useState(""); const [selCompra, setSelCompra] = React.useState<number | null>(null);
  const [barras, setBarras] = React.useState(""); const [loteIdx, setLoteIdx] = React.useState<number | null>(null);
  const [anular, setAnular] = React.useState<{ id: number; msg: string } | null>(null); const [codigo, setCodigo] = React.useState(""); const [errCod, setErrCod] = React.useState("");
  const [guardando, setGuardando] = React.useState(false); const [notif, setNotif] = React.useState<{ m: string; ok: boolean } | null>(null);
  const [colapsado, setColapsado] = React.useState(false); const [pausado, setPausado] = React.useState(false);

  const b = useBorrador("compraTemporal", { f, arts, prov }, (v) => !v.arts.length, (v) => {
    if (v) { setF({ ...F0(), ...v.f }); setArts(v.arts ?? []); setProv(v.prov ?? { id: null, nit: "", razon_social: "" }); setPausado(true); } else nueva();
  });
  const avisar = (m: string, ok = true) => { setNotif({ m, ok }); setTimeout(() => setNotif(null), 4000); };

  const cargarCompras = React.useCallback(async () => { const r = await api("/api/compras/registro"); setComprasL(r.data.compras ?? []); setSelCompra(null); }, []);
  React.useEffect(() => {
    api("/api/compras/productos-stock").then((r) => setProductos(r.data.productos ?? []));
    cargarCompras();
    api("/api/proveedores").then((r) => setProvsL(r.data.proveedores ?? []));
    api("/api/compras/pedidos").then((r) => setPedidosL(Array.isArray(r.data) ? r.data : []));
  }, [cargarCompras]);

  const importe = arts.reduce((s, a) => s + a.cantidad * a.precioUnit, 0);
  const pagar = Math.max(0, importe - f.descuento - f.gift);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: ["descuento", "gift", "tc"].includes(k) ? parseFloat(e.target.value) || 0 : e.target.value });

  function nueva() { setEdicion(null); setProv({ id: null, nit: "", razon_social: "" }); setArts([]); setF(F0()); setPausado(false); b.limpiar(); }
  const agregar = (p: Fila) => {
    const i = arts.findIndex((x) => x.id === p.id);
    if (i >= 0) setArts(arts.map((a, j) => j === i ? { ...a, cantidad: a.cantidad + 1, lotes: a.lotes.length ? a.lotes.map((l, k) => k === 0 ? { ...l, cantidad: l.cantidad + 1 } : l) : a.lotes } : a));
    else setArts([...arts, { id: p.id, nombre: p.nombre_comercial || "", marca: p.marca || "", codigoBarras: p.codigo_barras || "", cantidad: 1, precioUnit: parseFloat(p.precio_compra) || 0, precioVenta: parseFloat(p.precio_venta) || 0, lotes: [] }]);
  };
  const porBarras = () => {
    const c = barras.trim(); if (!c) return;
    const p = productos.find((x) => x.codigo_barras === c); p ? agregar(p) : alert("Producto no encontrado"); setBarras("");
  };
  const upd = (i: number, patch: Partial<Art>) => setArts(arts.map((a, j) => j === i ? { ...a, ...patch } : a));

  const guardar = async () => {
    if (!arts.length) return alert("Agrega al menos un artículo.");
    if (!f.fecha) return alert("La fecha de factura es requerida.");
    if (pagar <= 0) return alert("El total debe ser mayor a 0.");
    const planos: Record<string, unknown>[] = []; const errores: string[] = [];
    arts.forEach((a) => {
      let enLotes = 0, sin = 0;
      a.lotes.forEach((l, k) => {
        const n = l.numero_lote.trim(), v = (l.vencimiento || "").slice(0, 10), c = parseInt(String(l.cantidad)) || 0;
        if (c <= 0) return;
        if (n && v) { planos.push({ id: a.id, cantidad: c, precioUnit: a.precioUnit, precioVenta: a.precioVenta, numero_lote: n, vencimiento: v }); enLotes += c; }
        else if (!n && !v) { sin += c; enLotes += c; }
        else errores.push(`${a.nombre}, lote ${k + 1}: ${n ? "falta la fecha de vencimiento." : "falta el número de lote."}`);
      });
      sin += Math.max(0, a.cantidad - enLotes);
      if (sin > 0) errores.push(`${a.nombre}: ${sin} unidad(es) sin lote. Registre número de lote y vencimiento.`);
    });
    if (errores.length) return alert("Revise los lotes. Cada producto debe entrar con número de lote Y fecha de vencimiento:\n\n" + errores.join("\n"));
    const nit = f.nit.trim(), razon = f.razon.trim();
    const idProv = prov.id && razon === prov.razon_social && nit === prov.nit ? prov.id : null;
    const payload = { id_proveedor: idProv, nit_proveedor: nit || prov.nit, razon_social: razon || prov.razon_social, nro_factura: f.nroFactura, fecha_factura: f.fecha, codigo_autorizacion: f.codAut, nro_dui_dim: f.dui, nro_doc_proveedor: f.docProv, glosa: f.glosa, codigo_control: f.control, descuento: f.descuento, gift_card: f.gift, total: pagar, articulos: planos };
    setGuardando(true);
    const r = await api(edicion ? `/api/compras/actualizar/${edicion}` : "/api/compras/guardar", edicion ? "PUT" : "POST", payload);
    setGuardando(false);
    if (r.ok && r.data.success) {
      avisar((edicion ? `Compra actualizada correctamente. ID: ${r.data.compra_id}` : `Compra registrada correctamente. ID: ${r.data.compra_id}`) + (r.data.proveedor_creado ? " — Proveedor creado en PROVEEDORES" : ""));
      nueva(); setTimeout(cargarCompras, 800);
      if (r.data.proveedor_creado) api("/api/proveedores").then((x) => setProvsL(x.data.proveedores ?? []));
    } else alert("Error al guardar la compra:\n" + (r.data.message || r.data.error || `HTTP ${r.status}`));
  };

  const activa = (c: Fila) => !c?.estado || String(c.estado).trim().toUpperCase() === "ACTIVO";
  const pendiente = (c: Fila) => { const e = String(c?.estado_envio || "").trim().toLowerCase(); return e === "" || e === "pendiente"; };
  const editar = (c: Fila | undefined) => {
    if (!c) return;
    if (!activa(c)) return alert("Esta compra está anulada y solo se puede consultar desde el historial.");
    if (!pendiente(c)) return alert("El estado de envío al SIAT ya cambió; no se puede editar localmente.");
    const h = c.created_at ? (Date.now() - new Date(c.created_at).getTime()) / 3600000 : 0;
    if (h > 24) return alert("Esta compra ya tiene más de 24 horas.\n\nNo se puede editar compras después de 24 horas de su creación.\n\nSolo puedes ver sus detalles.");
    setEdicion(c.id); setProv({ id: c.id_proveedor || null, nit: c.nit_proveedor || "", razon_social: c.razon_social || "" });
    setF({ nit: c.nit_proveedor || "", razon: c.razon_social || "", nroFactura: c.nro_factura || "", fecha: (c.fecha_factura || "").slice(0, 10), codAut: c.codigo_autorizacion || "", dui: c.nro_dui_dim || "0", docProv: c.nro_doc_proveedor || "", glosa: c.glosa || "", control: c.codigo_control || "0", descuento: parseFloat(c.descuento || 0), gift: parseFloat(c.gift_card || 0), tc: f.tc });
    const m = new Map<string, Art>(); const ls = (a: Art, l: Lote) => { a.lotes.push(l); };
    for (const d of c.detalles ?? []) {
      const a = m.get(String(d.id_producto)) ?? { id: d.id_producto, nombre: d.nombre_producto, marca: d.marca, codigoBarras: d.codigo_barras, cantidad: 0, precioUnit: d.precio_unitario, precioVenta: d.precio_venta, lotes: [] };
      a.cantidad += d.cantidad; ls(a, { numero_lote: d.numero_lote || d.lote_numero || "", vencimiento: (d.fecha_vencimiento || d.lote_vencimiento || "").slice(0, 10), cantidad: d.cantidad }); m.set(String(d.id_producto), a);
    }
    setArts([...m.values()]);
  };
  const pedirAnulacion = async () => {
    const c = comprasL[selCompra ?? -1]; if (!c) return alert("Selecciona una compra.");
    if (!(await confirm(`¿Solicitar anulación de la compra #${c.id}? Se enviará un código de 6 dígitos al correo configurado. El sistema verificará el stock antes de aplicar cambios.`))) return;
    const r = await api(`/api/compras/codigo-anulacion/${c.id}`, "POST", {});
    if (!r.ok || !r.data.success) return alert(r.data.message || "No se pudo enviar el código.");
    setCodigo(""); setErrCod(""); setAnular({ id: c.id, msg: r.data.message + " Ingresa aquí el código recibido para confirmar la anulación." });
  };
  const confirmarAnulacion = async () => {
    if (!/^\d{6}$/.test(codigo.trim())) return setErrCod("Escribe los 6 dígitos que recibiste por correo.");
    const r = await api(`/api/compras/anular/${anular!.id}`, "DELETE", { codigo: codigo.trim() });
    if (!r.ok || !r.data.success) return setErrCod(r.data.message || "No se pudo anular la compra.");
    setAnular(null); avisar(r.data.message); cargarCompras();
  };
  const imprimir = () => {
    if (!arts.length) return alert("No hay artículos en la compra.");
    const w = window.open("", "_blank"); if (!w) return alert("Permite ventanas emergentes para imprimir.");
    w.document.write(`<html><body style="font-family:Arial"><h2>COMPRA</h2><p>NIT: ${f.nit || "-"} · ${f.razon || "-"}<br>Factura: ${f.nroFactura || "-"} · ${f.fecha}</p><table border=1 cellpadding=5 style="border-collapse:collapse;width:100%"><tr><th>Producto</th><th>Cant.</th><th>P. Unit</th><th>Total</th></tr>${arts.map((a) => `<tr><td>${a.nombre}</td><td>${a.cantidad}</td><td>${money(a.precioUnit)}</td><td>${money(a.cantidad * a.precioUnit)}</td></tr>`).join("")}</table><p>Descuento: ${money(f.descuento)} · Gift Card: ${money(f.gift)}<br><b>Total a pagar: ${money(pagar)}</b></p></body></html>`);
    w.document.close(); w.print();
  };

  const q = busq.toLowerCase();
  const vis = (l: Fila[], k: string[]) => l.filter((x) => k.some((c) => String(x[c] ?? "").toLowerCase().includes(q)));
  const art = loteIdx !== null ? arts[loteIdx] : null;
  const tabs = ["productos", "pedidos", "compras", "proveedores"] as const;

  return (
    <div className="cz-reg" style={{ display: "flex", height: "100%", background: "#fff", fontFamily: "'Segoe UI',Arial,sans-serif", position: "relative" }}>
      <RespCompras />
      {b.aviso}
      {notif && <div className="cz-notif" style={{ position: "fixed", top: 20, right: 20, padding: "12px 20px", borderRadius: 8, fontWeight: 600, zIndex: 9999, background: notif.ok ? "#d4edda" : "#f8d7da", color: notif.ok ? "#155724" : "#721c24" }}>{notif.m}</div>}
      <div className="cz-reg-main" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <div className="cz-top" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", background: "var(--primary, #1a7f8e)", color: "#fff", padding: "6px 15px", gap: 12 }}>
          <label style={{ fontSize: "0.85rem", cursor: "pointer" }}>{panel ? "Ocultar panel" : "Mostrar panel"} <input type="checkbox" checked={panel} onChange={(e) => setPanel(e.target.checked)} /></label>
          <span style={{ fontSize: "0.85rem" }}>T.C.: <input type="number" step="0.01" value={f.tc} onChange={set("tc")} style={{ width: 55, textAlign: "center" }} /></span>
          <button onClick={() => setColapsado(!colapsado)} style={{ background: "rgba(255,255,255,.2)", color: "#fff", border: "1px solid rgba(255,255,255,.3)", padding: "5px 12px", borderRadius: 4, cursor: "pointer" }}>{colapsado ? "▾" : "▴"}</button>
        </div>
        {!colapsado && <div style={{ padding: "10px 15px", borderBottom: "1px solid #eee" }}>
          <div className="cz-fila" style={fila}><label style={lab}>NIT Proveedor:</label><input style={{ ...inp, width: 130 }} value={f.nit} onChange={set("nit")} /><label style={lab}>Nombre Fiscal / Razón Social:</label><input style={{ ...inp, flex: 1 }} value={f.razon} onChange={set("razon")} /></div>
          <div className="cz-fila" style={fila}><label style={lab}>Nro. de Factura:</label><input style={{ ...inp, width: 80 }} value={f.nroFactura} onChange={set("nroFactura")} /><label style={lab}>Fecha de Factura:</label><input type="date" style={box} value={f.fecha} onChange={set("fecha")} /><label style={lab}>Código de Autorización:</label><input style={{ ...inp, flex: 1 }} value={f.codAut} onChange={set("codAut")} /></div>
          <div className="cz-fila" style={{ ...fila, marginBottom: 4 }}><label style={lab}>Nro. DUI/DIM:</label><input style={{ ...inp, width: 80 }} value={f.dui} onChange={set("dui")} /><label style={lab}>Nro. Doc. Proveedor</label><input style={{ ...inp, width: 120 }} value={f.docProv} onChange={set("docProv")} /><label style={lab}>Glosa / Observación:</label><input style={{ ...inp, flex: 1 }} value={f.glosa} onChange={set("glosa")} /></div>
        </div>}
        <div className="cz-bar" style={{ display: "flex", alignItems: "center", padding: "6px 15px", background: "#e9f5f7", borderBottom: "1px solid var(--primary, #1a7f8e)" }}>
          <input placeholder="Código de barras... (F9)" value={barras} onChange={(e) => setBarras(e.target.value)} onKeyDown={(e) => e.key === "Enter" && porBarras()} style={{ ...box, width: 220 }} />
          {edicion && <span style={{ marginLeft: 12, color: "#856404", fontWeight: 700 }}>Editando compra #{edicion}</span>}
        </div>
        <div className="cz-reg-items" style={{ flex: 1, overflow: "auto", minHeight: 0 }}>
          {!arts.length ? <p style={{ textAlign: "center", padding: 20, color: "#aaa" }}>Sin artículos. Agrega productos desde el panel o por código de barras.</p> :
            // Tabla HTML real (no jspreadsheet): las celdas necesitan <input> controlados que sí reaccionan al teclear.
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead><tr>{["Nombre Comercial", "Marca", "Lote", "Cantidad", "P. Unit Bs", "P. Total Bs", "P. Venta Bs", "Vencimiento", "Acciones"].map((h) => <th key={h} style={{ background: "var(--primary, #1a7f8e)", color: "#fff", padding: "8px 6px", textAlign: "center", position: "sticky", top: 0 }}>{h.toUpperCase()}</th>)}</tr></thead>
              <tbody>{arts.map((a, i) => (
                <tr key={a.id} style={{ borderBottom: "1px solid #eee", textAlign: "center" }}>
                  <td style={{ textAlign: "left", padding: "6px" }}><b>{a.nombre || "—"}</b></td>
                  <td>{a.marca || "—"}</td>
                  <td>{a.codigoBarras || a.lotes[0]?.numero_lote || "—"}</td>
                  <td><input type="number" min={1} style={{ ...box, width: 60, textAlign: "center" }} value={a.cantidad} onChange={(e) => { const c = Math.max(1, parseInt(e.target.value) || 1); upd(i, { cantidad: c, lotes: a.lotes.length === 1 ? [{ ...a.lotes[0], cantidad: c }] : a.lotes }); }} /></td>
                  <td><input type="number" step="0.01" min={0} style={{ ...box, width: 80, textAlign: "right" }} value={a.precioUnit} onChange={(e) => upd(i, { precioUnit: Math.max(0, parseFloat(e.target.value) || 0) })} /></td>
                  <td><b style={{ color: "#28a745" }}>{money(a.cantidad * a.precioUnit)}</b></td>
                  <td><input type="number" step="0.01" min={0} style={{ ...box, width: 80, textAlign: "right" }} value={a.precioVenta} onChange={(e) => upd(i, { precioVenta: Math.max(0, parseFloat(e.target.value) || 0) })} /></td>
                  <td><button onClick={() => { if (!a.lotes.length) upd(i, { lotes: [{ numero_lote: "", vencimiento: "", cantidad: a.cantidad }] }); setLoteIdx(i); }} style={{ background: "#e8f4fd", color: "#0066bb", border: "1px solid #99ccff", borderRadius: 3, padding: "3px 8px", cursor: "pointer", fontWeight: 600 }}>{a.lotes[0]?.vencimiento?.slice(0, 10) || "SIN LOTE"}</button></td>
                  <td><button onClick={() => setArts(arts.filter((_, j) => j !== i))} style={{ background: "#dc3545", color: "#fff", border: "none", borderRadius: 3, padding: "4px 10px", cursor: "pointer" }}>✕</button></td>
                </tr>))}</tbody>
            </table>}
        </div>
        <div className="cz-sum" style={{ display: "flex", justifyContent: "flex-end", gap: 30, padding: "6px 15px", fontWeight: 700 }}><span>Total: {money(importe)}</span><span>Importe: {money(importe)}</span></div>
        <div className="cz-reg-foot" style={{ display: "flex", justifyContent: "space-between", padding: "6px 15px", borderTop: "1px solid #eee", fontSize: "0.88rem" }}>
          <div>Código de Control:<br /><input style={{ ...inp, width: 80 }} value={f.control} onChange={set("control")} /></div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
            <span><b style={{ color: "#dc3545" }}>Descuento General</b> <input type="number" step="0.01" min={0} style={{ ...box, width: 65, textAlign: "right" }} value={f.descuento} onChange={set("descuento")} /> {money(f.descuento)}</span>
            <span>Gift Card: <input type="number" step="0.01" min={0} style={{ ...box, width: 65, textAlign: "right" }} value={f.gift} onChange={set("gift")} /></span>
          </div>
        </div>
        <div className="cz-reg-foot" style={{ display: "flex", justifyContent: "space-between", padding: "8px 15px", borderTop: "1px solid #eee" }}>
          <span style={{ display: "flex", gap: 20 }}><span>Cantidad: <b>{money(arts.reduce((s, a) => s + a.cantidad, 0))}</b></span><span>Saldo: <b style={{ color: "#dc3545" }}>0.00</b></span><span style={{ color: "#28a745" }}>$us: <b>{money(pagar / (f.tc || 6.96))}</b></span></span>
          <span style={{ fontSize: "1.15rem", fontWeight: 700 }}>Total a pagar: <span style={{ fontSize: "1.25rem" }}>{money(pagar)}</span></span>
        </div>
        <div className="cz-reg-foot" style={{ display: "flex", justifyContent: "space-between", padding: "8px 15px", borderTop: "1px solid #eee" }}>
          <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button style={btn("#343a40")} onClick={nueva}>+ Nuevo</button>
            <button style={btn("#f0ad4e")} onClick={() => alert("Función de pago en desarrollo.")}>Pagar</button>
            <button style={btn("#6610f2")} onClick={() => { b.guardarAhora(); setPausado(true); avisar("Compra pausada y guardada como borrador. Puedes salir con seguridad."); }}>Pausar</button>
            {pausado && arts.length > 0 && <span style={{ background: "#ffc107", color: "#212529", padding: "3px 10px", borderRadius: 12, fontSize: "0.75rem", fontWeight: 700 }}>📄 BORRADOR ACTIVO</span>}
          </span>
          <span style={{ display: "flex", gap: 10 }}><button style={btn("#6c757d")} onClick={imprimir}>Imprimir</button><button disabled={guardando} style={{ ...btn("var(--primary, #1a7f8e)"), padding: "10px 40px", fontWeight: 700 }} onClick={guardar}>{guardando ? "Guardando..." : "Guardar"}</button></span>
        </div>
      </div>
      {panel && (
        <div className="cz-panel" style={{ width: 520, minWidth: 450, borderLeft: "2px solid #ddd", display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div className="cz-tabs" style={{ display: "flex", background: "#f5f5f5", borderBottom: "2px solid #ddd" }}>
            {tabs.map((t) => <button key={t} onClick={() => { setTab(t); setBusq(""); }} style={{ flex: 1, padding: "10px 6px", border: "none", cursor: "pointer", fontWeight: 600, fontSize: "0.82rem", textTransform: "capitalize", background: tab === t ? "#fff" : "var(--primary, #1a7f8e)", color: tab === t ? "var(--primary, #1a7f8e)" : "#fff" }}>{t}</button>)}
          </div>
          <div className="cz-bar" style={{ padding: 8, display: "flex", gap: 6 }}>
            <input placeholder="Buscar" value={busq} onChange={(e) => setBusq(e.target.value)} style={{ ...box, flex: 1 }} />
            {tab === "compras" && <><button disabled={selCompra === null} onClick={() => window.open(`/compras/imprimir/${comprasL[selCompra ?? -1]?.id}`, "_blank")} style={{ ...box, cursor: "pointer" }}>Imprimir</button><button disabled={selCompra === null} onClick={() => editar(comprasL[selCompra ?? -1])} style={{ ...box, cursor: "pointer" }}>Editar</button><button disabled={selCompra === null} onClick={pedirAnulacion} style={{ ...box, cursor: "pointer", borderColor: "#dc3545", color: "#dc3545" }}>Anular</button></>}
          </div>
          {tab === "productos" && <Tabla cols={["Nombre", "Marca", "P. Compra", "Exist."]} rows={vis(productos, ["nombre_comercial", "marca", "codigo_barras", "nombre_generico"]).slice(0, 200).map((p) => [p.nombre_comercial, p.marca, money(p.precio_compra), p.existencia])} onDbl={(i) => agregar(vis(productos, ["nombre_comercial", "marca", "codigo_barras", "nombre_generico"])[i])} />}
          {tab === "pedidos" && <Tabla sel={null} onRow={(i) => window.open(`/compras/pedidos/${vis(pedidosL, ["proveedor", "fecha"])[i].id}/preview-impresion`, "_blank")} cols={["Fecha", "Proveedor", "Total"]} rows={vis(pedidosL, ["proveedor", "fecha"]).map((p) => [p.fecha, p.proveedor, money(p.total)])} onDbl={(i) => { const p = vis(pedidosL, ["proveedor", "fecha"])[i]; setF({ ...f, razon: p.proveedor || f.razon }); setArts(p.articulos.map((a: Fila) => ({ id: a.id, nombre: a.nombre, marca: a.marca, codigoBarras: a.codigoBarras, cantidad: a.cantidad, precioUnit: a.precioUnit, precioVenta: a.precioVenta, lotes: [] }))); }} />}
          {tab === "compras" && <Tabla cols={["Fecha", "NIT", "Proveedor", "Total", "Estado / SIAT"]} sel={selCompra} onRow={setSelCompra} onDbl={(i) => editar(vis(comprasL, ["nit_proveedor", "razon_social", "nro_factura", "fecha_factura"])[i])} rows={vis(comprasL, ["nit_proveedor", "razon_social", "nro_factura", "fecha_factura"]).map((c) => [(c.fecha_factura || "—").slice(0, 10), c.nit_proveedor || "—", c.razon_social || "—", money(c.importe_total), `${c.estado || "—"} / SIAT ${c.estado_envio || "—"}`])} />}
          {tab === "proveedores" && <Tabla cols={["NIT", "Nombre Fiscal", "Estado"]} rows={vis(provsL, ["numero_documento", "nombre_fiscal"]).map((p) => [p.numero_documento, p.nombre_fiscal, p.estado])} onDbl={(i) => { const p = vis(provsL, ["numero_documento", "nombre_fiscal"])[i]; setProv({ id: p.id, nit: p.numero_documento, razon_social: p.nombre_fiscal }); setF({ ...f, nit: p.numero_documento, razon: p.nombre_fiscal }); }} />}
        </div>
      )}
      {art && loteIdx !== null && (
        <div className="cz-modal-bg" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 3000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div className="cz-modal" style={{ background: "#fff", borderRadius: 10, width: 640, maxWidth: "95vw", overflow: "hidden" }}>
            <div style={{ background: "var(--primary, #1a7f8e)", color: "#fff", padding: "14px 20px", fontWeight: 700 }}>Gestión de lotes — {art.nombre}</div>
            <table className="cz-lotes-t" style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th style={{ padding: 8, textAlign: "left" }}>N° Lote</th><th style={{ textAlign: "left" }}>Vencimiento</th><th style={{ textAlign: "left" }}>Cantidad</th><th /></tr></thead>
              <tbody>{art.lotes.map((l, k) => {
                const ch = (p: Partial<Lote>) => upd(loteIdx, { lotes: art.lotes.map((x, j) => j === k ? { ...x, ...p } : x) });
                return <tr key={k}><td style={{ padding: 6 }}><input style={{ ...box, width: "100%" }} placeholder="Ej: LOTE123" value={l.numero_lote} onChange={(e) => ch({ numero_lote: e.target.value })} /></td>
                  <td><input type="date" style={box} value={(l.vencimiento || "").slice(0, 10)} onChange={(e) => ch({ vencimiento: e.target.value })} /></td>
                  <td><input type="number" min={1} style={{ ...box, width: 80 }} value={l.cantidad} onChange={(e) => ch({ cantidad: parseInt(e.target.value) || 0 })} /></td>
                  <td><button onClick={() => upd(loteIdx, { lotes: art.lotes.filter((_, j) => j !== k) })}>✕</button></td></tr>;
              })}</tbody></table>
            <div className="cz-modal-foot" style={{ padding: 12, display: "flex", justifyContent: "space-between" }}>
              <button style={btn("#17a2b8")} onClick={() => upd(loteIdx, { lotes: [...art.lotes, { numero_lote: "", vencimiento: "", cantidad: 1 }] })}>+ Agregar lote</button>
              <b style={{ background: "#fffacd", padding: "6px 12px" }}>Total lotes: {art.lotes.reduce((s, l) => s + (l.cantidad || 0), 0)}</b>
              <button style={btn("#27ae60")} onClick={() => { upd(loteIdx, { cantidad: Math.max(1, art.lotes.reduce((s, l) => s + (l.cantidad || 0), 0)) }); setLoteIdx(null); }}>Guardar</button>
            </div>
          </div>
        </div>
      )}
      {anular && (
        <div style={{ position: "fixed", inset: 0, zIndex: 20000, background: "rgba(0,0,0,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div className="cz-anular" style={{ width: "min(420px,100%)", background: "#fff", borderRadius: 10, padding: 22 }}>
            <h3 style={{ margin: "0 0 8px" }}>Verificar código de anulación</h3><p style={{ color: "#555" }}>{anular.msg}</p>
            <label style={{ fontWeight: 600 }}>Código de seguridad</label>
            <input autoFocus inputMode="numeric" maxLength={6} placeholder="000000" value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && confirmarAnulacion()} style={{ width: "100%", padding: "11px 12px", border: "1px solid #bbb", borderRadius: 6, fontSize: "1.25rem", letterSpacing: 6, textAlign: "center" }} />
            {errCod && <div role="alert" style={{ marginTop: 8, color: "#b02a37", fontSize: ".9rem" }}>{errCod}</div>}
            <div className="cz-modal-foot" style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}><button onClick={() => setAnular(null)} style={{ padding: "8px 14px" }}>Cancelar</button><button onClick={confirmarAnulacion} style={{ ...btn("#b02a37"), padding: "8px 14px" }}>Verificar y anular</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
