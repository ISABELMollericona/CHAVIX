"use client";
import { useEffect } from "react";
import { iniciarVista, type ScriptDef } from "./boot";

export default function LegacyScripts({ id, scripts, shell = true }: { id: string; scripts: ScriptDef[]; shell?: boolean }) {
  useEffect(() => { void iniciarVista(id, scripts, shell); }, [id, scripts, shell]);
  return null;
}
