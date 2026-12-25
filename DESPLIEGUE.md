# Despliegue en Vercel + Neon

1. **Neon**: crea el proyecto y copia la cadena de conexión (con pooling) a `DATABASE_URL`.
2. **Tablas**: `npx drizzle-kit push`
3. **Datos iniciales**: `node --env-file=.env.local scripts/nucleo/seed.mjs` y `npx tsx scripts/seed-plan-cuentas.ts`
4. **Datos existentes** (opcional): define `MYSQL_URL` y ejecuta primero
   `node --env-file=.env.local scripts/migrar-datos.mjs --simular`, luego sin `--simular`
   (nunca vacía las tablas: solo inserta lo que falta; `--solo=productos,clientes` limita).
   Revisa la lista final de tablas de MySQL sin equivalente en Neon.
5. **Vercel**: importa el repositorio con carpeta raíz `chavix-web` y carga las variables de `.env.example`.
   `CRON_SECRET` es obligatorio para los crons. El plan Hobby solo admite crons diarios:
   los de 5/10/30 min requieren Pro o un scheduler externo (ver `CRON.md`).
6. **Después**: cambia la contraseña del admin y deja `RUTAS_DIAGNOSTICO=false`.
