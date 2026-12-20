import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { auditoriaCompleta } from "@/lib/nucleo/seguridad";

export async function GET() {
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  return NextResponse.json(await auditoriaCompleta());
}
