"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Modal, api, confirmar, fecha, msgErr, useAlerta } from "../ui";

const ICONOS: Record<string, string> = { EFECTIVO: "fa-money-bill", TRANSFERENCIA: "fa-building-columns", QR: "fa-mobile-screen", TARJETA: "fa-credit-card", CHEQUE: "fa-file-lines" };
const VACIO = { numero_factura: "", cliente: "", monto: "", medio_pago: "", referencia: "", observaciones: "" };

function Inner() {
  const alerta = useAlerta();
  const [rows, setRows] = useState<any[] | null>(null); const [total, setTotal] = useState(0); const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>(VACIO); const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1); const [ultima, setUltima] = useState(1);
  const cargar = useCallback(async () => { try { const d = await api("/api/finanzas/cobros/ingresos?page=" + page); const u = d.cobros?.last_page || 1; setUltima(u); if (page > u) { setPage(u); return; } setRows(d.cobros?.data || []); setTotal(d.total || 0); } catch { setRows([]); } }, [page]);
  useEffect(() => { cargar(); }, [cargar]);
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  async function anular(id: number) {
    if (!(await confirmar("¿Anular este cobro? Dejará de sumar en los totales."))) return;
    const r = await api("/api/finanzas/anular", { method: "POST", body: { tipo: "cobro", id } });
    if (r.success) { cargar(); alerta("Cobro anulado", "success"); } else alerta(msgErr(r), "danger");
  }
  async function guardar() {
    if (!form.numero_factura.trim()) return alerta("Ingrese el número de factura", "warning");
    if (!form.cliente.trim()) return alerta("Ingrese el nombre del cliente", "warning");
    if (!form.monto || !(parseFloat(form.monto) >= 0.01)) return alerta("El monto debe ser de al menos Bs. 0,01", "warning");
    if (!form.medio_pago) return alerta("Seleccione el medio de pago", "warning");
    setBusy(true); const r = await api("/api/finanzas/cobros/ingresos", { method: "POST", body: form }); setBusy(false);
    if (r.success) { setOpen(false); setForm(VACIO); if (page === 1) cargar(); else setPage(1); alerta("Cobro registrado correctamente", "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><div><h2><i className="fas fa-hand-holding-usd" /> Cobros e Ingresos</h2><p>Registro de pagos recibidos de clientes</p></div>
        <button className="fz-btn" onClick={() => setOpen(true)}><i className="fas fa-plus-circle" /> Registrar Cobro</button></div>
      <div className="fz-card"><div className="fz-card-head"><span><i className="fas fa-list" /> Cobros Registrados</span><span>Total: Bs. {parseFloat(String(total)).toFixed(2)}</span></div>
        <div style={{ overflowX: "auto" }}><JTabla informe={{ titulo: "Cobros e ingresos", resumen: { "Total (Bs)": parseFloat(String(total)).toFixed(2) }, todas: async () => {
          const filas: React.ReactNode[][] = [];
          for (let p = 1, u = 1; p <= u; p++) {
            const d = await api("/api/finanzas/cobros/ingresos?page=" + p); u = d.cobros?.last_page || 1;
            for (const c of d.cobros?.data || []) filas.push([filas.length + 1, c.numero_factura, c.cliente, "Bs. " + parseFloat(c.monto).toFixed(2), c.medio_pago, c.referencia || "", fecha(c.created_at), c.observaciones || ""]);
          }
          return filas;
        } }} clave="finanzas_cobros" vacio={rows === null ? "CARGANDO..." : "SIN REGISTROS"} cols={[{ titulo: "#", w: 50 }, { titulo: "Factura", w: 110 }, { titulo: "Cliente" }, { titulo: "Monto", w: 110, align: "right" }, { titulo: "Medio de Pago", w: 140 }, { titulo: "Referencia" }, { titulo: "Fecha", w: 140 }, { titulo: "Observaciones" }, { titulo: "", w: 160 }]}
          rows={(rows ?? []).map((c, i) => [(page - 1) * 20 + i + 1,<b key="f">{c.numero_factura}</b>, c.cliente, "Bs. " + parseFloat(c.monto).toFixed(2),
            <span key="m"><i className={"fa-solid " + (ICONOS[c.medio_pago] || "")} /> {c.medio_pago}</span>, c.referencia || "—", fecha(c.created_at), c.observaciones || "—",
            <a key="p" className="fz-btn sm" style={{ textDecoration: "none" }} target="_blank" href={`/finanzas/imprimir/cobro/${c.id}`}>Imprimir</a>].map((x, j, a) => (j === a.length - 1 ? <span key="ac">{x} <button className="fz-btn sm sec" onClick={() => anular(c.id)}>Anular</button></span> : x)))} /></div>
        {ultima > 1 && <div className="fz-card-body" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10 }}>
          <button className="fz-btn sm sec" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {page} de {ultima}</span>
          <button className="fz-btn sm sec" disabled={page >= ultima} onClick={() => setPage(page + 1)}>Siguiente</button></div>}</div>
      {open && <Modal titulo="Registrar Cobro" icono="fa-money-bill-wave" clase="prim" ancho={720} onClose={() => setOpen(false)}
        pie={<><button className="fz-btn sec" onClick={() => setOpen(false)}>Cancelar</button><button className="fz-btn" disabled={busy} onClick={guardar}><i className="fas fa-save" /> {busy ? "Guardando..." : "Registrar Cobro"}</button></>}>
        <div className="fz-row"><div className="f"><label>Factura *</label><input maxLength={50} placeholder="Ej: FV-001" value={form.numero_factura} onChange={set("numero_factura")} /></div>
          <div className="f"><label>Cliente *</label><input maxLength={200} placeholder="Nombre del cliente" value={form.cliente} onChange={set("cliente")} /></div></div>
        <div className="fz-row"><div className="f"><label>Monto *</label><div style={{ display: "flex", alignItems: "center", gap: 6 }}><b>Bs.</b><input type="number" step="0.01" min="0.01" placeholder="0.00" value={form.monto} onChange={set("monto")} /></div></div>
          <div className="f"><label>Medio de Pago *</label><select value={form.medio_pago} onChange={set("medio_pago")}><option value="">Seleccionar...</option><option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option><option value="QR">QR / Móvil</option><option value="TARJETA">Tarjeta</option><option value="CHEQUE">Cheque</option></select></div></div>
        <div className="f"><label>Referencia de Pago</label><input maxLength={200} placeholder="Ej: Ref. 12345 o número de transferencia" value={form.referencia} onChange={set("referencia")} /></div>
        <div className="f"><label>Observaciones</label><textarea rows={2} placeholder="Notas adicionales..." value={form.observaciones} onChange={set("observaciones")} /></div></Modal>}
    </div>);
}
export default function Cobros() { return <Alertas><Inner /></Alertas>; }
