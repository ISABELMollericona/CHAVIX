import { Suspense } from "react";
import { redirect } from "next/navigation";
import { sinUsuarios } from "@/lib/nucleo/primer-usuario";
import VistaLegacy from "@/components/legacy/VistaLegacy";
import login from "@/legacy/nucleo/login";

async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (await sinUsuarios()) redirect("/primer-usuario"); // instalación recién creada
  const ctx = { P: () => false, MULTI: false, SUC: () => false, flags: { error: !!error, never: false }, reemplazos: { __ERROR__: error ?? "" } };
  return <VistaLegacy id="login" vista={login} ctx={ctx} shell={false} />;
}

export default function LoginPage(props: { searchParams: Promise<{ error?: string }> }) {
  return <Suspense fallback={null}><Login {...props} /></Suspense>;
}
