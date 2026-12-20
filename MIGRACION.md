# Migración CHAVIX (Laravel/Blade + MySQL) -> Next.js + Neon (Postgres) en Vercel

Origen: C:\Users\MOLLERICONA\Downloads\CHAVIX\sistemfacturation
Stack destino: Next.js App Router, Drizzle ORM, @neondatabase/serverless, jose (sesión JWT), zod.

## Reglas para cada módulo
1. Tablas: leer migraciones y modelos de Laravel, definir en src/db/schema/<modulo>.ts, re-exportar en src/db/schema.ts.
2. API: replicar rutas de routes/web.php en src/app/api/<modulo>/route.ts con la misma lógica del controlador.
3. UI: replicar vistas Blade (resources/views/<modulo>) en src/app/(app)/<modulo>/ con idéntico aspecto y campos.
4. Auditoría: toda escritura llama registrarAuditoria() de src/lib/audit.ts.
5. Permisos: mismo esquema roles/permisos/modulos que el original.

## Módulos (una sesión por módulo)
1. Núcleo: auth, usuarios, roles, permisos, módulos, sucursales, configuraciones, auditoría
2. Catálogos e inventario: productos, categorías, marcas, laboratorios, unidades, lotes, stock, movimientos, traspasos, alertas, ABC, reorden
3. Compras y proveedores
4. Ventas, clientes, cotizaciones, devoluciones, caja y arqueo
5. SIAT facturación: CUIS/CUFD, facturas, eventos, contingencias, notas crédito/débito, paquetes, anulaciones
6. Finanzas y contabilidad: cuentas por cobrar/pagar, flujo de caja, conciliación, libro diario, impuestos
7. Reportes (ventas, inventario, avanzados) y panel/dashboard
