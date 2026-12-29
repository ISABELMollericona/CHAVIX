import ErrorConMenu from "@/components/comunes/ErrorConMenu";
// Equivale a las vistas errors/{401..503}.blade.php: /error/403, /error/419, etc.
export default async function Page({ params, searchParams }: { params: Promise<{ codigo: string }>; searchParams: Promise<{ mensaje?: string }> }) {
  const { codigo } = await params;
  const { mensaje } = await searchParams;
  const n = Number(codigo);
  return <ErrorConMenu codigo={Number.isInteger(n) && n >= 400 && n < 600 ? n : 500} mensaje={mensaje?.slice(0, 300)} />;
}
