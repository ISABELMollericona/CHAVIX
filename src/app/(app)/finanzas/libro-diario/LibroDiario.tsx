"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState } from "react";
import { Alertas, Badge, Modal, api, confirmar, fmt, hoy, msgErr, useAlerta } from "../ui";

const linea = () => ({ id_cuenta: "", txt: undefined as string | undefined, glosa_detalle: "", debe: "", haber: "" });
const NUEVO = () => ({ id: "", numero: "Nuevo", fecha: hoy(), tipo_asiento: "DIARIO", documento_referencia: "", glosa: "", estado: "BORRADOR", detalles: [linea(), linea()] });
const rotulo = (c: any) => `${c.codigo} - ${c.nombre}`;
// Lo que se guarda del formulario, para saber si hay cambios sin guardar.
const firma = (e: any) => JSON.stringify([e.fecha, e.tipo_asiento, e.documento_referencia, e.glosa, e.detalles.map((d: any) => [d.id_cuenta, d.glosa_detalle, Number(d.debe) || 0, Number(d.haber) || 0])]);

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState({ desde: "", hasta: "", tipo: "", estado: "", buscar: "" }); const [buscar, setBuscar] = useState("");
  const [asientos, setAsientos] = useState<any[]>([]); const [cuentas, setCuentas] = useState<any[]>([]); const [ed, setEd] = useState<any>(null);
  const cargar = useCallback(async () => {
    const d = await api(`/api/contabilidad/libro-diario/listar?fecha_desde=${f.desde}&fecha_hasta=${f.hasta}&tipo_asiento=${f.tipo}&estado=${f.estado}&buscar=${encodeURIComponent(f.buscar)}`);
    setAsientos(d.asientos || []);
  }, [f]);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { api("/api/contabilidad/plan-cuentas/detalle").then((d) => setCuentas(d.cuentas || [])); }, []);
  useEffect(() => { const t = setTimeout(() => setF((x) => (x.buscar === buscar.trim() ? x : { ...x, buscar: buscar.trim() })), 400); return () => clearTimeout(t); }, [buscar]);

  const td = ed ? ed.detalles.reduce((s: number, d: any) => s + (parseFloat(d.debe) || 0), 0) : 0, th = ed ? ed.detalles.reduce((s: number, d: any) => s + (parseFloat(d.haber) || 0), 0) : 0;
  const cambiarLinea = (i: number, cambios: Record<string, unknown>) => setEd({ ...ed, detalles: ed.detalles.map((d: any, j: number) => (j === i ? { ...d, ...cambios } : d)) });
  // Debe y Haber se excluyen: al llenar uno se borra el otro.
  const setMonto = (i: number, k: "debe" | "haber", v: string) => cambiarLinea(i, { [k]: v, ...(parseFloat(v) > 0 ? { [k === "debe" ? "haber" : "debe"]: "" } : {}) });
  // d.cta: rótulo de una cuenta ya guardada que hoy está inactiva y no viene en la lista.
  const nombreCuenta = (d: any) => { if (d.txt !== undefined) return d.txt; const c = cuentas.find((x) => String(x.id) === d.id_cuenta); return c ? rotulo(c) : d.cta || ""; };
  const elegirCuenta = (i: number, txt: string) => { const c = cuentas.find((x) => rotulo(x) === txt); cambiarLinea(i, { txt, id_cuenta: c ? String(c.id) : "" }); };

  const abrir = (a: any) => {
    const e = { id: a.id, numero: a.numero_asiento, fecha: String(a.fecha).slice(0, 10), tipo_asiento: a.tipo_asiento, documento_referencia: a.documento_referencia || "", glosa: a.glosa, estado: a.estado,
      detalles: a.detalles.map((d: any) => ({ id_cuenta: String(d.id_cuenta), txt: undefined, cta: d.cuenta ? rotulo(d.cuenta) : "", glosa_detalle: d.glosa_detalle || "", debe: Number(d.debe) ? String(d.debe) : "", haber: Number(d.haber) ? String(d.haber) : "" })) };
    setEd({ ...e, original: firma(e) });
  };

  // Evita que un doble clic registre el mismo asiento dos veces.
  const enviando = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  async function unaVez(fn: () => Promise<unknown>) {
    if (enviando.current) return;
    enviando.current = true; setOcupado(true);
    try { await fn(); } finally { enviando.current = false; setOcupado(false); }
  }

  async function guardar() {
    if (!ed.fecha || !ed.glosa.trim()) return alerta("Fecha y Glosa son obligatorios", "warning");
    const conMonto = ed.detalles.filter((d: any) => (parseFloat(d.debe) || 0) !== 0 || (parseFloat(d.haber) || 0) !== 0);
    if (ed.detalles.some((d: any) => !conMonto.includes(d) && (d.id_cuenta || d.txt || d.glosa_detalle))) return alerta("Hay líneas sin monto: complete el Debe o el Haber, o quite la línea", "warning");
    if (conMonto.some((d: any) => !d.id_cuenta)) return alerta("Hay líneas con montos sin una cuenta válida: elíjala de la lista", "warning");
    if (conMonto.length < 2) return alerta("El asiento debe tener al menos 2 líneas con montos", "warning");
    const r = await api("/api/contabilidad/libro-diario/guardar", { method: "POST", body: { ...ed, id: ed.id || undefined, detalles: conMonto } });
    if (r.success) { abrir(r.asiento); cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  async function accion(a: "aprobar" | "anular", id: number) {
    if (a === "aprobar" && firma(ed) !== ed.original) return alerta("Hay cambios sin guardar: guarde el asiento antes de aprobarlo", "warning");
    if (!(await confirmar(a === "aprobar" ? "¿Aprobar este asiento? No podrá modificarse después." : "¿Anular este asiento?"))) return;
    const r = await api(`/api/contabilidad/libro-diario/${a}/${id}`, { method: "POST" });
    if (!r.success) return alerta(msgErr(r), "danger");
    alerta(r.message, "success"); cargar();
    const d = await api(`/api/contabilidad/libro-diario/detalle/${id}`);
    if (d.success) abrir(d.asiento); else setEd(null);
  }
  const bloqueado = ed && ed.id && ed.estado !== "BORRADOR";

  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-book" /> Libro Diario</h2><button className="fz-btn" onClick={() => setEd(NUEVO())}><i className="fas fa-plus" /> Nuevo</button></div>
      <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div>
        <div className="fz-fld"><label>Tipo</label><select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}><option value="">Todos</option><option value="APERTURA">Apertura</option><option value="DIARIO">Diario</option><option value="AJUSTE">Ajuste</option><option value="CIERRE">Cierre</option></select></div>
        <div className="fz-fld"><label>Estado</label><select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todos</option><option value="BORRADOR">Borrador</option><option value="APROBADO">Aprobado</option><option value="ANULADO">Anulado</option></select></div>
        <div className="fz-fld" style={{ flex: 1 }}><label>Buscar</label><input placeholder="Buscar por glosa, nro, referencia..." value={buscar} onChange={(e) => setBuscar(e.target.value)} /></div>
        <button className="fz-btn" onClick={cargar}><i className="fas fa-filter" /> Filtrar</button></div>
        <JTabla informe={{ titulo: "Libro diario", resumen: { "Desde": f.desde || "Todo", "Hasta": f.hasta || "Hoy", "Tipo": f.tipo || "Todos", "Estado": f.estado || "Todos" } }} clave="finanzas_libro_diario" vacio="SIN ASIENTOS" cols={[{ titulo: "Nro. Asiento", w: 120 }, { titulo: "Fecha", w: 100 }, { titulo: "Tipo", w: 100 }, { titulo: "Glosa" }, { titulo: "Referencia" }, { titulo: "Debe", w: 100, align: "right" }, { titulo: "Haber", w: 100, align: "right" }, { titulo: "Estado", w: 110 }, { titulo: "", w: 70 }]}
          rows={asientos.map((a) => [<b key="n">{a.numero_asiento}</b>, String(a.fecha).slice(0, 10), a.tipo_asiento, a.glosa, a.documento_referencia || "—", fmt(a.total_debe), fmt(a.total_haber), <Badge key="e" v={a.estado} />, <button key="v" className="fz-btn sm" onClick={() => abrir(a)}>Ver</button>])} /></div>
      {ed && <Modal titulo={ed.id ? "Asiento" : "Nuevo Asiento"} clase="prim" ancho={900} onClose={() => setEd(null)}
        pie={<>{ed.id && ed.estado === "BORRADOR" && <button className="fz-btn ok" disabled={ocupado} onClick={() => unaVez(() => accion("aprobar", ed.id))}><i className="fas fa-check" /> Aprobar</button>}{ed.id && ed.estado !== "ANULADO" && <button className="fz-btn bad" disabled={ocupado} onClick={() => unaVez(() => accion("anular", ed.id))}><i className="fas fa-ban" /> Anular</button>}
          {!bloqueado && <button className="fz-btn" disabled={ocupado} onClick={() => unaVez(guardar)}><i className="fas fa-save" /> Guardar</button>}</>}>
        <div className="fz-row"><div className="f"><label>Nro. Asiento</label><input readOnly value={ed.numero} /></div>
          <div className="f"><label>Fecha *</label><input type="date" disabled={bloqueado} value={ed.fecha} onChange={(e) => setEd({ ...ed, fecha: e.target.value })} /></div>
          <div className="f"><label>Tipo</label><select disabled={bloqueado} value={ed.tipo_asiento} onChange={(e) => setEd({ ...ed, tipo_asiento: e.target.value })}><option value="DIARIO">Diario</option><option value="APERTURA">Apertura</option><option value="AJUSTE">Ajuste</option><option value="CIERRE">Cierre</option></select></div>
          <div className="f"><label>Doc. Referencia</label><input maxLength={100} disabled={bloqueado} placeholder="Nro. factura, recibo..." value={ed.documento_referencia} onChange={(e) => setEd({ ...ed, documento_referencia: e.target.value })} /></div></div>
        <div className="f"><label>Glosa / Descripción *</label><input maxLength={500} disabled={bloqueado} placeholder="Descripción del asiento contable" value={ed.glosa} onChange={(e) => setEd({ ...ed, glosa: e.target.value })} /></div>
        <datalist id="ld-cuentas">{cuentas.map((c) => <option key={c.id} value={rotulo(c)} />)}</datalist>
        <table className="fz-table"><thead><tr><th>Cuenta *</th><th>Detalle</th><th>Debe *</th><th>Haber *</th><th /></tr></thead><tbody>
          {ed.detalles.map((d: any, i: number) => <tr key={i}><td style={{ minWidth: 260 }}><input list="ld-cuentas" disabled={bloqueado} placeholder="Escriba código o nombre..." value={nombreCuenta(d)} onChange={(e) => elegirCuenta(i, e.target.value)} /></td>
            <td><input maxLength={255} disabled={bloqueado} value={d.glosa_detalle} onChange={(e) => cambiarLinea(i, { glosa_detalle: e.target.value })} /></td>
            <td><input type="number" step="0.01" min="0" disabled={bloqueado} value={d.debe} onChange={(e) => setMonto(i, "debe", e.target.value)} /></td><td><input type="number" step="0.01" min="0" disabled={bloqueado} value={d.haber} onChange={(e) => setMonto(i, "haber", e.target.value)} /></td>
            <td>{!bloqueado && ed.detalles.length > 2 && <button className="fz-btn bad sm" onClick={() => setEd({ ...ed, detalles: ed.detalles.filter((_: any, j: number) => j !== i) })}>×</button>}</td></tr>)}
          <tr><td colSpan={2}><b>Totales</b></td><td><b>{fmt(td)}</b></td><td><b>{fmt(th)}</b></td><td /></tr>
          <tr><td colSpan={2}><b>Diferencia</b></td><td colSpan={3}><b className={Math.abs(td - th) > 0.01 ? "neg" : "pos"}>{fmt(Math.abs(td - th))}</b></td></tr></tbody></table>
        {!bloqueado && <button className="fz-btn sec sm" style={{ marginTop: 8 }} onClick={() => setEd({ ...ed, detalles: [...ed.detalles, linea()] })}><i className="fas fa-plus" /> Agregar línea</button>}</Modal>}
    </div>);
}
export default function LibroDiario() { return <Alertas><Inner /></Alertas>; }
