import { notFound } from "next/navigation";
import { duenoActual, tienePase } from "@/lib/programador/acceso";
import Panel from "./Panel";

export const metadata = { title: "Guía del programador" };

export default async function ProgramadorPage() {
  const u = await duenoActual();
  if (!u) notFound();
  // Sin la clave solo se muestra el candado: la guía y las migraciones no llegan al navegador.
  const abierto = await tienePase(u.id);
  return <Panel abierto={abierto}>{abierto ? <Guia /> : null}</Panel>;
}

function Guia() {
  return (
    <>
      <section className="pg-caja">
        <h2>Cómo está armado</h2>
        <ul>
          <li><b>Pantallas y servidor:</b> Next.js. Las pantallas están en <code>src/app/(app)</code> y lo que hace el servidor en <code>src/app/api</code>.</li>
          <li><b>Pantallas heredadas</b> (varias del menú): <code>src/legacy</code> y <code>public/legacy</code>.</li>
          <li><b>Base de datos:</b> Neon (PostgreSQL). Las tablas se describen en <code>src/db/schema</code> con Drizzle.</li>
          <li><b>Publicado en:</b> Vercel. Las tareas automáticas están en <code>vercel.json</code>.</li>
          <li><b>Más detalle:</b> <code>AGENTS.md</code>, <code>MIGRACION.md</code> y <code>DESPLIEGUE.md</code>.</li>
        </ul>
      </section>
      <section className="pg-caja">
        <h2>Cómo probar sin tocar los datos reales</h2>
        <p>Desde la carpeta <code>chavix-web</code>, arranca contra la base de pruebas:</p>
        <pre>node ../pruebas/entorno.mjs npx next dev -p 3005</pre>
        <p>Luego abre <code>http://localhost:3005</code>. El usuario de pruebas está en <code>../pruebas/credenciales-prueba.env</code>.
          Arriba, en Migraciones, el nombre de la base debe decir <b>chavix_pruebas</b>.</p>
      </section>
      <section className="pg-caja">
        <h2>Cómo crear un cambio en la base (migración)</h2>
        <ol>
          <li>Cambia la tabla en <code>src/db/schema</code>.</li>
          <li>Abre <code>src/migraciones/index.ts</code> y agrega un bloque al final, con un número nuevo y la orden SQL.</li>
          <li>Usa <code>IF NOT EXISTS</code> cuando se pueda. No se permiten DROP, TRUNCATE ni DELETE.</li>
          <li>Al publicar se aplica sola. También puedes aplicarla con el botón de arriba.</li>
          <li>Nunca cambies una migración ya aplicada: crea otra.</li>
        </ol>
        <p>No cambies <code>src/db/base/base.sql</code> (es la base inicial) ni uses <code>drizzle-kit push</code> sobre la base real: puede borrar datos.</p>
      </section>
      <section className="pg-caja">
        <h2>Cómo publicar</h2>
        <ol>
          <li>En Vercel, conecta la base de Neon (variable <code>DATABASE_URL</code>). No hace falta ejecutar ningún comando.</li>
          <li>Al publicar en producción, el sistema crea las tablas si la base está vacía y aplica las migraciones pendientes.</li>
          <li>La primera vez que abras un sistema nuevo te pedirá crear tu usuario administrador: hazlo enseguida.</li>
        </ol>
      </section>
    </>
  );
}
