"use client";
import BotonesExportar from "@/components/comunes/BotonesExportar";
import { useCallback, useEffect, useState } from "react";
import { api, confirmar, notificar, Pagina } from "../../inventario/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const CSS = `
.ps{display:flex;flex-direction:column;gap:14px;min-width:0}
.ps h2{margin:0;font-size:1.5rem;color:#1a2836}
.ps-barra{display:flex;flex-wrap:wrap;gap:12px;align-items:center;background:#fff;border:1px solid #d7e1e3;border-radius:12px;padding:12px 14px}
.ps-barra input[type=number]{width:84px;padding:8px;border:1px solid #b8c6c9;border-radius:8px;font-size:1rem;text-align:center}
.ps-barra input[type=search]{flex:1 1 220px;min-width:0;padding:9px 12px;border:1px solid #b8c6c9;border-radius:8px;font-size:1rem}
.ps button{border:0;border-radius:8px;padding:10px 18px;min-height:42px;font-weight:600;cursor:pointer;color:#fff;background:var(--primary,#1a7f8e)}
.ps button:disabled{opacity:.5;cursor:default}
.ps button.ps-ok{background:#2e7d32}.ps button.ps-wa{background:#1faa53}
.ps-resumen{display:grid;flex:none;align-items:start;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.ps-dato{background:#fff;border:1px solid #d7e1e3;border-left:5px solid var(--primary,#1a7f8e);border-radius:12px;padding:10px 14px}
.ps-dato span{display:block;font-size:.8rem;color:#5b6b7a}.ps-dato b{font-size:1.35rem;color:#1a2836}
.ps-dato.rojo{border-left-color:#c62828}.ps-dato.rojo b{color:#c62828}
.ps-lista{display:flex;flex-direction:column;gap:14px;min-width:0}
.ps-prov{flex:none;background:#fff;border:1px solid #c9d8da;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(26,40,54,.06)}
.ps-cab{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;padding:11px 14px;background:var(--primary,#1a7f8e);color:#fff}
.ps-cab b{font-size:1.05rem}
.ps-tabla{max-height:55vh;overflow:auto}
.ps table{width:100%;border-collapse:collapse}
.ps th{position:sticky;top:0;background:#e6f1f2;color:#1a2836;font-size:.78rem;text-transform:uppercase;text-align:right;padding:9px 12px;border-bottom:2px solid #b9cdd0;white-space:nowrap}
.ps td{padding:8px 12px;border-bottom:1px solid #d3dfe1;text-align:right;font-variant-numeric:tabular-nums}
.ps th:first-child,.ps td:first-child{text-align:left}
.ps tbody tr:nth-child(even){background:#f4f9f9}
.ps-pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.8rem;font-weight:600;background:#eceff1;color:#546e7a;white-space:nowrap}
.ps-pill.urge{background:#fdecea;color:#c62828}.ps-pill.pronto{background:#fff4e0;color:#b26a00}
.ps-paso{display:inline-flex;align-items:center;gap:4px}
.ps .ps-paso button{min-height:38px;width:38px;padding:0;font-size:1.2rem;background:#e6f1f2;color:#1a2836}
.ps-paso input{width:72px;height:38px;border:1px solid #b8c6c9;border-radius:8px;text-align:center;font-size:1rem}
.ps-pie{display:flex;gap:10px;flex-wrap:wrap;padding:12px 14px;border-top:1px solid #d3dfe1;background:#fafcfc}
@media(max-width:767.98px){
.ps-tabla{max-height:65vh}
.ps thead{display:none}
.ps table,.ps tbody{display:block}
.ps tbody tr{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;padding:12px;border-bottom:2px solid #c9d8da}
.ps tbody td{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0;border:0}
.ps tbody td::before{content:attr(data-t);font-size:.75rem;color:#5b6b7a}
.ps tbody td:first-child{grid-column:1/-1;font-weight:700;justify-content:flex-start}
.ps tbody td:first-child::before{content:none}
.ps-resumen{grid-template-columns:1fr 1fr;grid-auto-rows:max-content}.ps-dato{height:auto!important;min-height:0!important;padding:8px 10px}.ps-dato b{font-size:1.15rem}
.ps tbody td.ps-pedir{grid-column:1/-1}
.ps-pie button{flex:1 1 100%}
}
`;
const bs = (n: number) => `Bs ${n.toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Page() {
  const [dias, setDias] = useState("15");
  const [q, setQ] = useState("");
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
    setD({ ...d, grupos: d.grupos.map((x: any, a: number) => (a !== g ? x : { ...x, articulos: x.articulos.map((y: any, b: number) => (b !== i ? y : { ...y, cantidad: Math.max(0, Math.trunc(cantidad) || 0) })) })) });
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

  const grupos: any[] = d?.grupos ?? [];
  const todos = grupos.flatMap((g) => g.articulos);
  const texto = q.trim().toLowerCase();

  return (
    <Pagina>
      <style>{CSS}</style>
      <div className="ps">
        <h2>Pedido sugerido</h2>
        <form className="ps-barra" onSubmit={(e) => { e.preventDefault(); void cargar(dias); }}>
          <span>Comprar para</span>
          <input type="number" min={1} max={180} value={dias} onChange={(e) => setDias(e.target.value)} aria-label="Días" />
          <span>días</span>
          <button disabled={ocupado}>{ocupado ? "Calculando…" : "Calcular"}</button>
          <input type="search" placeholder="Buscar producto o proveedor…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        {grupos.length > 0 && (
          <div className="ps-resumen">
            <div className="ps-dato"><span>Productos por pedir</span><b>{todos.filter((a) => a.cantidad > 0).length}</b></div>
            <div className="ps-dato rojo"><span>Urgentes (menos de 5 días)</span><b>{todos.filter((a) => a.dias_restantes !== null && a.dias_restantes < 5).length}</b></div>
            <div className="ps-dato"><span>Proveedores</span><b>{grupos.length}</b></div>
            <div className="ps-dato"><span>Total estimado</span><b>{bs(grupos.reduce((s, g) => s + total(g), 0))}</b></div>
          </div>
        )}
        {grupos.length > 0 && <BotonesExportar datos={() => ({ titulo: "Pedido sugerido", resumen: { "Comprar para (días)": dias, "Total estimado": bs(grupos.reduce((s, g) => s + total(g), 0)) },
          cabeceras: ["Proveedor", "Producto", "Stock", "Vendido 30 días", "Alcanza para", "Pedir", "Costo"],
          filas: grupos.flatMap((g: any) => g.articulos.filter((a: any) => !texto || String(g.proveedor).toLowerCase().includes(texto) || String(a.nombre).toLowerCase().includes(texto)).map((a: any) => [g.proveedor, a.nombre, a.stock, a.vendido, a.dias_restantes === null ? "Sin ventas" : `${a.dias_restantes} días`, a.cantidad, (a.cantidad * a.precioUnit).toFixed(2)])) })} />}
        {d && !grupos.length && <p>No hay nada que pedir para esos días.</p>}
        <div className="ps-lista" data-ajustar>
        {grupos.map((g: any, gi: number) => {
          const delProveedor = String(g.proveedor).toLowerCase().includes(texto);
          const filas = g.articulos.map((a: any, i: number) => ({ a, i })).filter(({ a }: any) => !texto || delProveedor || String(a.nombre).toLowerCase().includes(texto));
          if (!filas.length) return null;
          return (
            <section key={g.id_proveedor} className="ps-prov">
              <div className="ps-cab"><b>{g.proveedor}</b><span>Total estimado: <b>{bs(total(g))}</b></span></div>
              <div className="ps-tabla">
                <table>
                  <thead><tr>{["Producto", "Stock", "Vendido 30 días", "Alcanza para", "Pedir", "Costo"].map((t) => <th key={t}>{t}</th>)}</tr></thead>
                  <tbody>
                    {filas.map(({ a, i }: any) => (
                      <tr key={a.id}>
                        <td>{a.nombre}</td>
                        <td data-t="Stock">{a.stock}</td>
                        <td data-t="Vendido 30 días">{a.vendido}</td>
                        <td data-t="Alcanza para"><span className={`ps-pill${a.dias_restantes === null ? "" : a.dias_restantes < 5 ? " urge" : a.dias_restantes < 10 ? " pronto" : ""}`}>{a.dias_restantes === null ? "Sin ventas" : `${a.dias_restantes} días`}</span></td>
                        <td data-t="Pedir" className="ps-pedir">
                          <span className="ps-paso">
                            <button type="button" aria-label="Menos" onClick={() => cambiar(gi, i, a.cantidad - 1)}>−</button>
                            <input type="number" min={0} aria-label={`Cantidad de ${a.nombre}`} value={a.cantidad} onFocus={(e) => e.target.select()} onChange={(e) => cambiar(gi, i, Number(e.target.value))} />
                            <button type="button" aria-label="Más" onClick={() => cambiar(gi, i, a.cantidad + 1)}>+</button>
                          </span>
                        </td>
                        <td data-t="Costo">{bs(a.cantidad * a.precioUnit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {g.id_proveedor > 0 && (
                <div className="ps-pie">
                  {d.puede_crear && <button type="button" className="ps-ok" disabled={ocupado || !!creados[g.id_proveedor] || !validos(g).length} onClick={() => crear(g)}>{creados[g.id_proveedor] ? `Pedido N.º ${creados[g.id_proveedor]} creado` : "Crear pedido"}</button>}
                  <button type="button" className="ps-wa" disabled={!validos(g).length} onClick={() => whatsapp(g)}>Enviar por WhatsApp</button>
                </div>
              )}
            </section>
          );
        })}
        </div>
      </div>
    </Pagina>
  );
}
