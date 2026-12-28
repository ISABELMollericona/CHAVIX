"use client";
import BotonesExportar from "@/components/comunes/BotonesExportar";
import { useEffect, useState } from "react";
import { api, enviarUnaVez, btn, Campo, confirmar, input, Modal, notificar, Pagina } from "../../inventario/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const th: React.CSSProperties = { textAlign: "left", padding: 8, borderBottom: "2px solid #ccc", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: 8, borderBottom: "1px solid #eee", verticalAlign: "top" };
const MOTIVOS: Record<string, string> = { VENCIDO: "Vencido", POR_VENCER: "Por vencer", DANADO: "Dañado", ERROR_ENVIO: "Error de envío", OTRO: "Otro" };
const ESTADOS: Record<string, string> = { PENDIENTE: "Pendiente", REPUESTO: "Repuesto", NOTA_CREDITO: "Nota de crédito", RECHAZADA: "Rechazada" };
const URL_API = "/api/operaciones/devoluciones-proveedor";

export default function Page() {
  const [d, setD] = useState<any>({ data: [], proveedores: [] });
  const [nueva, setNueva] = useState(false);
  const [form, setForm] = useState({ id_proveedor: "", motivo: "VENCIDO", observacion: "" });
  const [lineas, setLineas] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [lotes, setLotes] = useState<any[]>([]);
  const [res, setRes] = useState<any>(null);
  const [ocupado, setOcupado] = useState(false);

  const intentar = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try { await fn(); } catch (e) { notificar((e as Error).message, true); } finally { setOcupado(false); }
  };
  const cargar = () => intentar(async () => setD(await api(URL_API)));
  useEffect(() => { void cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const agregar = (l: any) => {
    if (lineas.some((x) => x.id_lote === l.id_lote)) return;
    setLineas([...lineas, { ...l, cantidad: l.disponible }]);
    if (!form.id_proveedor && l.id_proveedor) setForm({ ...form, id_proveedor: String(l.id_proveedor) });
  };
  const guardar = async () => {
    if (!(await confirmar("El stock de estos lotes saldrá ahora. ¿Registrar la devolución?"))) return;
    await intentar(async () => {
      notificar((await enviarUnaVez(URL_API, { ...form, lineas })).message);
      setNueva(false); setLineas([]); setLotes([]); setQ(""); setForm({ id_proveedor: "", motivo: "VENCIDO", observacion: "" });
      await cargar();
    });
  };
  const resolver = () => intentar(async () => {
    notificar((await api(URL_API, "POST", { accion: "resolver", id: res.dev.id, estado: res.estado, resolucion: res.nota, lineas: res.lineas })).message);
    setRes(null); await cargar();
  });
  const texto = (x: any) => `Devolución N.º ${x.id} (${MOTIVOS[x.motivo]})\n` + (x.lineas ?? []).map((l: any) => `• ${l.cantidad} x ${l.producto} - lote ${l.lote}`).join("\n") + `\nTotal al costo: Bs ${x.total.toFixed(2)}`;
  const whatsapp = (x: any) => {
    const n = String(x.telefono ?? "").replace(/\D/g, "");
    window.open(`https://wa.me/${n.length === 8 ? "591" + n : n}?text=${encodeURIComponent(texto(x))}`, "_blank", "noopener");
  };

  return (
    <Pagina>
      <h2>Devoluciones a proveedor</h2>
      {d.puede_crear && <div><button style={btn("#0d6efd")} onClick={() => setNueva(true)}>Nueva devolución</button></div>}
      <BotonesExportar datos={() => ({ titulo: "Devoluciones a proveedor", cabeceras: ["N.º", "Fecha", "Proveedor", "Motivo", "Productos", "Total Bs", "Estado"],
        filas: d.data.map((x: any) => [x.id, x.fecha, x.proveedor, MOTIVOS[x.motivo], (x.lineas ?? []).map((l: any) => `${l.cantidad} x ${l.producto} (lote ${l.lote})`).join("; "), x.total.toFixed(2), ESTADOS[x.estado]]) })} />
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["N.º", "Fecha", "Proveedor", "Motivo", "Productos", "Total Bs", "Estado", ""].map((t, i) => <th key={i} style={th}>{t}</th>)}</tr></thead>
          <tbody>
            {d.data.map((x: any) => (
              <tr key={x.id}>
                <td style={td}>{x.id}</td><td style={td}>{x.fecha}</td><td style={td}>{x.proveedor}</td><td style={td}>{MOTIVOS[x.motivo]}</td>
                <td style={td}>{(x.lineas ?? []).map((l: any) => <div key={l.id}>{l.cantidad} × {l.producto} (lote {l.lote})</div>)}</td>
                <td style={td}>{x.total.toFixed(2)}</td><td style={td}>{ESTADOS[x.estado]}{x.resolucion ? <div style={{ color: "#777" }}>{x.resolucion}</div> : null}</td>
                <td style={{ ...td, whiteSpace: "nowrap" }}>
                  <button style={btn("#25d366")} onClick={() => whatsapp(x)}>WhatsApp</button>{" "}
                  {x.estado === "PENDIENTE" && d.puede_resolver && <button style={btn("#546e7a")} onClick={() => setRes({ dev: x, estado: "REPUESTO", nota: "", lineas: x.lineas.map((l: any) => ({ id: l.id, producto: l.producto, numero_lote: "", fecha_vencimiento: "" })) })}>Resolver</button>}
                </td>
              </tr>
            ))}
            {!d.data.length && <tr><td style={td} colSpan={8}>Todavía no hay devoluciones.</td></tr>}
          </tbody>
        </table>
      </div>

      {nueva && (
        <Modal titulo="Nueva devolución" onClose={() => setNueva(false)}>
          <Campo label="Proveedor" req><select style={input} value={form.id_proveedor} onChange={(e) => setForm({ ...form, id_proveedor: e.target.value })}><option value="">Elija…</option>{d.proveedores.map((p: any) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Campo>
          <Campo label="Motivo" req><select style={input} value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })}>{Object.entries(MOTIVOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          <Campo label="Buscar lote (producto, código o número de lote)">
            <form style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void intentar(async () => setLotes((await api(`${URL_API}?buscar=${encodeURIComponent(q)}`)).lotes)); }}>
              <input style={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Vacío = los que vencen primero" />
              <button style={btn("#546e7a")}>Buscar</button>
            </form>
            <div style={{ maxHeight: 160, overflow: "auto" }}>
              {lotes.map((l) => <div key={l.id_lote} role="button" onClick={() => agregar(l)} style={{ padding: 6, borderBottom: "1px solid #eee", cursor: "pointer" }}>{l.producto} · lote {l.numero_lote} · vence {l.vence} · hay {l.disponible}</div>)}
            </div>
          </Campo>
          {lineas.map((l, i) => (
            <div key={l.id_lote} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <span style={{ flex: 1 }}>{l.producto} · {l.numero_lote}</span>
              <input type="number" min={1} max={l.disponible} style={{ ...input, width: 90 }} value={l.cantidad} onChange={(e) => setLineas(lineas.map((x, j) => (j === i ? { ...x, cantidad: e.target.value === "" ? "" : Number(e.target.value) } : x)))} />
              <button style={btn("#c62828")} onClick={() => setLineas(lineas.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <Campo label="Observación"><input style={input} value={form.observacion} onChange={(e) => setForm({ ...form, observacion: e.target.value })} /></Campo>
          <div style={{ textAlign: "right" }}><button style={btn("#2e7d32")} disabled={ocupado || !lineas.length || !form.id_proveedor} onClick={guardar}>Registrar</button></div>
        </Modal>
      )}

      {res && (
        <Modal titulo={`Resolver devolución N.º ${res.dev.id}`} onClose={() => setRes(null)}>
          <Campo label="¿Qué hizo el proveedor?">
            <select style={input} value={res.estado} onChange={(e) => setRes({ ...res, estado: e.target.value })}>
              <option value="REPUESTO">Repuso la mercadería</option><option value="NOTA_CREDITO">Dio nota de crédito</option><option value="RECHAZADA">La rechazó (vuelve al stock)</option>
            </select>
          </Campo>
          {res.estado === "REPUESTO" && res.lineas.map((l: any, i: number) => (
            <Campo key={l.id} label={l.producto} req>
              <div style={{ display: "flex", gap: 8 }}>
                <input style={input} placeholder="Lote nuevo" value={l.numero_lote} onChange={(e) => setRes({ ...res, lineas: res.lineas.map((x: any, j: number) => (j === i ? { ...x, numero_lote: e.target.value } : x)) })} />
                <input style={input} type="date" value={l.fecha_vencimiento} onChange={(e) => setRes({ ...res, lineas: res.lineas.map((x: any, j: number) => (j === i ? { ...x, fecha_vencimiento: e.target.value } : x)) })} />
              </div>
            </Campo>
          ))}
          <Campo label={res.estado === "NOTA_CREDITO" ? "Número de nota de crédito" : "Comentario"} req={res.estado === "NOTA_CREDITO"}><input style={input} value={res.nota} onChange={(e) => setRes({ ...res, nota: e.target.value })} /></Campo>
          <div style={{ textAlign: "right" }}><button style={btn("#2e7d32")} disabled={ocupado} onClick={resolver}>Confirmar</button></div>
        </Modal>
      )}
    </Pagina>
  );
}
