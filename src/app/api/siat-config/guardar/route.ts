import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { NextResponse } from "next/server";
export async function POST() {
  return NextResponse.json({ success: false, message: "Las credenciales SIAT (token, NIT, código de sistema, ambiente) se definen como variables de entorno en Vercel; no se guardan en la base de datos." }, { status: 410 });
}
