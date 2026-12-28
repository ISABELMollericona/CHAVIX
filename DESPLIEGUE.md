# Despliegue en Vercel + Neon

1. **Neon + Vercel**: importa el repositorio con carpeta raíz `chavix-web` y conecta la base de Neon
   (variable `DATABASE_URL`, cadena con pooling). Es lo único obligatorio.
2. **Publicar**: al compilar en producción, `scripts/preparar-base.mjs` crea las tablas si la base está vacía,
   carga permisos y plan de cuentas y aplica las migraciones. No borra datos. No hay que ejecutar comandos.
3. **Primer ingreso** (instalación nueva): el sistema pide crear el usuario administrador. Hazlo enseguida,
   porque quien abra la dirección primero es quien lo crea.
4. **Datos de un sistema anterior** (opcional, solo si vienes de Laravel/MySQL): `scripts/migrar-datos.mjs`.
5. **Opcionales**: `CRON_SECRET` para las tareas automáticas de `vercel.json` (ver `CRON.md`), correo, SIAT y
   las demás de `.env.example`. Si defines `AUTH_SECRET` se usa; si no, se deriva de la base.
6. Deja `RUTAS_DIAGNOSTICO=false`.
7. **Guía del programador** (solo el dueño): carga `PROGRAMADOR_USUARIO` y `PROGRAMADOR_CLAVE` en Vercel.
   Los cambios de la base se anotan en `src/migraciones/index.ts` y se aplican desde `/programador`.
   No uses `drizzle-kit push` sobre una base que ya tiene datos.
