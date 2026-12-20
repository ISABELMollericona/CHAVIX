"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Modal, api, fmt, hoy, inicioMes, msgErr, trunc, useAlerta } from "../ui";

const METODOS = ["EFECTIVO", "TRANSFERENCIA", "QR", "TARJETA", "CHEQUE"];
const VACIO = { fecha: hoy(), nro_documento: "", nro_factura: "", deudor_acreedor: "", concepto: "", glosa: "", metodo_pago: "EFECTIVO", monto: "", responsable: "" };

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState({ periodo: "mes", desde: inicioMes(), hasta: hoy(), metodo: "", responsable: "", tipo: "", concepto: "" });
  const [datos, setDatos] = useState<any[]>([]); const [res, setRes] = useState<any>({}); const [cargando, setCargando] = useState(true);
  const [col, setCol] = useState(""); const [txt, setTxt] = useState(""); const [sel, setSel] = useState<any>(null);
  const [usuarios, setUsuarios] = useState<string[]>([]); const [conceptos, setConceptos] = useState<string[]>([]);
  const [modal, setModal] = useState<null | "ingreso" | "salida">(null); const [form, setForm] = useState<any>(VACIO); const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async (x = f) => {
    setCargando(true);
    const p = new URLSearchParams({ fecha_desde: x.desde, fecha_hasta: x.hasta, tipo: x.tipo, metodo_pago: x.metodo, responsable: x.responsable, concepto: x.concepto });
    try { const d = await api("/api/finanzas/flujo-caja/movimientos?" + p); setDatos(d.movimientos || []); setRes(d.resumen || {}); } catch { setDatos([]); }
    setCargando(false);
  }, [f]);
  useEffect(() => {
    cargar();
    api("/api/usuarios-roles/usuarios").then((d) => { const l = Array.isArray(d) ? d : d.usuarios || d.data || []; setUsuarios(l.map((u: any) => u.nombre || u.name || "").filter(Boolean)); }).catch(() => {});
    api("/api/finanzas/pagos/conceptos").then((d) => Array.isArray(d) && setConceptos(d.map((c: any) => c.nombre))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function periodo(p: string) {
    const h = new Date(); let d: Date | null = null;
    if (p === "hoy") d = h; else if (p === "semana") { d = new Date(h); d.setDate(d.getDate() - d.getDay()); }
    else if (p === "mes") d = new Date(h.getFullYear(), h.getMonth(), 1, 12); else if (p === "trimestre") d = new Date(h.getFullYear(), Math.floor(h.getMonth() / 3) * 3, 1, 12);
    else if (p === "anio") d = new Date(h.getFullYear(), 0, 1, 12);
    const nf = { ...f, periodo: p, ...(d ? { desde: d.toISOString().slice(0, 10), hasta: hoy() } : {}) };
    setF(nf); if (d) cargar(nf);
  }
  const filas = col && txt ? datos.filter((m) => String(m[col] ?? "").toLowerCase().includes(txt.toLowerCase().trim())) : datos;

  async function guardar() {
    if (!form.deudor_acreedor.trim()) return alerta("Ingrese el campo Deudor/Acreedor", "warning");
    const monto = parseFloat(form.monto) || 0; if (monto <= 0) return alerta("El monto debe ser mayor a cero", "warning");
    setGuardando(true);
    const r = await api("/api/finanzas/flujo-caja/" + modal, { method: "POST", body: Object.fromEntries(Object.entries({ ...form, monto }).map(([k, v]) => [k, v === "" ? null : v])) });
    setGuardando(false);
    if (r.success) { alerta((modal === "ingreso" ? "Ingreso" : "Salida") + " registrado correctamente", "success"); setModal(null); cargar(); } else alerta(msgErr(r), "danger");
  }
  function abrir(t: "ingreso" | "salida") { setForm({ ...VACIO, fecha: hoy() }); setModal(t); }
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  const cls = (v: number) => (v < 0 ? "neg" : v > 0 ? "pos" : "");

  return (
    <div className="fz-wrap">
      <div className="fz-filters" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="fz-fld"><label>Período:</label>
            <select value={f.periodo} onChange={(e) => periodo(e.target.value)}>
              <option value="personalizado">Personalizado</option><option value="hoy">Hoy</option><option value="semana">Esta semana</option>
              <option value="mes">Este mes</option><option value="trimestre">Este trimestre</option><option value="anio">Este año</option></select></div>
          <div className="fz-fld"><label>Fecha inicial:</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value, periodo: "personalizado" })} /></div>
          <div className="fz-fld"><label>Fecha final:</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value, periodo: "personalizado" })} /></div>
          <div className="fz-fld"><label>Método de Pago:</label>
            <select style={{ minWidth: 200 }} value={f.metodo} onChange={(e) => setF({ ...f, metodo: e.target.value })}><option value="">Todos</option>{METODOS.map((m) => <option key={m}>{m}</option>)}</select></div>
          <div className="fz-fld"><label>Responsable:</label>
            <select style={{ minWidth: 170 }} value={f.responsable} onChange={(e) => setF({ ...f, responsable: e.target.value })}><option value="">Todos</option>{usuarios.map((u) => <option key={u}>{u}</option>)}</select></div>
          <button className="fz-btn" onClick={() => cargar()}><i className="fas fa-search" /> Buscar</button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div className="fz-fld"><label>Tipo de Transacción:</label>
            <select value={f.tipo} onChange={(e) => { const nf = { ...f, tipo: e.target.value }; setF(nf); cargar(nf); }}>
              <option value="">Todos</option><option value="VENTA">Venta</option><option value="COMPRA">Compra</option><option value="INGRESO">Ingreso Manual</option><option value="SALIDA">Salida Manual</option></select></div>
          <div className="fz-fld" style={{ flex: 1 }}><label>Concepto de la Transacción:</label>
            <select value={f.concepto} onChange={(e) => { const nf = { ...f, concepto: e.target.value }; setF(nf); cargar(nf); }}><option value="">Todos</option>{conceptos.map((c) => <option key={c}>{c}</option>)}</select></div>
        </div>
      </div>
      <div className="fz-filters" style={{ alignItems: "center", padding: "4px 14px 6px" }}>
        <select className="fz-in" value={col} onChange={(e) => setCol(e.target.value)}>
          <option value="">Selecciona la columna que deseas buscar</option><option value="fecha">Fecha</option><option value="tipo_documento">Tipo Documento</option>
          <option value="nro_documento">Nro. Documento</option><option value="nro_factura">Nro. Factura</option><option value="deudor_acreedor">Deudor/Acreedor</option><option value="responsable">Responsable</option></select>
        <input className="fz-in" style={{ flex: 1 }} placeholder="Buscar..." value={txt} onChange={(e) => setTxt(e.target.value)} />
      </div>
      <div className="fz-tablewrap">
        <table className="fz-table" style={{ minWidth: 1000 }}>
          <thead><tr><th>Fecha</th><th>Tipo<br />Documento</th><th>Nro.<br />Documento</th><th>Nro.<br />Factura</th><th>Deudor/Acreedor</th><th>Glosa</th><th>Método<br />Pago</th>
            <th className="fz-r">Ingreso</th><th className="fz-r">Salida</th><th>Responsable de<br />Cobro/Pago</th><th>Estado</th></tr></thead>
          <tbody>
            {cargando ? <tr><td colSpan={11} className="fz-empty"><i className="fas fa-spinner fa-spin" /> Cargando...</td></tr>
              : !filas.length ? <tr><td colSpan={11} className="fz-empty"><i className="fas fa-inbox" /> Sin registros para el período seleccionado</td></tr>
              : filas.map((m, i) => (
                <tr key={i} className={sel === m ? "sel" : ""} style={{ cursor: "pointer" }} onClick={() => setSel(m)}>
                  <td>{m.fecha || "—"}</td><td>{m.tipo_documento || "—"}</td><td>{m.nro_documento ?? "—"}</td><td>{m.nro_factura ?? "—"}</td>
                  <td>{trunc(m.deudor_acreedor, 22)}</td><td>{trunc(m.glosa, 20)}</td><td>{trunc(m.metodo_pago, 8)}</td>
                  <td className="fz-r"><b>{fmt(m.ingreso)}</b></td><td className="fz-r"><b>{fmt(m.salida)}</b></td><td>{trunc(m.responsable, 14)}</td><td>{m.estado || "—"}</td></tr>))}
          </tbody>
        </table>
      </div>
      <div className="fz-totales">
        <span><span className="l">Saldo anterior:</span><span className={cls(res.saldo_anterior)}>{fmt(res.saldo_anterior)}</span></span>
        <span><span className="l">TOTAL Ingreso:</span><span className="pos">{fmt(res.total_ingreso)}</span></span>
        <span><span className="l">Salida:</span><span className="neg">{fmt(res.total_salida)}</span></span>
        <span><span className="l">Saldo:</span><span className={cls(res.saldo)}>{fmt(res.saldo)}</span></span>
        <span><span className="l">Saldo actual:</span><span className={cls(res.saldo_actual)}>{fmt(res.saldo_actual)}</span></span>
      </div>
      <div className="fz-actions">
        <button className="fz-btn ok" onClick={() => abrir("ingreso")}><i className="fas fa-arrow-down" /> Ingreso</button>
        <button className="fz-btn ok" onClick={() => abrir("salida")}><i className="fas fa-arrow-up" /> Salida</button>
        <button className="fz-btn ok" onClick={() => !sel ? alerta("Seleccione una fila primero", "warning") : ["Venta", "Compra"].includes(sel.tipo_documento) ? alerta("Las ventas y compras se editan desde sus módulos correspondientes", "info") : alerta("Edición de manuales en desarrollo", "info")}><i className="fas fa-edit" /> Editar</button>
        <button className="fz-btn ok" onClick={() => window.print()}><i className="fas fa-print" /> Imprimir</button>
      </div>
      {modal && (
        <Modal titulo={modal === "ingreso" ? "Registrar Ingreso" : "Registrar Salida"} icono={modal === "ingreso" ? "fa-arrow-down" : "fa-arrow-up"} clase={modal} ancho={480} onClose={() => setModal(null)}
          pie={<button className={"fz-btn " + (modal === "ingreso" ? "ok" : "bad")} style={{ width: "100%" }} disabled={guardando} onClick={guardar}>{guardando ? "Guardando..." : "Aceptar"}</button>}>
          <div className="fz-row"><div className="f"><label>Fecha *</label><input type="date" value={form.fecha} onChange={set("fecha")} /></div><div className="f"><label>Nro. Documento</label><input value={form.nro_documento} onChange={set("nro_documento")} /></div></div>
          <div className="fz-row"><div className="f"><label>Nro. Factura</label><input value={form.nro_factura} onChange={set("nro_factura")} /></div>
            <div className="f"><label>Método de Pago *</label><select value={form.metodo_pago} onChange={set("metodo_pago")}>{METODOS.map((m) => <option key={m} value={m}>{m[0] + m.slice(1).toLowerCase()}</option>)}</select></div></div>
          <div className="f"><label>Deudor / Acreedor *</label><input value={form.deudor_acreedor} placeholder={modal === "ingreso" ? "Nombre de quien paga" : "A quién se paga"} onChange={set("deudor_acreedor")} /></div>
          <div className="fz-row"><div className="f"><label>Concepto</label><input value={form.concepto} onChange={set("concepto")} /></div><div className="f"><label>Monto *</label><input type="number" step="0.01" min="0.01" placeholder="0.00" value={form.monto} onChange={set("monto")} /></div></div>
          <div className="f"><label>Glosa / Descripción</label><textarea rows={2} value={form.glosa} onChange={set("glosa")} /></div>
          <div className="f"><label>Responsable</label><select value={form.responsable} onChange={set("responsable")}><option value="" />{usuarios.map((u) => <option key={u}>{u}</option>)}</select></div>
        </Modal>)}
    </div>
  );
}
export default function FlujoCaja() { return <Alertas><Inner /></Alertas>; }
