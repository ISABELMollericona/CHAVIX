"use client";
import { useCallback, useEffect, useState } from "react";
import { api, btn, confirmar, input, notificar, Pagina } from "../../inventario/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const th: React.CSSProperties = { textAlign: "left", padding: 6, borderBottom: "2px solid #ccc", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: 6, borderBottom: "1px solid #eee" };

export default function Page() {
  const [dias, setDias] = useState("15");
  const [d, setD] = useState<any>(null);
  const [ocupado, setOcupado] = useState(false);
  const [creados, setCreados] = useState<Record<number, number>>({});

  const cargar = useCallback(async (n: string) => {
    setOcupado(true);
    try { setD(await api(`/api/operaciones/pedido-sugerido?dias=${n}`)); setCreados({}); }
    catch (e) { notificar((e as Error).message, true); } finally { setOcupado(false); }
  }, []);
  useEffect(() => { void cargar("15"); }, [cargar]);

  const cambiar = (g: number, i: number, cantidad: number) =>
    setD({ ...d, grupos: d.grupos.map((x: any, a: number) => (a !== g ? x : { ...x, articulos: x.articulos.map((y: any, b: number) => (b !== i ? y : { ...y, cantidad })) })) });
  const validos = (g: any) => g.articulos.filter((a: any) => a.cantidad > 0);
  const total = (g: any) => validos(g).reduce((s: number, a: any) => s + a.cantidad * a.precioUnit, 0);

  const crear = async (g: any) => {
    if (!(await confirmar(`¿Crear el pedido a ${g.proveedor} con ${validos(g).length} producto(s)?`))) return;
    setOcupado(true);
    try {
      const r = await api("/api/compras/pedidos", "POST", { proveedor: g.proveedor, articulos: validos(g), total: total(g), descuento: 0 });
      setCreados((c) => ({ ...c, [g.id_proveedor]: r.pedido_id }));
      notificar(`Pedido N.º ${r.pedido_id} creado.`);
    } catch (e) { notificar((e as Error).message, true); } finally { setOcupado(false); }
  };
  const whatsapp = (g: any) => {
    const n = String(g.telefono).replace(/\D/g, "");
    const texto = `Hola, necesitamos el siguiente pedido:\n` + validos(g).map((a: any) => `• ${a.cantidad} x ${a.nombre}`).join("\n") + "\nGracias.";
    window.open(`https://wa.me/${n.length === 8 ? "591" + n : n}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  };

  return (
    <Pagina>
      <h2>Pedido sugerido</h2>
      <form style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); void cargar(dias); }}>
        <span>Comprar para</span>
        <input type="number" min={1} max={180} value={dias} onChange={(e) => setDias(e.target.value)} style={{ ...input, width: 90 }} />
        <span>días, según las ventas de los últimos 30.</span>
        <button style={btn("#0d6efd")} disabled={ocupado}>Calcular</button>
      </form>
      {d && !d.grupos.length && <p>No hay nada que pedir con ese horizonte.</p>}
      {d?.grupos.map((g: any, gi: number) => (
        <section key={g.id_proveedor} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <b>{g.proveedor}</b>
            <span>Total estimado: <b>Bs {total(g).toFixed(2)}</b></span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Producto", "Stock", "Vendido 30 d", "Alcanza para", "Pedir", "Costo"].map((t) => <th key={t} style={th}>{t}</th>)}</tr></thead>
              <tbody>
                {g.articulos.map((a: any, i: number) => (
                  <tr key={a.id}>
                    <td style={td}>{a.nombre}</td><td style={td}>{a.stock}</td><td style={td}>{a.vendido}</td>
                    <td style={{ ...td, color: a.dias_restantes !== null && a.dias_restantes < 5 ? "#c62828" : undefined }}>{a.dias_restantes === null ? "sin ventas" : `${a.dias_restantes} días`}</td>
                    <td style={td}><input type="number" min={0} value={a.cantidad} onChange={(e) => cambiar(gi, i, Math.max(0, Math.trunc(Number(e.target.value))))} style={{ ...input, width: 90 }} /></td>
                    <td style={td}>{(a.cantidad * a.precioUnit).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            {d.puede_crear && g.id_proveedor > 0 && <button style={btn("#2e7d32")} disabled={ocupado || !!creados[g.id_proveedor] || !validos(g).length} onClick={() => crear(g)}>{creados[g.id_proveedor] ? `Pedido N.º ${creados[g.id_proveedor]} creado` : "Crear pedido"}</button>}
            {g.id_proveedor > 0 && <button style={btn("#25d366")} disabled={!validos(g).length} onClick={() => whatsapp(g)}>Enviar por WhatsApp</button>}
          </div>
        </section>
      ))}
    </Pagina>
  );
}
