"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, fmt, hoy, msgErr, useAlerta } from "../ui";

function Inner() {
  const alerta = useAlerta();
  // Por defecto, los últimos 30 días.
  const [f, setF] = useState(() => ({ ini: new Date(Date.parse(hoy()) - 30 * 864e5).toISOString().slice(0, 10), fin: hoy(), tipo: "" }));
  const [movs, setMovs] = useState<any[]>([]); const [st, setSt] = useState<any>({});
  const [imp, setImp] = useState(false); const [cuenta, setCuenta] = useState(""); const [archivo, setArchivo] = useState<File | null>(null);
  const [vinc, setVinc] = useState<any>(null); const [lista, setLista] = useState<{ tipo: string; docs: any[] }>({ tipo: "", docs: [] });
  const tipoVinc: string | undefined = vinc?.tipo;
  useEffect(() => {
    if (!tipoVinc) return;
    let vigente = true;
    api("/api/conciliacion-bancaria/documentos?tipo=" + tipoVinc).then((d) => { if (vigente) setLista({ tipo: tipoVinc, docs: d.documentos || [] }); });
    return () => { vigente = false; };
  }, [tipoVinc]);
  const [page, setPage] = useState(1); const [ultima, setUltima] = useState(1);
  const filtrar = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setPage(1); };
  const cargar = useCallback(async () => {
    const d = await api(`/api/conciliacion-bancaria?fecha_inicio=${f.ini}&fecha_fin=${f.fin}&tipo=${f.tipo}&page=${page}`);
    setMovs(d.movimientos?.data || []); setSt(d.estadisticas || {}); setUltima(d.movimientos?.last_page || 1);
  }, [f, page]);
  useEffect(() => { cargar(); }, [cargar]);

  async function importar() {
    if (!archivo || !cuenta.trim()) return alerta("Indique cuenta y archivo CSV", "warning");
    const fd = new FormData(); fd.append("archivo", archivo); fd.append("numero_cuenta", cuenta);
    const r = await api("/api/conciliacion-bancaria/importar-csv", { method: "POST", form: fd });
    if (r.success) {
      setImp(false); alerta(r.mensaje, "success");
      // Se amplía el filtro para que lo importado quede a la vista.
      if (r.desde && (r.desde < f.ini || r.hasta > f.fin || f.tipo)) filtrar({ ini: r.desde < f.ini ? r.desde : f.ini, fin: r.hasta > f.fin ? r.hasta : f.fin, tipo: "" });
      else cargar();
    } else alerta(msgErr(r), "danger");
  }
  async function reconciliar() {
    const r = await api("/api/conciliacion-bancaria/reconciliar", { method: "POST", body: { fecha_inicio: f.ini, fecha_fin: f.fin } });
    if (r.success) { alerta(`Conciliados: ${r.resultado.conciliados} · Pendientes: ${r.resultado.pendientes}`, "success"); cargar(); } else alerta(msgErr(r), "danger");
  }
  const docs = lista.tipo === tipoVinc ? lista.docs : [];
  async function vincular() {
    if (!vinc.doc) return alerta("Seleccione el documento", "warning");
    const body = { id_movimiento_banco: vinc.m.id, ...(vinc.tipo === "factura" ? { id_factura: Number(vinc.doc) } : { id_compra: Number(vinc.doc) }) };
    const r = await api(`/api/conciliacion-bancaria/${vinc.m.id}/vincular`, { method: "POST", body });
    if (r.success) { setVinc(null); cargar(); alerta("Documento vinculado", "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-balance-scale" /> Conciliación Bancaria</h2>
        <div style={{ display: "flex", gap: 8 }}><button className="fz-btn" onClick={() => { setArchivo(null); setImp(true); }}><i className="fas fa-upload" /> Importar CSV</button><button className="fz-btn ok" onClick={reconciliar}><i className="fas fa-sync-alt" /> Reconciliar</button>
          <Link className="fz-btn sec" style={{ textDecoration: "none" }} href="/finanzas/conciliacion-bancaria/historial">Historial</Link></div></div>
      <div className="fz-kpis">{[["Movimientos", st.total_movimientos], ["Conciliados", st.conciliados], ["Pendientes", st.pendientes], ["Variaciones", st.variaciones]].map(([t, v]) => <div className="fz-kpi" key={String(t)}><div className="t">{t}</div><div className="v">{v ?? 0}</div></div>)}</div>
      <div className="fz-card"><div className="fz-card-head">Filtros</div><div className="fz-filters">
        <div className="fz-fld"><label>Fecha Inicio</label><input type="date" value={f.ini} onChange={(e) => filtrar({ ini: e.target.value })} /></div>
        <div className="fz-fld"><label>Fecha Fin</label><input type="date" value={f.fin} onChange={(e) => filtrar({ fin: e.target.value })} /></div>
        <div className="fz-fld"><label>Tipo</label><select value={f.tipo} onChange={(e) => filtrar({ tipo: e.target.value })}><option value="">Todos</option><option value="DEPOSITO">Depósitos</option><option value="RETIRO">Retiros</option></select></div></div></div>
      <div className="fz-card"><div className="fz-card-head">Movimientos Bancarios</div><div style={{ overflowX: "auto" }}><JTabla informe={{ titulo: "Conciliación bancaria", resumen: { "Desde": f.ini, "Hasta": f.fin, "Tipo": f.tipo || "Todos" }, todas: async () => {
        const filas: React.ReactNode[][] = [];
        for (let p = 1, u = 1; p <= u; p++) {
          const d = await api(`/api/conciliacion-bancaria?fecha_inicio=${f.ini}&fecha_fin=${f.fin}&tipo=${f.tipo}&page=${p}`); u = d.movimientos?.last_page || 1;
          for (const m of d.movimientos?.data || []) { const c = m.conciliaciones?.[0]; filas.push([m.fecha_movimiento, m.tipo, m.numero_transaccion, m.descripcion, fmt(m.monto), c ? (c.id_factura ? "Fact#" + c.id_factura : c.id_compra ? "Comp#" + c.id_compra : "") : "", c?.estado || "PENDIENTE"]); }
        }
        return filas;
      } }} clave="finanzas_conciliacion" vacio="SIN MOVIMIENTOS" cols={[{ titulo: "Fecha", w: 110 }, { titulo: "Tipo", w: 110 }, { titulo: "Número Transacción", w: 150 }, { titulo: "Descripción" }, { titulo: "Monto", w: 100, align: "right" }, { titulo: "Documento", w: 110 }, { titulo: "Estado", w: 110 }, { titulo: "Acciones", w: 200 }]}
          rows={movs.map((m) => { const c = m.conciliaciones?.[0]; return [m.fecha_movimiento, m.tipo, m.numero_transaccion, m.descripcion, fmt(m.monto),
            c ? (c.id_factura ? "Fact#" + c.id_factura : c.id_compra ? "Comp#" + c.id_compra : "—") : "—", <Badge key="e" v={c?.estado || "PENDIENTE"} />,
            <>{c && <a className="fz-btn sec sm" style={{ textDecoration: "none", marginRight: 4 }} target="_blank" href={`/finanzas/imprimir/conciliacion/${c.id}`}>Imprimir</a>}<button className="fz-btn sm" onClick={() => setVinc({ m, tipo: c?.id_factura ? "factura" : c?.id_compra ? "compra" : m.tipo === "DEPOSITO" ? "factura" : "compra", doc: String(c?.id_factura || c?.id_compra || "") })}>Vincular</button></>]; })} /></div>
        {ultima > 1 && <div style={{ display: "flex", gap: 10, justifyContent: "center", alignItems: "center", padding: 10 }}>
          <button className="fz-btn sm sec" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {page} de {ultima}</span>
          <button className="fz-btn sm sec" disabled={page >= ultima} onClick={() => setPage(page + 1)}>Siguiente</button></div>}
        <div style={{ textAlign: "right", padding: 10 }}><a className="fz-btn sec sm" style={{ textDecoration: "none" }} href={`/api/conciliacion-bancaria/export/csv?fecha_inicio=${f.ini}&fecha_fin=${f.fin}&tipo=${f.tipo}`}><i className="fas fa-download" /> Exportar CSV</a></div></div>
      {imp && <Modal titulo="Importar Movimientos Bancarios" clase="prim" onClose={() => setImp(false)} pie={<><button className="fz-btn sec" onClick={() => setImp(false)}>Cancelar</button><button className="fz-btn" onClick={importar}>Importar</button></>}>
        <div className="f"><label>Número de Cuenta *</label><input maxLength={50} value={cuenta} onChange={(e) => setCuenta(e.target.value)} /></div>
        <div className="f"><label>Archivo CSV *</label><input type="file" accept=".csv,.txt" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} /></div>
        <small>Columnas: transacción, descripción, monto, tipo (DEPOSITO/RETIRO), fecha.</small></Modal>}
      {vinc && <Modal titulo="Vincular Documento" clase="prim" onClose={() => setVinc(null)} pie={<><button className="fz-btn sec" onClick={() => setVinc(null)}>Cancelar</button><button className="fz-btn" onClick={vincular}>Vincular</button></>}>
        <div className="f"><label>Tipo de Documento *</label><select value={vinc.tipo} onChange={(e) => setVinc({ ...vinc, tipo: e.target.value, doc: "" })}><option value="factura">Factura</option><option value="compra">Compra</option></select></div>
        <div className="f"><label>Documento *</label><select value={vinc.doc} onChange={(e) => setVinc({ ...vinc, doc: e.target.value })}><option value="">Seleccionar...</option>
          {docs.map((d) => <option key={d.id} value={d.id}>{d.numero} · {d.nombre} · Bs {fmt(d.total)} · {d.fecha}</option>)}</select></div></Modal>}
    </div>);
}
export default function Conciliacion() { return <Alertas><Inner /></Alertas>; }
