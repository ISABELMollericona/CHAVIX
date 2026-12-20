import fs from "fs";
let r = fs.readFileSync("src/app/api/sucursales/route.ts", "utf8");
const m1 = r.match(/export async function modoAcceso\(\) \{[\s\S]*?\n\}\n/)[0];
const m2 = r.match(/const TIPOS = [\s\S]*?export async function validarSucursal[\s\S]*?\n\}\n/)[0];
r = r.replace(m1, "").replace(m2, "");
r = r.replace('import { CFG_MODO_ACCESO, multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";',
  'import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";\nimport { modoAcceso, validarSucursal } from "@/lib/nucleo/sucursales";');
r = r.replace("import { sucursales, sucursalUsuario, configuraciones } from", "import { sucursales, sucursalUsuario } from");
r = r.replace('import { filled, leerJson, validacion } from "@/lib/nucleo/http";', 'import { leerJson, validacion } from "@/lib/nucleo/http";');
fs.writeFileSync("src/app/api/sucursales/route.ts", r);
const lib = 'import { eq } from "drizzle-orm";\nimport { db } from "@/db";\nimport { sucursales, configuraciones } from "@/db/schema";\nimport { filled } from "./http";\nimport { CFG_MODO_ACCESO } from "./sucursales-modo";\n\n' + m1 + "\n" + m2;
fs.writeFileSync("src/lib/nucleo/sucursales.ts", lib);
for (const f of ["activa/route.ts", "[sucursal]/route.ts", "modo-acceso/route.ts"]) {
  const p = "src/app/api/sucursales/" + f;
  let s = fs.readFileSync(p, "utf8");
  s = s.replace(/from "\.\.\/route";/, 'from "@/lib/nucleo/sucursales";');
  fs.writeFileSync(p, s);
}
