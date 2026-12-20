# SIAT — traspaso (módulo 5)

## Hecho en esta pasada
1. **Paquetes y solucionador** (`src/lib/siat/paquetes.ts`, `solucionador.ts`) conectados a `/api/cron/siat-enviar-paquetes` y `/api/cron/siat-solucionador` (`src/lib/cron/tareas.ts`). El solucionador aplica reparaciones locales (paquetes atascados, facturas en paquete muerto, filas SIAT huérfanas/duplicadas, facturas desincronizadas, eventos zombie) y con envío valida paquetes ya recibidos y registra ventanas pendientes. `maxDuration` 300.
2. **ModoEmisionService** → `src/lib/siat/modo-emision.ts` (estado en `configuraciones`, claves `siat_modo_*` como el original; fechas en ISO UTC). `emitirFactura` lo usa: al fallar la conexión entra FUERA DE LÍNEA congelando el CUFD; mientras dure, emite en contingencia sin llamar al SIAT y reintenta cada 15 min (siempre tras 2 h). El cron `siat-verificar-comunicacion` registra ventanas pendientes, verifica, vuelve EN LÍNEA y **registra el evento significativo** (`eventos.ts: registrarVentanaCerrada` / `registrarVentanasPendientes`, con CUFD nuevo en el sobre).
3. **Esquema**: `facturas.sucursal_id`, `detalle_factura.numero_lote`, `detalle_factura.fecha_vencimiento` (src/db/schema/siat.ts). Aplicar a Neon con `npx drizzle-kit push` (no hay migraciones versionadas en el repo).
4. **Impresión**: `/factura/imprimir/[id]?formato=thermal|letter&autoprint=1`, `/factura/imprimir-plano/[id]`, `/factura/[id]/imprimir-plano`, `/api/facturas/[id]/pdf`; "Son: …" en letras (`src/lib/siat/letras.ts`, port exacto de NumeroEnLetras) también en el ticket ESC/POS (`lib/reportes/escpos.ts`, usado por `/api/imprimir/directo/[id]`).
5. **PDF ticket / correo**: `src/lib/siat/ticket-pdf.ts` (`generarTicketPdf`, `adjuntosCorreo`) con `pdf-lib` + `qrcode` (nuevas dependencias). `correo-documento.ts: enviarCorreoDocumento(idFactura, evento)` envía PDF (+XML) al `clientes.correo`; se llama tras emisión OK y tras anular/revertir (mejor esfuerzo, nunca lanza; requiere SMTP_*).

## Pendiente / diferencias conocidas
- La vista carta es una versión simplificada de `letter.blade.php` (mismos datos fiscales, QR, leyendas, totales; distinto diseño). El ticket HTML no replica el CSS completo del Blade ni logo.
- El PDF es dibujado con pdf-lib (Helvetica, caracteres fuera de WinAnsi → `?`); no es idéntico al DomPDF.
- **Solucionador no portado**: chequeos de CAFC/rangos, punto de venta/sector incorrecto, datos de cliente faltantes, CUIS/CUFD/token por vencer, cooldown de eventos, Modo Inspección y el modo interactivo/“resolver manual”. Tampoco hay candado anti-solape (Vercel puede solapar crons).
- `ModoEmision`: umbral de 3 fallos del original no se aplica en `emitirFactura` (un timeout de recepción entra directo a contingencia; `registrarFalloComunicacion` queda disponible). No hay UI de estado ni botón para forzar contingencia/volver en línea.
- Sin pruebas contra el SIAT real (sin token). CUF y XML sectores 1/35 verificados contra PHP; 24/47 sin comparar. Tar de paquetes sin probar contra el SIN.
- UI: solo el panel `/siat`; faltan dashboard/solucionador/masiva detallados, inspector, homologación de productos y notificaciones.
- Notas C/D: ajustan stock; falta asiento contable (módulo 6).
- Env: `SIN_API_KEY|SIAT_TOKEN`, `SIN_NIT`, `SIN_CODIGO_SISTEMA`, `SIN_AMBIENTE`, `SIN_MODALIDAD`, `SIN_URL_*`, `SIAT_CAFC_*`, `SMTP_*`, `CRON_SECRET`.
