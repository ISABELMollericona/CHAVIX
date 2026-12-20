import PrintDocument from "@/components/comunes/PrintDocument";
import { datosEmpresa } from "@/lib/comunes/empresa";
import { offsetTicketMm } from "@/components/comunes/TicketAlineacion";

// Vista de impresión genérica (carta / ticket). Los módulos pueden abrirla con ?formato=thermal&autoprint=1
// o importar <PrintDocument/> con sus propios datos. Aquí solo se muestra el marco de ejemplo con los datos del negocio.
export default async function Page({ searchParams }: { searchParams: Promise<{ formato?: string; autoprint?: string; titulo?: string }> }) {
  const sp = await searchParams;
  const termico = sp.formato === "thermal";
  return <PrintDocument empresa={await datosEmpresa()} termico={termico} autoprint={sp.autoprint === "1"} documentType={(sp.titulo ?? "DOCUMENTO").slice(0, 60)}
    offsetMm={termico ? await offsetTicketMm() : 0} />;
}
