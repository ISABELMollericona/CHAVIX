"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, msgErr, useAlerta } from "../ui";

const TIPOS = ["ACTIVO", "PASIVO", "PATRIMONIO", "INGRESO", "GASTO", "COSTO"];
const VACIA = { id: "", codigo: "", nivel: "1", nombre: "", tipo: "ACTIVO", naturaleza: "DEUDORA", id_padre: "", es_detalle: "0", estado: "ACTIVO" };

function Inner() {
  const alerta = useAlerta();
  const [cuentas, setCuentas] = useState<any[]>([]); const [buscar, setBuscar] = useState(""); const [tipo, setTipo] = useState(""); const [form, setForm] = useState<any>(null);
  const cargar = useCallback(async () => { const d = await api(`/api/contabilidad/plan-cuentas/listar?buscar=${encodeURIComponent(buscar)}&tipo=${tipo}`); setCuentas(d.cuentas || []); }, [buscar, tipo]);
  useEffect(() => { cargar(); }, [cargar]);
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  async function guardar() {
    const r = await api("/api/contabilidad/plan-cuentas/guardar", { method: "POST", body: { ...form, id: form.id || undefined, es_detalle: form.es_detalle === "1", id_padre: form.id_padre || null } });
    if (r.success) { setForm(null); cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  async function alternar(c: any) {
    const r = await api("/api/contabilidad/plan-cuentas/eliminar/" + c.id, { method: "DELETE" });
    if (r.success) { cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-sitemap" /> Plan de Cuentas</h2><button className="fz-btn" onClick={() => setForm(VACIA)}><i className="fas fa-plus" /> Nueva Cuenta</button></div>
      <div className="fz-card"><div className="fz-filters"><input className="fz-in" style={{ flex: 1 }} placeholder="Buscar en Plan de Cuentas" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <select className="fz-in" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos los tipos</option>{TIPOS.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}</select></div>
        <table className="fz-table"><thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Naturaleza</th><th>Nivel</th><th>Detalle</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>{cuentas.map((c) => <tr key={c.id}><td style={{ paddingLeft: 10 + (c.nivel - 1) * 14 }}><b>{c.codigo}</b></td><td style={{ fontWeight: c.es_detalle ? 400 : 700 }}>{c.nombre}</td><td>{c.tipo}</td><td>{c.naturaleza}</td><td>{c.nivel}</td><td>{c.es_detalle ? "Sí" : "No"}</td><td><Badge v={c.estado} /></td>
            <td style={{ display: "flex", gap: 4 }}><button className="fz-btn sm" onClick={() => setForm({ ...c, id_padre: c.id_padre ?? "", es_detalle: c.es_detalle ? "1" : "0", nivel: String(c.nivel) })}>Editar</button>
              <button className="fz-btn warn sm" onClick={() => alternar(c)}>{c.estado === "ACTIVO" ? "Desactivar" : "Activar"}</button></td></tr>)}</tbody></table></div>
      {form && <Modal titulo={form.id ? "Editar Cuenta" : "Nueva Cuenta"} clase="prim" ancho={620} onClose={() => setForm(null)} pie={<><button className="fz-btn sec" onClick={() => setForm(null)}>Cancelar</button><button className="fz-btn" onClick={guardar}>Guardar</button></>}>
        <div className="fz-row"><div className="f"><label>Código *</label><input value={form.codigo} onChange={set("codigo")} /></div>
          <div className="f"><label>Nivel</label><select value={form.nivel} onChange={set("nivel")}><option value="1">1 - Grupo</option><option value="2">2 - Subgrupo</option><option value="3">3 - Cuenta</option><option value="4">4 - Subcuenta</option></select></div></div>
        <div className="f"><label>Nombre *</label><input value={form.nombre} onChange={set("nombre")} /></div>
        <div className="fz-row"><div className="f"><label>Tipo *</label><select value={form.tipo} onChange={set("tipo")}>{TIPOS.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}</select></div>
          <div className="f"><label>Naturaleza *</label><select value={form.naturaleza} onChange={set("naturaleza")}><option value="DEUDORA">Deudora</option><option value="ACREEDORA">Acreedora</option></select></div></div>
        <div className="f"><label>Cuenta Padre</label><select value={form.id_padre} onChange={set("id_padre")}><option value="">-- Ninguna (Raíz) --</option>{cuentas.filter((c) => !c.es_detalle).map((c) => <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>)}</select></div>
        <div className="fz-row"><div className="f"><label>¿Es cuenta de detalle?</label><select value={form.es_detalle} onChange={set("es_detalle")}><option value="0">No (Agrupadora)</option><option value="1">Sí (Permite asientos)</option></select></div>
          <div className="f"><label>Estado</label><select value={form.estado} onChange={set("estado")}><option value="ACTIVO">Activo</option><option value="INACTIVO">Inactivo</option></select></div></div></Modal>}
    </div>);
}
export default function PlanCuentas() { return <Alertas><Inner /></Alertas>; }
