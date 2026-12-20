import Link from "next/link";

const ENLACES = [["flujo-caja", "Flujo de caja", "fa-chart-line"], ["cobros-ingresos", "Cobros e ingresos", "fa-hand-holding-usd"], ["pagos-compras", "Pagos y compras", "fa-file-invoice-dollar"],
  ["caja-chica", "Caja chica", "fa-wallet"], ["conciliacion-bancaria", "Conciliación bancaria", "fa-balance-scale"], ["plan-cuentas", "Plan de cuentas", "fa-sitemap"],
  ["libro-diario", "Libro diario", "fa-book"], ["libro-mayor", "Libro mayor y balances", "fa-book-open"], ["impuestos", "Impuestos", "fa-percent"]];

export default function Page() {
  return (
    <div className="fz-page"><div className="fz-head"><h2>Finanzas y contabilidad</h2></div>
      <div className="fz-kpis">{ENLACES.map(([h, t, i]) => <Link key={h} href={`/finanzas/${h}`} className="fz-kpi" style={{ textDecoration: "none", color: "inherit" }}><div className="t"><i className={"fas " + i} /></div><div className="v" style={{ fontSize: "1.05rem" }}>{t}</div></Link>)}</div></div>
  );
}
