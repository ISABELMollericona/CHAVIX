import { con } from "@/lib/ventas/api";
// Modo una sola sucursal: no se expone lista (igual que el original).
export const GET = con(null, "ver", async () => []);
