# API móvil — equivalencias y pendientes

Todas las rutas viven en `src/app/api/movil/[...ruta]/route.ts` (un solo despachador) y la tabla de endpoints está en
`src/lib/movil/rutas.ts`. Las URL, métodos, cuerpos y respuestas replican `routes/api-movil.php` y los controladores
`MovilApiController`, `MovilSeguridadController`, `MovilSiatController`. `src/proxy.ts` deja pasar `/api/movil/*`
(se autentica con su propio token Bearer).

## Autenticación (igual que el original)
- `POST /login` → token aleatorio de 64 caracteres; se guarda `sha256(token)` en `movil_tokens` (30 días). Antes era Cache de Laravel.
- Límite de login 5 intentos/60 s por usuario+IP (`movil_limites`), licencia por dispositivo (`X-Device-Id`) y códigos de 6 dígitos por correo (`codigos_verificacion`).
- Permisos `permiso:a|b,accion` evaluados con `getPermisosDeUsuario` (admin pasa siempre; rol inactivo nunca).

## Tablas nuevas (src/db/schema/movil.ts) — ejecutar `npx drizzle-kit push`
`movil_tokens`, `movil_limites`, `dispositivos_moviles`.

## Variables de entorno
`LICENCIA_MOVIL=true` (exige activar dispositivos), `LICENCIA_MOVIL_MAX`, `LICENCIA_HMAC_SECRET`, `MOVIL_CODIGO_CORREO` (o `ACCESO_AVANZADO_CORREO`),
`MOVIL_CODIGO_VIGENCIA`, `MOVIL_BD_DESBLOQUEO`, SMTP (vía src/lib/mail/enviar.ts): `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `AUTH_SECRET`.

## Estado por endpoint
Leyenda: **Propio** = implementado en `src/lib/movil/handlers.ts`; **Puente** = reenvía a la ruta web migrada (misma lógica, sesión JWT sintetizada para el usuario del token, auditoría la hace esa ruta); **Pendiente** = responde 501 `MOVIL_PENDIENTE` hasta que exista el módulo.

| Endpoint | Estado |
|---|---|
| GET version, POST login/logout, GET me, panel, alertas | Propio |
| POST dispositivo/estado\|solicitar\|activar, GET dispositivo/mio, GET dispositivos, POST dispositivos/{id}/{accion} | Propio (auditado) |
| config/bd (estado, codigo, verificar, bloquear) | Propio. `probar`/`aplicar`/`revertir`: **no aplican** en Neon/Vercel (DATABASE_URL); responden 422 con mensaje |
| GET productos, productos/codigo/{c}, productos/{id}, productos/{id}/editar, clientes, facturas, facturas/{id}, catalogos, movimientos, inventario/lotes/{id}, siat/estado, notas/{id}, devoluciones/factura/{id} | Propio (solo lectura) |
| siat/acciones, acciones/codigo, acciones/verificar, acciones/bloquear | Propio (admin + código; desbloqueo en `movil_limites`) |
| POST productos, productos/{id}/actualizar, productos/{id}/estado | Puente → /api/productos, PUT /api/productos/{id}, /toggle-estado |
| POST inventario/ingreso, salida, descarte | Puente → /api/movimientos-inventario/ingreso, /salida, /api/descartes |
| POST catalogos/{marca,laboratorio,forma,categoria,subcategoria,unidad} | Puente → /api/catalogos/{tipo} |
| usuarios, usuarios/roles, usuarios/{id}/estado, roles, roles/{id}/permisos | Puente → /api/usuarios-roles/** |
| GET/POST devoluciones, devoluciones/{id}/autorizar\|rechazar | Puente → /api/devoluciones (mismo `listar`/`registrar` que DevolucionesController@index/store; el GET web pagina de a 50 y filtra por estado/fecha_inicio/fecha_fin, tal como el original) |
| caja/*, clientes/buscar\|buscar-por-ci\|verificar-nit-siat\|registrar, facturas/emitir\|pdf\|anular\|revertir, cotizaciones (listar/guardar/detalle) | Puente → /api/caja/*, /api/clientes/*, /api/facturas/*, /api/cotizacion/* |
| facturas/{id}/enviar-correo | Propio → `enviarCorreoDocumento` (src/lib/siat/correo-documento.ts) |
| finanzas/cobrar\|pagar (+pago), flujo (+ingreso/salida), caja-chica/* | Puente → /api/finanzas/cobros\|pagos\|flujo-caja\|caja-chica/* |
| contabilidad/* | Puente → /api/contabilidad/* |
| reportes/ventas, ventas/listado, inventario, caducidades | Puente → /api/reportes/{ventas/resumen,ventas/listado,inventario/resumen,inventario/caducidades} |
| siat/accion/* (guardia admin + código propia, luego puente), siat/contingencias/* | Puente → /api/siat/contingencias/* |
| notas (listar/guardar/anular/revertir), compras/*, proveedores/* | Puente → /api/notas-credito-debito/*, /api/compras/*, /api/proveedores* |
| **Aún pendientes (501)**: cotizaciones/{id}/imprimir, notas/{id}/imprimir, notas/factura/{id} | Sin ruta web equivalente (impresión / detalleFactura); implementar cuando existan |

Cuando un módulo publique su ruta web, basta cambiar `PEND(...)` por `puente: web("/api/...")` en `rutas.ts`.

## Otras notas
- `LicenciaMovilOnline` (validación en el servidor de licencias) no se migró: el control es solo local (equivale a `no_disponible`).
- Escalado de sucursal: `sucFiltro` replica `deSucursal` con multisucursal activo y sucursales asignadas.
- Paginación: `page` como en Laravel; respuesta `{ok,data,pagina,ultima}`.
- Los números decimales de listados crudos salen como los devuelve Postgres (cadenas), igual que MySQL/PDO en el original.
