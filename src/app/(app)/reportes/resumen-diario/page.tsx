"use client";
import BotonesExportar from "@/components/comunes/BotonesExportar";
import { useEffect, useState } from "react";
import { api, btn, input, notificar, Pagina } from "../../inventario/ui";

const URL_API = "/api/operaciones/resumen";

export default function Page() {
  const [texto, setTexto] = useState("");
  const [numero, setNumero] = useState("");

  useEffect(() => {
    api(URL_API).then((j) => { setTexto(j.texto); setNumero(j.numero); }).catch((e) => notificar((e as Error).message, true));
  }, []);

  const guardar = async () => {
    try { setNumero((await api(URL_API, "POST", { numero })).numero); notificar("Número guardado."); }
    catch (e) { notificar((e as Error).message, true); }
  };
  const enviar = () => {
    const n = numero.replace(/\D/g, "");
    window.open(`https://wa.me/${n.length === 8 ? "591" + n : n}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  };

  return (
    <Pagina>
      <h2>Resumen diario</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label htmlFor="wa">WhatsApp del dueño</label>
        <input id="wa" type="tel" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="7XXXXXXX" style={{ ...input, width: 180 }} />
        <button style={btn("#546e7a")} onClick={guardar}>Guardar número</button>
        <button style={btn("#25d366")} disabled={!texto} onClick={enviar}>Enviar por WhatsApp</button>
      </div>
      {texto && <div style={{ maxWidth: 640 }}><BotonesExportar datos={() => ({ titulo: "Resumen diario", cabeceras: ["Resumen"], filas: texto.split("\n").filter((l) => l.trim()).map((l) => [l.replace(/\*/g, "")]) })} /></div>}
      <pre data-ajustar style={{ background: "#fff", color: "#222", border: "1px solid #ddd", borderRadius: 8, padding: 16, whiteSpace: "pre-wrap", fontFamily: "inherit", maxWidth: 640 }}>{texto || "Cargando…"}</pre>
    </Pagina>
  );
}
