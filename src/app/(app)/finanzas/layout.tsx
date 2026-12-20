import "./finanzas.css";

export default function FinanzasLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fz">
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />
      {children}
    </div>
  );
}
