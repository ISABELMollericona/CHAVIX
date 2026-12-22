import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { licenciaActiva } from "@/lib/licencia";
import PanelLicencia from "./PanelLicencia";

export const metadata: Metadata = { title: "Licencia del equipo" };

export default async function LicenciaPage() {
  await connection(); // las variables se leen al atender, no al compilar
  if (!licenciaActiva()) redirect("/login");
  return <PanelLicencia />;
}
