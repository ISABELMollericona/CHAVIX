"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, confirmar, msgErr, useAlerta } from "../ui";

const TIPOS = ["ACTIVO", "PASIVO", "PATRIMONIO", "INGRESO", "GASTO", "COSTO"];
const VACIA = { id: "", codigo: "", nivel: "3", nombre: "", tipo: "ACTIVO", naturaleza: "DEUDORA", id_padre: "", es_detalle: "1", estado: "ACTIVO" };

function Inner() {
  const alerta = useAlerta();
  const [cuentas, setCuentas] = useState<any[]>([]); const [buscar, setBuscar] = useState(""); const [tipo, setTipo] = useState(""); const [form, setForm] = useState<any>(null);
  const [todas, setTodas] = useState<any[]>([]); // para "Cuenta Padre": sin el filtro de la tabla
  const cargar = useCallback(async () => { const d = await api(`/api/contabilidad/plan-cuentas/listar?buscar=${encodeURIComponent(buscar)}&tipo=${tipo}`); setCuentas(d.cuentas || []); const t = await api("/api/contabilidad/plan-cuentas/listar"); setTodas(t.cuentas || []); }, [buscar, tipo]);
  useEffect(() => { cargar(); }, [cargar]);
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  async function guardar() {
    const r = await api("/api/contabilidad/plan-cuentas/guardar", { method: "POST", body: { ...form, id: form.id || undefined, es_detalle: form.es_detalle === "1", id_padre: form.id_padre || null } });
    if (r.success) { setForm(null); cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  // Al cambiar el tipo se ajusta la naturaleza.
  const setTipoCuenta = (e: any) => setForm({ ...form, tipo: e.target.value, naturaleza: ["ACTIVO", "GASTO", "COSTO"].includes(e.target.value) ? "DEUDORA" : "ACREEDORA" });
  async function alternar(c: any) {
    const nombre = String(c.nombre).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    if (!(await confirmar(`¿${c.estado === "ACTIVO" ? "Inactivar" : "Activar"} la cuenta "${nombre}"?`))) return;
    const r = await api("/api/contabilidad/plan-cuentas/estado/" + c.id, { method: "POST" });
    if (r.success) { cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-sitemap" /> Plan de Cuentas</h2><button className="fz-btn" onClick={() => setForm(VACIA)}><i className="fas fa-plus" /> Nueva Cuenta</button></div>
      <div className="fz-card"><div className="fz-filters"><input className="fz-in" style={{ flex: 1 }} placeholder="Buscar en Plan de Cuentas" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <select className="fz-in" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos los tipos</option>{TIPOS.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}</select>
        <button className="fz-btn sec" onClick={cargar} title="Recargar" aria-label="Recargar"><i className="fas fa-sync-alt" /></button></div>
        <JTabla informe={{ titulo: "Plan de cuentas", resumen: { "Tipo": tipo || "Todos", ...(buscar ? { "Búsqueda": buscar } : {}) } }} clave="finanzas_plan_cuentas" cols={[{ titulo: "Código", w: 120 }, { titulo: "Nombre" }, { titulo: "Tipo", w: 100 }, { titulo: "Naturaleza", w: 110 }, { titulo: "Nivel", w: 60 }, { titulo: "Detalle", w: 70 }, { titulo: "Estado", w: 110 }, { titulo: "Acciones", w: 200 }]}
          rows={cuentas.map((c) => [<span key="c" style={{ paddingLeft: (c.nivel - 1) * 14, fontWeight: 700 }}>{c.codigo}</span>, <span key="n" style={{ fontWeight: c.es_detalle ? 400 : 700 }}>{c.nombre}</span>, c.tipo, c.naturaleza, c.nivel, c.es_detalle ? "Sí" : "No", <Badge key="e" v={c.estado} />,
            <><button className="fz-btn sm" onClick={() => setForm({ ...c, id_padre: c.id_padre ?? "", es_detalle: c.es_detalle ? "1" : "0", nivel: String(c.nivel) })}>Editar</button><button className="fz-btn warn sm" onClick={() => alternar(c)}>{c.estado === "ACTIVO" ? "Inactivar" : "Activar"}</button></>])} /></div>
      {form && <Modal titulo={form.id ? "Editar Cuenta" : "Nueva Cuenta"} clase="prim" ancho={620} onClose={() => setForm(null)} pie={<><button className="fz-btn sec" onClick={() => setForm(null)}>Cancelar</button><button className="fz-btn" onClick={guardar}>Guardar</button></>}>
        <div className="fz-row"><div className="f"><label>Código *</label><input maxLength={20} value={form.codigo} onChange={set("codigo")} /></div>
          <div className="f"><label>Nivel</label><select value={form.nivel} onChange={set("nivel")}><option value="1">1 - Grupo</option><option value="2">2 - Subgrupo</option><option value="3">3 - Cuenta</option><option value="4">4 - Subcuenta</option></select></div></div>
        <div className="f"><label>Nombre *</label><input maxLength={255} value={form.nombre} onChange={set("nombre")} /></div>
        <div className="fz-row"><div className="f"><label>Tipo *</label><select value={form.tipo} onChange={setTipoCuenta}>{TIPOS.map((t) => <option key={t} value={t}>{t[0] + t.slice(1).toLowerCase()}</option>)}</select></div>
          <div className="f"><label>Naturaleza *</label><select value={form.naturaleza} onChange={set("naturaleza")}><option value="DEUDORA">Deudora</option><option value="ACREEDORA">Acreedora</option></select></div></div>
        <div className="f"><label>Cuenta Padre</label><select value={form.id_padre} onChange={set("id_padre")}><option value="">-- Ninguna (Raíz) --</option>{todas.filter((c) => c.id !== form.id && (String(c.id) === String(form.id_padre) || (!c.es_detalle && c.estado === "ACTIVO"))).map((c) => <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>)}</select></div>
        <div className="fz-row"><div className="f"><label>¿Es cuenta de detalle?</label><select value={form.es_detalle} onChange={set("es_detalle")}><option value="0">No (Agrupadora)</option><option value="1">Sí (Permite asientos)</option></select></div>
          <div className="f"><label>Estado</label><select value={form.estado} onChange={set("estado")}><option value="ACTIVO">Activo</option><option value="INACTIVO">Inactivo</option></select></div></div></Modal>}
    </div>);
}
export default function PlanCuentas() { return <Alertas><Inner /></Alertas>; }
