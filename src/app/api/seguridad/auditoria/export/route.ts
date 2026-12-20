import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { auditoriaCompleta } from "@/lib/nucleo/seguridad";

export async function GET(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  if ((new URL(req.url).searchParams.get("formato") ?? "json") !== "json") return NextResponse.json({ error: "Formato no soportado" }, { status: 400 });
  return new NextResponse(JSON.stringify(await auditoriaCompleta(), null, 4), { headers: { "Content-Type": "application/json" } });
}
