import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { sinUsuarios } from "@/lib/nucleo/primer-usuario";

export const metadata = { title: "Crear el primer usuario" };

const CSS = `body{margin:0}
.pu{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:16px;background:#0b2545;font-family:Arial,sans-serif}
.pu form{width:100%;max-width:380px;background:#fff;color:#0f172a;border-radius:14px;padding:24px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}
.pu h1{font-size:20px;margin:0}
.pu p{margin:0;font-size:14px}
.pu label{display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:700}
.pu input{min-height:44px;padding:8px 12px;border:2px solid #94a3b8;border-radius:8px;font-size:16px;font-weight:400;box-sizing:border-box;width:100%}
.pu button{min-height:46px;border:0;border-radius:8px;background:#1d4ed8;color:#fff;font-size:15px;font-weight:700;cursor:pointer}
.pu .mal{border:1px solid #dc2626;background:#fee2e2;border-radius:8px;padding:10px}`;

async function Formulario({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  if (!(await sinUsuarios())) redirect("/login");
  const { error } = await searchParams;
  return (
    <main className="pu">
      <style>{CSS}</style>
      <form method="POST" action="/api/primer-usuario">
        <h1>Crea tu usuario administrador</h1>
        <p>El sistema está recién instalado. Con este correo y contraseña vas a entrar.</p>
        {error && <p className="mal" role="alert">{error}</p>}
        <label>Tu nombre<input name="nombre" required maxLength={100} autoComplete="name" /></label>
        <label>Correo<input name="email" type="email" required maxLength={100} autoComplete="email" /></label>
        <label>Contraseña (8 o más)<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>Repite la contraseña<input name="repetir" type="password" required minLength={8} autoComplete="new-password" /></label>
        <button type="submit">Crear y continuar</button>
      </form>
    </main>
  );
}

export default function PrimerUsuarioPage(props: { searchParams: Promise<{ error?: string }> }) {
  return <Suspense fallback={null}><Formulario {...props} /></Suspense>;
}
