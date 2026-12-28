"use client";
import { exportarInforme } from "@/components/comunes/BotonesExportar";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, fmt, hoy, inicioMes, msgErr, useAlerta } from "../ui";

const CONCEPTOS = ["Transporte", "Alimentación", "Papelería", "Servicios", "Reparaciones", "Limpieza", "Otros"];
const filtrosIniciales = () => ({ estado: "", desde: inicioMes(), hasta: hoy() });
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState(filtrosIniciales);
  const [rows, setRows] = useState<any[]>([]); const [tot, setTot] = useState<any>({}); const [buscar, setBuscar] = useState("");
  const [nuevo, setNuevo] = useState<any>(null); const [accion, setAccion] = useState<{ tipo: "gasto" | "aprobar" | "rechazar"; c: any; v: string; obs: string } | null>(null);
  const cargar = useCallback(async () => {
    const d = await api(`/api/finanzas/caja-chica/listar?estado=${f.estado}&fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`);
    setRows(d.cajaChica?.data || []); setTot(d.totales || {});
  }, [f]);
  useEffect(() => { cargar(); const t = setInterval(cargar, 30000); return () => clearInterval(t); }, [cargar]);

  const texto = buscar.toLowerCase();
  const filas = texto ? rows.filter((c) => [c.beneficiario, c.concepto, c.numero_comprobante].some((v) => String(v ?? "").toLowerCase().includes(texto))) : rows;

  async function solicitar() {
    if (!nuevo.beneficiario.trim() || !nuevo.concepto) return alerta("Complete los campos obligatorios", "warning");
    if (!(parseFloat(nuevo.monto_fondo) > 0)) return alerta("El monto debe ser mayor a cero", "warning");
    const r = await api("/api/finanzas/caja-chica/solicitar", { method: "POST", body: nuevo });
    if (r.success) { setNuevo(null); cargar(); alerta("Solicitud registrada correctamente", "success"); } else alerta(msgErr(r), "danger");
  }
  async function ejecutar() {
    if (!accion) return; const { tipo, c, v, obs } = accion;
    if (tipo === "rechazar" && !obs.trim()) return alerta("Debe especificar el motivo del rechazo", "warning");
    if (tipo === "gasto") {
      const monto = parseFloat(v);
      if (!(monto > 0)) return alerta("Ingrese un monto válido", "warning");
      if (monto > Number(c.monto_fondo)) return alerta("El gasto excede el fondo disponible", "danger");
    }
    const body = tipo === "gasto" ? { monto_gasto: parseFloat(v), observaciones: obs || null } : { observaciones: obs || null };
    const r = await api(`/api/finanzas/caja-chica/${c.id}/${tipo === "gasto" ? "registrar-gasto" : tipo}`, { method: "PUT", body });
    const ok = tipo === "gasto" ? "Gasto registrado correctamente" : tipo === "aprobar" ? "Solicitud aprobada" : "Solicitud rechazada";
    if (r.success) { setAccion(null); cargar(); alerta(ok, "success"); } else alerta(msgErr(r), "danger");
  }

  function exportar() {
    const X = (window as any).XLSX;
    if (!X) return alerta("La exportación todavía se está cargando, intente de nuevo", "warning");
    const datos = [["Comprobante", "Usuario", "Beneficiario", "Concepto", "Fondo", "Gasto", "Estado", "Fecha"],
      ...rows.map((c) => [c.numero_comprobante || "", c.usuario?.nombre || "", c.beneficiario, c.concepto, Number(c.monto_fondo), Number(c.monto_gasto || 0), c.estado,
        c.fecha_local ? c.fecha_local.split("-").reverse().join("/") : ""])];
    const libro = X.utils.book_new(), ws = X.utils.aoa_to_sheet(datos);
    ws["!cols"] = datos[0].map((_, i) => ({ wch: Math.min(Math.max(10, ...datos.map((r) => String(r[i] ?? "").length)) + 2, 50) }));
    X.utils.book_append_sheet(libro, ws, "Caja Chica");
    X.writeFile(libro, "caja-chica.xlsx");
  }

  async function reporte(formato: "excel" | "pdf" = "pdf") {
    const d = await api(`/api/finanzas/caja-chica/reporte?fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`);
    if (d.success === false) return alerta("Error generando reporte: " + msgErr(d), "danger");
    const porEstado = (d.resumen_por_estado || []).map((r: any) => [r.estado, r.cantidad, fmt(r.solicitado), fmt(r.gastado)]);
    const porUsuario = (d.resumen_por_usuario || []).map((r: any) => [r.name, r.solicitudes, fmt(r.total_solicitado), fmt(r.total_gastado)]);
    const periodo = f.desde || f.hasta ? (f.desde || "...") + " al " + (f.hasta || "...") : "Mes en curso";
    void exportarInforme(formato, () => ({
      titulo: "Reporte de Caja Chica",
      secciones: [{ titulo: "Resumen por estado", cabeceras: ["Estado", "Solicitudes", "Solicitado", "Gastado"], filas: porEstado }, { titulo: "Resumen por usuario", cabeceras: ["Usuario", "Solicitudes", "Solicitado", "Gastado"], filas: porUsuario }],
      resumen: { "Período": periodo, "Montos": "Bs" },
    }));
  }

  const sn = (k: string) => (e: any) => setNuevo({ ...nuevo, [k]: e.target.value });
  const gasto = accion?.tipo === "gasto" ? parseFloat(accion.v) || 0 : 0, fondo = Number(accion?.c.monto_fondo || 0);
  const titulos = { gasto: "Registrar Gasto", aprobar: "Aprobar Solicitud", rechazar: "Rechazar Solicitud" };
  const botones = { gasto: ["ok", "Registrar Gasto"], aprobar: ["warn", "Aprobar"], rechazar: ["bad", "Rechazar"] };
  const iconos = { gasto: "fa-receipt", aprobar: "fa-check-circle", rechazar: "fa-ban" };

  return (
    <div className="fz-page">
      <div className="fz-head"><div><h2><i className="fas fa-wallet" /> Caja Chica</h2><p>Control de gastos menores y fondo de caja chica</p></div>
        <button className="fz-btn" onClick={() => setNuevo({ numero_comprobante: "", monto_fondo: "", beneficiario: "", concepto: "", observaciones: "" })}><i className="fas fa-plus-circle" /> Solicitar Fondo</button></div>
      <div className="fz-kpis">{[["Solicitado", tot.solicitado], ["Aprobado", tot.aprobado], ["Gastado", tot.pagado], ["Diferencia", Number(tot.aprobado || 0) - Number(tot.pagado || 0)]].map(([t, v]) =>
        <div className="fz-kpi" key={String(t)}><div className="t">{t}</div><div className="v">Bs. {fmt(v)}</div></div>)}</div>
      <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Estado</label><select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todos</option><option value="PENDIENTE">Pendiente</option><option value="APROBADO">Aprobado</option><option value="PAGADO">Pagado</option><option value="RECHAZADO">Rechazado</option></select></div>
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div>
        <div className="fz-fld"><label>Buscar</label><input placeholder="Beneficiario, concepto..." value={buscar} onChange={(e) => setBuscar(e.target.value)} /></div>
        <button className="fz-btn sec" onClick={() => { setBuscar(""); setF(filtrosIniciales()); }}><i className="fas fa-redo" /> Limpiar</button>
        <button className="fz-btn sec" onClick={exportar}><i className="fas fa-download" /> Exportar</button>
        <button className="fz-btn" onClick={() => reporte()}><i className="fas fa-chart-bar" /> Reporte</button>
        <button className="fz-btn sec" onClick={() => reporte("excel")}><i className="fas fa-file-excel" /> Reporte Excel</button></div>
        <div className="fz-card-head"><span><i className="fas fa-list" /> Solicitudes Registradas</span><span>{filas.length}</span></div>
        <div style={{ overflowX: "auto" }}><JTabla informe={{ titulo: "Caja chica - solicitudes", soloPdf: true, resumen: { "Desde": f.desde || "Todo", "Hasta": f.hasta || "Hoy", "Estado": f.estado || "Todos" } }} clave="finanzas_caja_chica" cols={[{ titulo: "Comprobante", w: 120 }, { titulo: "Usuario" }, { titulo: "Beneficiario" }, { titulo: "Concepto" }, { titulo: "Fondo", w: 100, align: "right" }, { titulo: "Gasto", w: 100, align: "right" }, { titulo: "Estado", w: 110 }, { titulo: "Acciones", w: 280 }]}
          rows={filas.map((c) => [c.numero_comprobante || "—", c.usuario?.nombre || "—", c.beneficiario, c.concepto, "Bs. " + fmt(c.monto_fondo), "Bs. " + fmt(c.monto_gasto || 0), <Badge key="e" v={c.estado} />,
            <>{c.estado === "PENDIENTE" && <><button className="fz-btn ok sm" onClick={() => setAccion({ tipo: "aprobar", c, v: "", obs: "" })}>Aprobar</button><button className="fz-btn bad sm" onClick={() => setAccion({ tipo: "rechazar", c, v: "", obs: "" })}>Rechazar</button></>}
              {c.estado === "APROBADO" && <button className="fz-btn sm" onClick={() => setAccion({ tipo: "gasto", c, v: "", obs: "" })}>Registrar gasto</button>}
              {(c.estado === "PAGADO" || c.estado === "RECHAZADO") && <button className="fz-btn sec sm" disabled title="Finalizado"><i className="fas fa-eye" /></button>}
              <a className="fz-btn sec sm" style={{ textDecoration: "none" }} target="_blank" href={`/finanzas/imprimir/caja-chica/${c.id}`}>Imprimir</a></>])} /></div></div>
      {nuevo && <Modal titulo="Solicitar Fondo de Caja Chica" icono="fa-plus-circle" clase="prim" onClose={() => setNuevo(null)} pie={<><button className="fz-btn sec" onClick={() => setNuevo(null)}>Cancelar</button><button className="fz-btn" onClick={solicitar}><i className="fas fa-save" /> Solicitar Fondo</button></>}>
        <div className="f"><label>Número de Comprobante</label><input maxLength={255} placeholder="Ej: CC-001" value={nuevo.numero_comprobante} onChange={sn("numero_comprobante")} /></div>
        <div className="f"><label>Monto del Fondo (Bs.) *</label><input type="number" min="0.01" step="0.01" placeholder="0.00" value={nuevo.monto_fondo} onChange={sn("monto_fondo")} /></div>
        <div className="f"><label>Beneficiario *</label><input maxLength={255} placeholder="Nombre de quien recibe el fondo" value={nuevo.beneficiario} onChange={sn("beneficiario")} /></div>
        <div className="f"><label>Concepto *</label><select value={nuevo.concepto} onChange={sn("concepto")}><option value="">Seleccionar...</option>{CONCEPTOS.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div className="f"><label>Observaciones</label><textarea rows={3} placeholder="Detalles adicionales..." value={nuevo.observaciones} onChange={sn("observaciones")} /></div></Modal>}
      {accion && <Modal titulo={titulos[accion.tipo]} icono={iconos[accion.tipo]} clase="prim" onClose={() => setAccion(null)}
        pie={<><button className="fz-btn sec" onClick={() => setAccion(null)}>Cancelar</button><button className={"fz-btn " + botones[accion.tipo][0]} onClick={ejecutar}>{botones[accion.tipo][1]}</button></>}>
        {accion.tipo === "aprobar" && <p><b>Verifica los datos antes de aprobar</b><br />{accion.c.beneficiario} · {accion.c.concepto} · Bs. {fmt(fondo)}</p>}
        {accion.tipo === "rechazar" && <p><b>Esta acción no se puede deshacer</b></p>}
        {accion.tipo === "gasto" && <>
          <div className="fz-row"><div className="f"><small>Fondo Asignado</small><h3 className="pos">Bs. {fmt(fondo)}</h3></div><div className="f"><small>Disponible</small><h3>Bs. {fmt(fondo - gasto)}</h3></div></div>
          <div className="f"><label>Monto Gastado (Bs.) *</label><input type="number" min="0.01" step="0.01" placeholder="0.00" value={accion.v} onChange={(e) => setAccion({ ...accion, v: e.target.value })} />
            {accion.v !== "" && <small className={gasto > fondo ? "neg" : "pos"}>{gasto > fondo ? "El gasto excede el fondo disponible" : "Diferencia: Bs. " + fmt(fondo - gasto)}</small>}</div></>}
        <div className="f"><label>{accion.tipo === "gasto" ? "Observaciones del Gasto" : accion.tipo === "rechazar" ? "Motivo del Rechazo *" : "Observaciones"}</label>
          <textarea rows={3} placeholder={accion.tipo === "gasto" ? "Detalles del gasto..." : accion.tipo === "rechazar" ? "Explique por qué rechaza esta solicitud..." : "Notas sobre la aprobación..."} value={accion.obs} onChange={(e) => setAccion({ ...accion, obs: e.target.value })} /></div></Modal>}
    </div>);
}
export default function CajaChica() { return <Alertas><Inner /></Alertas>; }
