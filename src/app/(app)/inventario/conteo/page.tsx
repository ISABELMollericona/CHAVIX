"use client";
import BotonesExportar from "@/components/comunes/BotonesExportar";
import { useEffect, useRef, useState } from "react";
import { api, btn, confirmar, input, notificar, Pagina } from "../ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const th: React.CSSProperties = { textAlign: "left", padding: 8, borderBottom: "2px solid #ccc", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: 8, borderBottom: "1px solid #eee" };
const color = (n: number) => (n === 0 ? "#2e7d32" : n < 0 ? "#c62828" : "#ef6c00");

export default function Page() {
  const [lista, setLista] = useState<any[]>([]);
  const [puede, setPuede] = useState(false);
  const [actual, setActual] = useState<{ conteo: any; lineas: any[] } | null>(null);
  const [q, setQ] = useState("");
  const [hallados, setHallados] = useState<any[]>([]);
  const [cant, setCant] = useState<Record<string, string>>({});
  const [camara, setCamara] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const buscador = useRef<HTMLInputElement>(null);

  const intentar = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try { await fn(); } catch (e) { notificar((e as Error).message, true); } finally { setOcupado(false); }
  };
  const cargar = () => intentar(async () => { const j = await api("/api/operaciones/conteo"); setLista(j.data); setPuede(j.puede_editar); });
  const abrir = (id: number) => intentar(async () => { setActual(await api(`/api/operaciones/conteo?id=${id}`)); setHallados([]); setQ(""); });
  const enviar = (body: object) => api("/api/operaciones/conteo", "POST", body);
  useEffect(() => { void cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const buscar = (texto: string) => intentar(async () => {
    const j = await api(`/api/operaciones/conteo?buscar=${encodeURIComponent(texto)}`);
    setHallados(j.productos); setCant({});
    if (!j.productos.length) notificar("No se encontró ningún producto.", true);
  });

  // Cámara del celular: solo en navegadores con lector de códigos incorporado (Chrome en Android).
  useEffect(() => {
    if (!camara) return;
    let flujo: MediaStream | null = null; let vivo = true; let timer: ReturnType<typeof setInterval>;
    (async () => {
      try {
        const Detector = (window as any).BarcodeDetector;
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!vivo || !video.current) return flujo.getTracks().forEach((t) => t.stop());
        video.current.srcObject = flujo; await video.current.play();
        const det = new Detector();
        timer = setInterval(async () => {
          const r = await det.detect(video.current).catch(() => []);
          if (r[0]?.rawValue && vivo) { vivo = false; setCamara(false); setQ(r[0].rawValue); void buscar(r[0].rawValue); }
        }, 300);
      } catch { notificar("No se pudo usar la cámara.", true); setCamara(false); }
    })();
    return () => { vivo = false; clearInterval(timer); flujo?.getTracks().forEach((t) => t.stop()); };
  }, [camara]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = (p: any, l: any) => intentar(async () => {
    const k = `${p.id}-${l.id ?? 0}`;
    const r = await enviar({ accion: "linea", id: actual!.conteo.id, id_producto: p.id, id_lote: l.id, contado: cant[k] ?? "" });
    notificar(`${p.nombre}: contado ${r.contado}, sistema ${r.sistema}`);
    setActual(await api(`/api/operaciones/conteo?id=${actual!.conteo.id}`));
    buscador.current?.focus(); buscador.current?.select();
  });

  if (!actual) return (
    <Pagina>
      <h2>Conteo físico de inventario</h2>
      <BotonesExportar datos={() => ({ titulo: "Conteos físicos de inventario", cabeceras: ["N.º", "Fecha", "Usuario", "Líneas", "Diferencias", "Estado"], filas: lista.map((c) => [c.id, c.fecha, c.usuario, c.lineas, c.diferencias, c.estado]) })} />
      {puede && <div><button style={btn("#0d6efd")} disabled={ocupado} onClick={() => intentar(async () => { const r = await enviar({ accion: "crear" }); await abrir(r.id); })}>Nuevo conteo</button></div>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["N.º", "Fecha", "Usuario", "Líneas", "Diferencias", "Estado", ""].map((t, i) => <th key={i} style={th}>{t}</th>)}</tr></thead>
          <tbody>
            {lista.map((c) => <tr key={c.id}><td style={td}>{c.id}</td><td style={td}>{c.fecha}</td><td style={td}>{c.usuario}</td><td style={td}>{c.lineas}</td><td style={td}>{c.diferencias}</td><td style={td}>{c.estado}</td>
              <td style={td}><button style={btn("#546e7a")} onClick={() => abrir(c.id)}>{c.estado === "ABIERTO" ? "Continuar" : "Ver"}</button></td></tr>)}
            {!lista.length && <tr><td style={td} colSpan={7}>Todavía no hay conteos.</td></tr>}
          </tbody>
        </table>
      </div>
    </Pagina>
  );

  const abierto = actual.conteo.estado === "ABIERTO" && puede;
  const conDiferencia = actual.lineas.filter((l) => l.diferencia !== 0);
  const valor = conDiferencia.reduce((s, l) => s + l.valor, 0);
  return (
    <Pagina>
      <h2>Conteo N.º {actual.conteo.id} · {actual.conteo.estado}</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button style={btn("#546e7a")} onClick={() => { setActual(null); void cargar(); }}>Volver</button>
        {abierto && <button style={btn("#2e7d32")} disabled={ocupado || !actual.lineas.length} onClick={async () => {
          if (!(await confirmar(`Se ajustará el stock de ${conDiferencia.length} línea(s). ¿Aplicar el conteo?`))) return;
          await intentar(async () => { notificar((await enviar({ accion: "aplicar", id: actual.conteo.id })).message); await abrir(actual.conteo.id); });
        }}>Aplicar ajustes</button>}
        {abierto && <button style={btn("#c62828")} disabled={ocupado} onClick={async () => {
          if (!(await confirmar("¿Anular este conteo? El stock no cambia."))) return;
          await intentar(async () => { notificar((await enviar({ accion: "anular", id: actual.conteo.id })).message); await abrir(actual.conteo.id); });
        }}>Anular conteo</button>}
      </div>
      {abierto && (
        <>
          <form style={{ display: "flex", gap: 8, flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); void buscar(q); }}>
            <input ref={buscador} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escanee el código de barras o escriba el nombre" style={{ ...input, flex: 1, minWidth: 220 }} />
            <button style={btn("#0d6efd")} disabled={ocupado}>Buscar</button>
            {typeof window !== "undefined" && "BarcodeDetector" in window && <button type="button" style={btn("#546e7a")} onClick={() => setCamara(!camara)}>{camara ? "Cerrar cámara" : "Cámara"}</button>}
          </form>
          {camara && <video ref={video} muted playsInline style={{ width: "100%", maxWidth: 420, borderRadius: 8 }} />}
          {hallados.map((p) => (
            <div key={p.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}>
              <b>{p.nombre}</b> <span style={{ color: "#777" }}>{p.codigo} · {p.barras}</span>
              {p.lotes.map((l: any) => {
                const k = `${p.id}-${l.id ?? 0}`;
                return (
                  <form key={k} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void guardar(p, l); }}>
                    <span style={{ minWidth: 220 }}>Lote {l.numero_lote}{l.vence ? ` · vence ${l.vence}` : ""}</span>
                    <input type="number" min={0} inputMode="numeric" value={cant[k] ?? ""} onChange={(e) => setCant({ ...cant, [k]: e.target.value })} placeholder="Cantidad contada" style={{ ...input, width: 160 }} />
                    <button style={btn("#2e7d32")} disabled={ocupado || !cant[k]}>Guardar</button>
                  </form>
                );
              })}
              {!p.lotes.length && <div style={{ marginTop: 8, color: "#c62828" }}>No tiene lotes. Si hay existencias, regístrelas como Ingreso.</div>}
            </div>
          ))}
        </>
      )}
      <BotonesExportar datos={() => ({ titulo: `Conteo físico N.º ${actual.conteo.id}`, resumen: { "Estado": actual.conteo.estado, "Líneas contadas": actual.lineas.length, "Con diferencia": conDiferencia.length, "Valor de la diferencia (Bs)": valor.toFixed(2) },
        cabeceras: ["Producto", "Lote", "Sistema", "Contado", "Diferencia"], filas: actual.lineas.map((l) => [l.producto, l.lote, l.sistema, l.contado, l.diferencia]) })} />
      <div><b>{actual.lineas.length}</b> línea(s) contadas · <b>{conDiferencia.length}</b> con diferencia · valor de la diferencia: <b style={{ color: color(valor) }}>Bs {valor.toFixed(2)}</b></div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Producto", "Lote", "Sistema", "Contado", "Diferencia", ""].map((t, i) => <th key={i} style={th}>{t}</th>)}</tr></thead>
          <tbody>
            {actual.lineas.map((l) => <tr key={l.id}><td style={td}>{l.producto}</td><td style={td}>{l.lote}</td><td style={td}>{l.sistema}</td><td style={td}>{l.contado}</td>
              <td style={{ ...td, color: color(l.diferencia), fontWeight: 700 }}>{l.diferencia > 0 ? "+" : ""}{l.diferencia}</td>
              <td style={td}>{abierto && <button style={btn("#c62828")} onClick={() => intentar(async () => { await enviar({ accion: "quitar", id: actual.conteo.id, id_linea: l.id }); await abrir(actual.conteo.id); })}>Quitar</button>}</td></tr>)}
          </tbody>
        </table>
      </div>
    </Pagina>
  );
}
