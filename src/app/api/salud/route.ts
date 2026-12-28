/** GET /api/salud — comprobación de conexión con el servidor. Pública (ver src/proxy.ts) y sin base de datos. */
export function GET() {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
