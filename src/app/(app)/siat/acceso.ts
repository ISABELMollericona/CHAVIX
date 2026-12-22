/** Abre la ventana del código de acceso avanzado (public/js/chavix-acceso-avanzado.js) y devuelve true si se validó. */
export async function pedirCodigo(): Promise<boolean> {
  const w = window as unknown as { AccesoAvanzado?: { asegurar(): Promise<boolean> } };
  if (!w.AccesoAvanzado) {
    await new Promise<void>((ok, mal) => {
      const s = document.createElement("script");
      s.src = "/js/chavix-acceso-avanzado.js"; s.onload = () => ok(); s.onerror = () => mal(new Error("No se pudo cargar la ventana del código."));
      document.body.appendChild(s);
    });
  }
  return w.AccesoAvanzado!.asegurar();
}
