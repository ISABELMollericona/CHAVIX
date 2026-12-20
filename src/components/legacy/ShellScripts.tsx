"use client";
import { useEffect } from "react";
import { iniciarShell } from "./boot";

export default function ShellScripts() {
  useEffect(() => { void iniciarShell(); }, []);
  return null;
}
