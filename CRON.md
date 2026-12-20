# Tareas programadas y correos (Laravel → Vercel Cron)

Todos los endpoints viven en `src/app/api/cron/<nombre>/route.ts`, aceptan `GET` y exigen
`Authorization: Bearer $CRON_SECRET` (Vercel lo envía solo si existe la variable `CRON_SECRET`).
`vercel.json` contiene SOLO los crons compatibles con Hobby (1/día). Los de 5/10/30 min se disparan con scheduler externo (ver abajo). Lógica en `src/lib/cron/tareas.ts`; autenticación en `src/lib/cron/auth.ts`. Horarios en `vercel.json` (UTC; Bolivia = UTC-4).

## Equivalencias (routes/console.php → vercel.json)

| Original (Laravel) | Frecuencia original | Endpoint | Cron (UTC) | maxDuration | Estado |
|---|---|---|---|---|---|
| `siat:renovar-cufd --margen=60` | cada 30 min | `siat-renovar-cufd` | `*/30 * * * *` | 60 | Migrado (usa `renovarCufd`; congelado en contingencia) |
| `siat:sincronizar-catalogos --force` | diario 06:00 | `siat-sincronizar-catalogos` | `0 10 * * *` | 300 | Migrado (`sincronizarTodo`) |
| `siat:verificar-comunicacion` | cada 5 min | `siat-verificar-comunicacion` | `*/5 * * * *` | 60 | Migrado: `ModoEmision` (`lib/siat/modo-emision.ts`) — verifica, vuelve EN LÍNEA y registra el evento significativo |
| `siat:enviar-paquetes-pendientes` | cada 5 min | `siat-enviar-paquetes` | `*/5 * * * *` | 300 | Migrado (`enviarPaquete`, `lib/siat/paquetes.ts`) |
| `siat:solucionador --aplicar ...` | cada 10 min | `siat-solucionador` | `*/10 * * * *` | 60 | Migrado parcial (`lib/siat/solucionador.ts`; ver siat-handover.md) |
| `queue:work database` (cola de correos) | cada minuto | — (eliminado) | — | — | Innecesario: el original ya enviaba directo (`EnviarCorreoDocumento::enviarDirecto`); en serverless se envía en la propia petición con `src/lib/mail/enviar.ts` |
| `lotes:update-vencimientos` (manual en el original) | — | `lotes-vencimientos` | `0 8 * * *` | 60 | Migrado; programado diario (vencidos/agotados/stock) |
| Alertas de vencimiento (reporte de `lotes:update-vencimientos`) | — | `alertas-inventario` | `30 11 * * *` | 60 | Nuevo: correo a `ALERTAS_EMAIL` con lotes que vencen en 30 días |

### Límites del plan de Vercel
- **Hobby**: solo 1 ejecución diaria por cron y sin precisión horaria; los crons `*/5`, `*/10`, `*/30` **no caben** (el deploy falla). Solo cabrían `siat-sincronizar-catalogos`, `lotes-vencimientos` y `alertas-inventario`.
- **Pro**: mínimo 1 minuto, 40 crons; `maxDuration` hasta 300 s (usado en catálogos y paquetes).
- Alternativa en Hobby: disparar los endpoints frecuentes con un scheduler externo (GitHub Actions, cron-job.org) enviando el header `Authorization: Bearer <CRON_SECRET>`.
- Vercel no garantiza no solapar ejecuciones (`withoutOverlapping` del original): los candados deben ir en BD (pendiente en paquetes).

## Comandos Artisan sin cron
Eran utilidades manuales, no tareas programadas: `Diagnostico*`, `Test*`, `Probar*`, `Verify*`, `Siat*Etapa*`, `SiatCertificacion*`, `SiatPruebas*`, `Chavix*` (instalar/migrar/exportar), `Device*`, `Fix*`, `Habilitar*`, `Registrar*`, `Setup*`, `SiatAutoSync`, `SiatFullAuto`, `ReintentoFacturasSiat`, `SiatVerificarPaquetesTimeout`, `VerificarStocks`, `ReinicializarStockLote`, `SincronizarStockLotes`, etc. No se migran como endpoints; `SiatAutoSync` (CUIS/CUFD) queda cubierto por `siat-renovar-cufd` y `renovarCuis` de `lib/siat/credenciales.ts`; `SiatVerificarPaquetesTimeout` y `ReintentoFacturasSiat` deben incorporarse al servicio de paquetes del módulo SIAT.

## Correos (`app/Mail`, `resources/views/emails`, `Jobs/EnviarCorreoDocumento`)
- `src/lib/mail/plantillas.ts`: `plantillaDocumento(datos, evento)` cubre FacturaMail, NotaVentaMail, FacturaAnuladaMail y ReversionAnulacionMail (eventos `emision`, `emision_offline`, `anulacion`, `reversion`; “NV-” = nota de venta); `plantillaNotaCreditoDebito(nota, evento)` cubre NotaCreditoDebitoMail. Mismos asuntos y textos que Blade. Reciben datos planos: el módulo de ventas/SIAT carga la factura y los pasa.
- `src/lib/mail/enviar.ts`: `enviarCorreo({para, asunto, html, adjuntos})` con nodemailer/SMTP.
- Adjuntos: el XML (`{cuf}.xml`) lo pasa quien llama; el PDF (`TicketPdfService`) **no está migrado** (pendiente en ventas).
- El estado en caché del original (`correo_documento:*`, 30 min) no se replica: la función devuelve `{ok, error}` y quien llama lo registra/auditiza.

Variables de entorno: `CRON_SECRET`, `DATABASE_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `ALERTAS_EMAIL`, más las `SIN_*` del módulo SIAT.

## Pendiente / verificación
- `npm run build` aún falla por causas ajenas a este módulo (`/error/[codigo]` y rutas `/api/*` de otros módulos usan `cookies()` con `cacheComponents`); el typecheck de `src/lib/cron`, `src/lib/mail` y `src/app/api/cron` no reporta errores.
- Probar: `curl -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/lotes-vencimientos`.

## Plan Hobby: crons frecuentes con scheduler externo
`vercel.json` solo declara `siat-sincronizar-catalogos` (`0 10 * * *`), `lotes-vencimientos` (`0 8 * * *`) y `alertas-inventario` (`30 11 * * *`).
Los demás hay que llamarlos desde fuera (GitHub Actions `schedule`, cron-job.org, etc.) con el header de autorización:

| Endpoint | Frecuencia | Cron |
|---|---|---|
| `/api/cron/siat-renovar-cufd` | 30 min | `*/30 * * * *` |
| `/api/cron/siat-verificar-comunicacion` | 5 min | `*/5 * * * *` |
| `/api/cron/siat-enviar-paquetes` | 5 min | `*/5 * * * *` |
| `/api/cron/siat-solucionador` | 10 min | `*/10 * * * *` |

```
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<app>.vercel.app/api/cron/siat-renovar-cufd
```
En plan Pro basta con volver a añadir estas entradas a `crons` en `vercel.json`.

## API de correo (único camino: `src/lib/mail/enviar.ts`)
```ts
type Adjunto = { filename: string; content: string | Buffer; contentType?: string };
smtpConfigurado(): boolean
enviarCorreo(p: { para: string; asunto: string; html: string; adjuntos?: Adjunto[] }): Promise<{ ok: boolean; error?: string }>
```
Ejemplo: `enviarCorreo({ para, asunto, html, adjuntos: [{ filename: `${cuf}.xml`, content: xml, contentType: "application/xml" }, { filename: "ticket.pdf", content: pdfBuffer }] })`.
