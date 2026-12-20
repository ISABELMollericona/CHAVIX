"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Modal, api, fecha, msgErr, useAlerta } from "../ui";

const ICONOS: Record<string, string> = { EFECTIVO: "fa-money-bill", TRANSFERENCIA: "fa-building-columns", QR: "fa-mobile-screen", TARJETA: "fa-credit-card", CHEQUE: "fa-file-lines" };
const VACIO = { numero_factura: "", cliente: "", monto: "", medio_pago: "", referencia: "", observaciones: "" };

function Inner() {
  const alerta = useAlerta();
  const [rows, setRows] = useState<any[] | null>(null); const [total, setTotal] = useState(0); const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>(VACIO); const [busy, setBusy] = useState(false);
  const cargar = useCallback(async () => { try { const d = await api("/api/finanzas/cobros/ingresos"); setRows(d.cobros?.data || []); setTotal(d.total || 0); } catch { setRows([]); } }, []);
  useEffect(() => { cargar(); }, [cargar]);
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  async function guardar() {
    if (!form.numero_factura.trim()) return alerta("Ingrese el número de factura", "warning");
    if (!form.cliente.trim()) return alerta("Ingrese el nombre del cliente", "warning");
    if (!form.monto || parseFloat(form.monto) <= 0) return alerta("El monto debe ser mayor a cero", "warning");
    if (!form.medio_pago) return alerta("Seleccione el medio de pago", "warning");
    setBusy(true); const r = await api("/api/finanzas/cobros/ingresos", { method: "POST", body: form }); setBusy(false);
    if (r.success) { setOpen(false); setForm(VACIO); cargar(); alerta("Cobro registrado correctamente", "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><div><h2><i className="fas fa-hand-holding-usd" /> Cobros e Ingresos</h2><p>Registro de pagos recibidos de clientes</p></div>
        <button className="fz-btn" onClick={() => setOpen(true)}><i className="fas fa-plus-circle" /> Registrar Cobro</button></div>
      <div className="fz-card"><div className="fz-card-head"><span><i className="fas fa-list" /> Cobros Registrados</span><span>Total: Bs. {parseFloat(String(total)).toFixed(2)}</span></div>
        <div style={{ overflowX: "auto" }}><table className="fz-table"><thead><tr><th>#</th><th>Factura</th><th>Cliente</th><th className="fz-r">Monto</th><th>Medio de Pago</th><th>Referencia</th><th>Fecha</th><th>Observaciones</th><th /></tr></thead>
          <tbody>{rows === null ? <tr><td colSpan={9} className="fz-empty">Cargando...</td></tr> : !rows.length ? <tr><td colSpan={8} className="fz-empty"><i className="fas fa-inbox" /> Sin registros</td></tr>
            : rows.map((c, i) => <tr key={c.id}><td style={{ color: "#aaa" }}>{i + 1}</td><td><b>{c.numero_factura}</b></td><td>{c.cliente}</td>
              <td className="fz-r" style={{ fontWeight: 700, color: "var(--primary)" }}>Bs. {parseFloat(c.monto).toFixed(2)}</td>
              <td><span className="fz-badge"><i className={"fa-solid " + (ICONOS[c.medio_pago] || "")} /> {c.medio_pago}</span></td>
              <td style={{ color: "#888" }}>{c.referencia || "—"}</td><td style={{ color: "#888" }}>{fecha(c.created_at)}</td><td style={{ color: "#aaa" }}>{c.observaciones || "—"}</td><td><a className="fz-btn sm" style={{ textDecoration: "none" }} target="_blank" href={`/finanzas/imprimir/cobro/${c.id}`}>Imprimir</a></td></tr>)}</tbody></table></div></div>
      {open && <Modal titulo="Registrar Cobro" icono="fa-money-bill-wave" clase="prim" ancho={720} onClose={() => setOpen(false)}
        pie={<><button className="fz-btn sec" onClick={() => setOpen(false)}>Cancelar</button><button className="fz-btn" disabled={busy} onClick={guardar}><i className="fas fa-save" /> {busy ? "Guardando..." : "Registrar Cobro"}</button></>}>
        <div className="fz-row"><div className="f"><label>Factura *</label><input placeholder="Ej: FV-001" value={form.numero_factura} onChange={set("numero_factura")} /></div>
          <div className="f"><label>Cliente *</label><input placeholder="Nombre del cliente" value={form.cliente} onChange={set("cliente")} /></div></div>
        <div className="fz-row"><div className="f"><label>Monto *</label><input type="number" step="0.01" min="0.01" placeholder="0.00" value={form.monto} onChange={set("monto")} /></div>
          <div className="f"><label>Medio de Pago *</label><select value={form.medio_pago} onChange={set("medio_pago")}><option value="">Seleccionar...</option><option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option><option value="QR">QR / Móvil</option><option value="TARJETA">Tarjeta</option><option value="CHEQUE">Cheque</option></select></div></div>
        <div className="f"><label>Referencia de Pago</label><input placeholder="Ej: Ref. 12345 o número de transferencia" value={form.referencia} onChange={set("referencia")} /></div>
        <div className="f"><label>Observaciones</label><textarea rows={2} placeholder="Notas adicionales..." value={form.observaciones} onChange={set("observaciones")} /></div></Modal>}
    </div>);
}
export default function Cobros() { return <Alertas><Inner /></Alertas>; }
