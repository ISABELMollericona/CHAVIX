CREATE TABLE "auditoria_sistema" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_usuario" integer,
	"modulo" varchar(100),
	"tabla" varchar(100),
	"registro_id" varchar(64),
	"accion" varchar(50) NOT NULL,
	"valores_anteriores" jsonb,
	"valores_nuevos" jsonb,
	"ip_address" varchar(64),
	"user_agent" text,
	"fecha_accion" timestamp DEFAULT now() NOT NULL,
	"archivado" smallint DEFAULT 0 NOT NULL
);

CREATE TABLE "configuraciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"clave" varchar(100) NOT NULL,
	"valor" text,
	"tipo" varchar(30) DEFAULT 'texto' NOT NULL,
	"grupo" varchar(50) DEFAULT 'general' NOT NULL,
	"descripcion" varchar(500),
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "modulos" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"icono" varchar(50),
	"grupo" varchar(50),
	"orden" integer DEFAULT 0 NOT NULL,
	"estado" smallint DEFAULT 1 NOT NULL
);

CREATE TABLE "permisos" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_modulo" integer NOT NULL,
	"accion" varchar(30) NOT NULL,
	"estado" smallint DEFAULT 1 NOT NULL
);

CREATE TABLE "rol_permiso" (
	"id_rol" integer NOT NULL,
	"id_permiso" integer NOT NULL,
	"activo" smallint DEFAULT 1 NOT NULL,
	CONSTRAINT "rol_permiso_id_rol_id_permiso_pk" PRIMARY KEY("id_rol","id_permiso")
);

CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"descripcion" varchar(255),
	"estado" smallint DEFAULT 1 NOT NULL,
	"es_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "sucursal_usuario" (
	"usuario_id" integer NOT NULL,
	"sucursal_id" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"predeterminada" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "sucursal_usuario_usuario_id_sucursal_id_pk" PRIMARY KEY("usuario_id","sucursal_id")
);

CREATE TABLE "sucursales" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"tipo" varchar(10) DEFAULT 'SUCURSAL' NOT NULL,
	"codigo_sin" integer,
	"direccion" varchar(200),
	"telefono" varchar(30),
	"municipio" varchar(100),
	"estado" smallint DEFAULT 1 NOT NULL
);

CREATE TABLE "usuarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"apellidos" varchar(100),
	"ci" varchar(20),
	"username" varchar(80),
	"email" varchar(100) NOT NULL,
	"telefono" varchar(20),
	"password" varchar(255) NOT NULL,
	"id_rol" integer,
	"imagen" varchar(255),
	"estado" smallint DEFAULT 1 NOT NULL,
	"remember_token" varchar(100),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "acciones_terapeuticas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "alertas_stock_bajo" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"stock_actual" integer DEFAULT 0 NOT NULL,
	"stock_minimo" integer DEFAULT 0 NOT NULL,
	"diferencia" integer DEFAULT 0,
	"estado" varchar(20) DEFAULT 'ACTIVA' NOT NULL,
	"observacion" text,
	"fecha_alerta" timestamp DEFAULT now(),
	"fecha_resolucion" timestamp,
	"id_usuario_resolucion" integer,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "categoria" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"descripcion" varchar(255),
	"mostrar_en_tienda" boolean DEFAULT true NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL
);

CREATE TABLE "clasificacion_abc" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"clasificacion" varchar(1) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"monto_total_vendido" numeric(14, 2) DEFAULT '0',
	"cantidad_vendida" integer DEFAULT 0,
	"porcentaje_ventas" numeric(8, 4) DEFAULT '0',
	"dias_rotacion" integer,
	"valor_inventario" numeric(14, 2) DEFAULT '0',
	"margen_promedio" numeric(8, 2),
	"fecha_calculo" date,
	"fecha_actualizacion" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "clasificacion_abc_id_producto_unique" UNIQUE("id_producto")
);

CREATE TABLE "detalle_movimiento" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_movimiento" integer NOT NULL,
	"id_producto" integer NOT NULL,
	"cantidad" integer NOT NULL,
	"numero_lote" varchar(100),
	"fecha_vencimiento" date,
	"costo_unitario" numeric(12, 2),
	"id_lote" integer,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_traspasos" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_traspaso" integer NOT NULL,
	"id_producto" integer NOT NULL,
	"cantidad" integer NOT NULL,
	"id_lote" integer,
	"numero_lote" varchar(100),
	"fecha_vencimiento" date
);

CREATE TABLE "forma_farmaceutica" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO'
);

CREATE TABLE "laboratorios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO'
);

CREATE TABLE "lotes_medicamentos" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"id_compra" integer,
	"numero_lote" varchar(100) NOT NULL,
	"fecha_vencimiento" date NOT NULL,
	"fecha_fabricacion" date,
	"cantidad_recibida" integer DEFAULT 0 NOT NULL,
	"cantidad_actual" integer DEFAULT 0 NOT NULL,
	"costo_unitario" numeric(12, 2) DEFAULT '0',
	"id_proveedor" integer,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"observacion" text,
	"fecha_ingreso" timestamp,
	"fecha_descarte" timestamp,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "marca" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"descripcion" varchar(255),
	"mostrar_en_tienda" boolean DEFAULT true NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL
);

CREATE TABLE "movimientos_inventario" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"subtipo" varchar(50),
	"motivo" varchar(50) NOT NULL,
	"tipo_documento" varchar(255),
	"id_producto" integer NOT NULL,
	"cantidad" integer NOT NULL,
	"stock_anterior" integer DEFAULT 0,
	"stock_posterior" integer DEFAULT 0,
	"costo_unitario" numeric(12, 2),
	"documento_referencia" varchar(255),
	"observacion" text,
	"id_usuario" integer NOT NULL,
	"id_lote" integer,
	"numero_lote" varchar(100),
	"fecha_vencimiento_lote" date,
	"fecha_documento" date,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "principios_activos" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "producto_accion_terapeutica" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"id_accion_terapeutica" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "producto_precios_sucursal" (
	"id" serial PRIMARY KEY NOT NULL,
	"producto_id" integer NOT NULL,
	"sucursal_id" integer NOT NULL,
	"precio_venta" numeric(12, 2) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "producto_principio_activo" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"id_principio_activo" integer NOT NULL,
	"concentracion" varchar(100),
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "productos" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" varchar(255) NOT NULL,
	"Nombre_comercial" varchar(255) DEFAULT '' NOT NULL,
	"Nombre_generico" varchar(255) DEFAULT '',
	"Concentracion" varchar(255) DEFAULT '',
	"Accion_terapeutica" varchar(255) DEFAULT '',
	"Presentacion" varchar(255) DEFAULT '',
	"Precio_compra" numeric(12, 2) DEFAULT '0',
	"Cod_barrras" varchar(45) DEFAULT '',
	"registro_sanitario" varchar(255) DEFAULT '',
	"Margen_utilidad" numeric(12, 2) DEFAULT '0',
	"Precio_venta" numeric(12, 2) DEFAULT '0',
	"cod_impuestos_nacionales" varchar(255),
	"codigo_producto_sin" varchar(20),
	"producto_impuestos" varchar(255),
	"codigo_actividad" varchar(255),
	"Cant_minima_pedido" integer DEFAULT 0,
	"Cant_max_inventario" integer DEFAULT 0,
	"Tiempo_sin_movimiento" integer DEFAULT 0,
	"Cant_min_inventario" integer DEFAULT 0,
	"Alerta_caducidad_dias" integer DEFAULT 0,
	"Cod_nandina" varchar(255) DEFAULT '',
	"Control_inventario" boolean DEFAULT false,
	"receta_medica" boolean DEFAULT false,
	"favorito" boolean DEFAULT false,
	"Granel" boolean DEFAULT false,
	"Medicamento_controlado" boolean DEFAULT false,
	"Solo_compra" boolean DEFAULT false,
	"mostrar_en_tienda" boolean DEFAULT false,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"id_categoria" integer,
	"id_subcategoria" integer,
	"id_forma_farmaceutica" integer,
	"id_marca" integer,
	"id_laboratorio" integer,
	"id_unidad_medida" integer,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "stock" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"stock_total" integer DEFAULT 0 NOT NULL,
	"cantidad_disponible" integer DEFAULT 0 NOT NULL,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "stock_lote" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_lote" integer NOT NULL,
	"cantidad_disponible" integer DEFAULT 0 NOT NULL,
	"cantidad_reservada" integer DEFAULT 0 NOT NULL,
	"cantidad_vendida" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "subcategoria" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"descripcion" varchar(255),
	"mostrar_en_tienda" boolean DEFAULT true NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"id_categoria" integer NOT NULL
);

CREATE TABLE "sugerencias_reorden" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"stock_actual" integer DEFAULT 0 NOT NULL,
	"stock_minimo" integer DEFAULT 0 NOT NULL,
	"stock_maximo" integer DEFAULT 0 NOT NULL,
	"cantidad_sugerida" integer NOT NULL,
	"costo_unitario" numeric(12, 2) DEFAULT '0' NOT NULL,
	"costo_total_sugerido" numeric(14, 2) DEFAULT '0' NOT NULL,
	"id_proveedor_principal" integer,
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"id_orden_compra" integer,
	"observacion" text,
	"razon_rechazo" text,
	"fecha_sugerencia" timestamp DEFAULT now(),
	"fecha_procesamiento" timestamp,
	"fecha_rechazo" timestamp,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "traspasos" (
	"id" serial PRIMARY KEY NOT NULL,
	"sucursal_origen_id" integer NOT NULL,
	"sucursal_destino_id" integer NOT NULL,
	"id_usuario" integer NOT NULL,
	"id_usuario_recibe" integer,
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"observacion" text,
	"fecha_envio" timestamp,
	"fecha_recepcion" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "unidad_medida" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo_siat" varchar(20),
	"nombre" varchar(50) NOT NULL,
	"abreviatura" varchar(10),
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"creado_por" varchar(100),
	"actualizado_por" varchar(100),
	"fecha_creacion" timestamp
);

CREATE TABLE "cufd" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"cufd" text NOT NULL,
	"cuis" varchar(100),
	"fecha_vigencia" timestamp,
	"nit" varchar(15),
	"codigo_control" varchar(50),
	"respuesta_completa" jsonb,
	"activo" boolean DEFAULT true,
	"fecha_obtencion" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "cuis" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"nit" varchar(15),
	"codigo_ambiente" integer DEFAULT 2,
	"codigo_modalidad" integer DEFAULT 2,
	"codigo_sistema" varchar(100),
	"codigo_sucursal" integer DEFAULT 0,
	"codigo_punto_venta" integer DEFAULT 0,
	"codigo_cuis" varchar(100),
	"fecha_vigencia" timestamp,
	"fecha_expiracion" timestamp,
	"transaccion_exitosa" boolean DEFAULT false,
	"mensaje_respuesta" text,
	"codigo_respuesta" varchar(50),
	"respuesta_soap" jsonb,
	"error_detalle" text,
	"intentos" integer DEFAULT 0,
	"ultima_sincronizacion" timestamp,
	"usuario_id" bigint,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_factura" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_factura" integer NOT NULL,
	"id_producto" integer,
	"id_lote" integer,
	"id_stock_lote" integer,
	"numero_lote" varchar(100),
	"fecha_vencimiento" date,
	"cantidad" numeric(12, 2),
	"precio_unitario" numeric(12, 2),
	"descuento_tipo" varchar(20),
	"descuento_valor" numeric(12, 2) DEFAULT '0',
	"es_bonificacion" boolean DEFAULT false,
	"subtotal" numeric(12, 2),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_notas_credito_debito" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_nota" integer NOT NULL,
	"seccion" varchar(20) DEFAULT 'FACTURA',
	"id_producto" integer,
	"nombre_comercial" varchar(200),
	"forma_farmaceutica" varchar(100),
	"marca" varchar(100),
	"cantidad" numeric(12, 2) DEFAULT '0',
	"unidad_medida" varchar(50),
	"precio_unitario" numeric(12, 2) DEFAULT '0',
	"dto_porcentaje" numeric(12, 2) DEFAULT '0',
	"dto" numeric(12, 2) DEFAULT '0',
	"sub_total" numeric(12, 2) DEFAULT '0',
	"vencimiento" varchar(30),
	"existencia" numeric(12, 2) DEFAULT '0',
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "facturas" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_usuario" integer,
	"id_cliente" integer,
	"id_caja_sesion" integer,
	"numero_factura" varchar(50),
	"fecha" timestamp,
	"fecha_emision" timestamp,
	"total" numeric(12, 2),
	"forma_pago" varchar(50) DEFAULT 'CONTADO',
	"total_pagado" numeric(12, 2) DEFAULT '0',
	"total_saldo" numeric(12, 2) DEFAULT '0',
	"fecha_vencimiento" date,
	"estado" varchar(20) DEFAULT 'EMITIDA',
	"motivo_anulacion" varchar(500),
	"fecha_anulacion" timestamp,
	"id_usuario_anulacion" integer,
	"descuento_tipo" varchar(20),
	"descuento_valor" numeric(12, 2) DEFAULT '0',
	"monto_efectivo" numeric(12, 2),
	"monto_qr" numeric(12, 2),
	"monto_tarjeta" numeric(12, 2),
	"monto_transferencia" numeric(12, 2),
	"monto_deposito" numeric(12, 2),
	"numero_tarjeta" varchar(30),
	"cliente_nit_ci" varchar(100),
	"cliente_tipo_documento" varchar(50),
	"cliente_nombre" varchar(255),
	"cuf" varchar(255),
	"cufd" text,
	"codigo_recepcion" varchar(255),
	"fecha_emision_siat" timestamp,
	"estado_siat" varchar(50),
	"fecha_envio_siat" timestamp,
	"codigo_emision_siat" smallint,
	"codigo_documento_sector" integer DEFAULT 1,
	"tipo_factura_documento" integer DEFAULT 1,
	"codigo_punto_venta" integer DEFAULT 0,
	"codigo_sucursal" integer DEFAULT 0,
	"sucursal_id" integer,
	"codigo_moneda" integer DEFAULT 1,
	"tipo_cambio" numeric(12, 4) DEFAULT '1',
	"monto_total_moneda" numeric(12, 2),
	"codigo_excepcion" smallint,
	"nit_invalido" boolean DEFAULT false,
	"numero_factura_cafc" integer,
	"leyenda_seleccionada" text,
	"monto_devuelto" numeric(12, 2) DEFAULT '0',
	"monto_descuento_cd" numeric(12, 2) DEFAULT '0',
	"cuf_original" varchar(255),
	"numero_factura_original" integer,
	"fecha_emision_original" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "notas_credito_debito" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" varchar(20) DEFAULT 'CREDITO' NOT NULL,
	"nro_nota" integer,
	"nit_ci_cex" varchar(50),
	"nombre_razon_social" varchar(200),
	"fecha_factura" date,
	"factura_no" varchar(50),
	"fecha_nota" date,
	"nota_no" varchar(50),
	"glosa_observacion" text,
	"adicional" numeric(12, 2) DEFAULT '0',
	"dto_factura" numeric(12, 2) DEFAULT '0',
	"importe_factura" numeric(12, 2) DEFAULT '0',
	"dto_porcentaje_factura" numeric(12, 2) DEFAULT '0',
	"descuento_general" numeric(12, 2) DEFAULT '0',
	"monto_gift_card" numeric(12, 2) DEFAULT '0',
	"cantidad_factura" numeric(12, 2) DEFAULT '0',
	"saldo_factura" numeric(12, 2) DEFAULT '0',
	"total_factura" numeric(12, 2) DEFAULT '0',
	"dto_devolucion" numeric(12, 2) DEFAULT '0',
	"importe_devolucion" numeric(12, 2) DEFAULT '0',
	"dto_porcentaje_devolucion" numeric(12, 2) DEFAULT '0',
	"descuento_devolucion" numeric(12, 2) DEFAULT '0',
	"cantidad_devolucion" numeric(12, 2) DEFAULT '0',
	"saldo_devolucion" numeric(12, 2) DEFAULT '0',
	"total_devolucion" numeric(12, 2) DEFAULT '0',
	"estado" varchar(30) DEFAULT 'ACTIVO',
	"id_factura" integer,
	"id_usuario" integer,
	"cuf" varchar(255),
	"cufd" text,
	"estado_siat" varchar(20),
	"cuf_factura_original" varchar(255),
	"xml_generado" text,
	"respuesta_siat" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_actividades" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"codigo_actividad" integer NOT NULL,
	"descripcion" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "siat_actividades_codigo_actividad_unique" UNIQUE("codigo_actividad")
);

CREATE TABLE "siat_anulaciones" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"siat_factura_id" bigint,
	"cuf" varchar(255) NOT NULL,
	"codigo_motivo" smallint NOT NULL,
	"descripcion_motivo" text,
	"cuis" varchar(100),
	"cufd" text,
	"codigo_recepcion" varchar(100),
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"respuesta_siat" jsonb,
	"mensaje_error" text,
	"fecha_solicitud" timestamp DEFAULT now(),
	"fecha_envio" timestamp,
	"fecha_respuesta" timestamp,
	"intentos" smallint DEFAULT 0,
	"proximo_reintento" timestamp,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_config" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_cuis" bigint,
	"cuis" varchar(100),
	"id_cufd" bigint,
	"cufd" text,
	"codigo_control" varchar(50),
	"codigo_sistema" varchar(100),
	"fecha_vigencia_cuis" timestamp,
	"fecha_vigencia_cufd" timestamp,
	"nit" varchar(15),
	"codigo_ambiente" smallint DEFAULT 2,
	"codigo_modalidad" smallint DEFAULT 2,
	"codigo_sucursal" varchar(20) DEFAULT '0',
	"codigo_punto_venta" varchar(20) DEFAULT '0',
	"activo" boolean DEFAULT true NOT NULL,
	"usuario_id" bigint,
	"notas" text,
	"cufd_anterior" text,
	"razon_social" varchar(255),
	"nombre_empresa" varchar(255),
	"municipio" varchar(100),
	"direccion" varchar(255),
	"telefono" varchar(50),
	"actividad_economica" varchar(20),
	"leyenda" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_configuracion_eventos" (
	"id" smallint PRIMARY KEY NOT NULL,
	"codigo_motivo_evento" smallint DEFAULT 10 NOT NULL,
	"descripcion" varchar(255) DEFAULT '' NOT NULL,
	"codigo_ambiente" smallint DEFAULT 2 NOT NULL,
	"codigo_emision" smallint DEFAULT 2 NOT NULL,
	"codigo_modalidad" smallint DEFAULT 2 NOT NULL,
	"codigo_sucursal" varchar(20) DEFAULT '0' NOT NULL,
	"codigo_punto_venta" smallint DEFAULT 0 NOT NULL,
	"tipo_factura_documento" smallint DEFAULT 1 NOT NULL,
	"codigo_documento_sector" smallint DEFAULT 1 NOT NULL,
	"cantidad_facturas" smallint,
	"requiere_evento" boolean DEFAULT true NOT NULL,
	"requiere_archivo" boolean DEFAULT true NOT NULL,
	"requiere_codigo_recepcion" boolean DEFAULT false NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_credenciales" (
	"ambiente" smallint PRIMARY KEY NOT NULL,
	"token" text,
	"codigo_sistema" varchar(100),
	"nit" varchar(20),
	"modalidad" smallint,
	"activo" boolean DEFAULT false NOT NULL,
	"actualizado_por" varchar(150),
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "siat_cufd" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"codigo" varchar(100) NOT NULL,
	"codigo_control" varchar(20),
	"siat_cuis_id" bigint,
	"fecha_inicio" date,
	"fecha_vigencia" date,
	"monto_maximo" numeric(15, 2),
	"monto_acumulado" numeric(15, 2) DEFAULT '0',
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"nit" varchar(15),
	"codigo_punto_venta" varchar(20),
	"codigo_sucursal" varchar(20),
	"respuesta_siat" jsonb,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "siat_cufd_codigo_unique" UNIQUE("codigo")
);

CREATE TABLE "siat_cufd_renovaciones" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"cufd_anterior" text,
	"cufd_nuevo" text NOT NULL,
	"codigo_control_nuevo" varchar(50),
	"fecha_vigencia_anterior" timestamp,
	"fecha_vigencia_nueva" timestamp,
	"codigo_punto_venta" integer DEFAULT 0,
	"codigo_sucursal" integer DEFAULT 0,
	"estado" varchar(30) DEFAULT 'completada',
	"mensaje" text,
	"error" text,
	"usuario_id" integer,
	"fecha_renovacion" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_cuis" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"codigo" varchar(20) NOT NULL,
	"fecha_inicio" date,
	"fecha_vigencia" date,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"nit" varchar(15),
	"respuesta_siat" jsonb,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "siat_cuis_codigo_unique" UNIQUE("codigo")
);

CREATE TABLE "siat_eventos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"codigo_evento" smallint NOT NULL,
	"codigo_punto_venta" smallint,
	"descripcion" varchar(255) NOT NULL,
	"fecha_inicio_evento" timestamp NOT NULL,
	"fecha_fin_evento" timestamp,
	"cufd_evento" text,
	"cuis_evento" varchar(100),
	"codigo_recepcion" varchar(100),
	"estado_evento" varchar(50) DEFAULT 'registrado' NOT NULL,
	"respuesta_siat" jsonb,
	"mensaje_error" text,
	"fecha_registro_siat" timestamp,
	"fecha_cierre_siat" timestamp,
	"intentos" smallint DEFAULT 0,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_facturas" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_factura" bigint NOT NULL,
	"paquete_id" bigint,
	"id_evento" bigint,
	"cuf" varchar(255),
	"cuf_sin_digito" varchar(100),
	"xml_generado" text,
	"xml_hash" varchar(64),
	"numero_recepcion" varchar(100),
	"estado_siat" varchar(50),
	"respuesta_siat" jsonb,
	"mensaje_error" text,
	"codigo_error_siat" integer,
	"fecha_generacion_cuf" timestamp DEFAULT now(),
	"fecha_envio_siat" timestamp,
	"fecha_respuesta_siat" timestamp,
	"intentos_envio" smallint DEFAULT 0,
	"proximo_reintento" timestamp,
	"cuis_usado" varchar(100),
	"cufd_usado" text,
	"codigo_ambiente_usado" smallint DEFAULT 2,
	"codigo_documento_sector" smallint DEFAULT 1,
	"tipo_factura_documento" smallint DEFAULT 1,
	"codigo_punto_venta" integer DEFAULT 0,
	"codigo_emision" smallint DEFAULT 1,
	"cafc" varchar(100),
	"estado_general" varchar(50) DEFAULT 'pendiente',
	"reintentable" boolean DEFAULT true,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "siat_facturas_id_factura_unique" UNIQUE("id_factura"),
	CONSTRAINT "siat_facturas_cuf_unique" UNIQUE("cuf")
);

CREATE TABLE "siat_paquetes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_evento" bigint,
	"cantidad_facturas" integer NOT NULL,
	"cantidad_procesadas" integer DEFAULT 0,
	"cantidad_exitosas" integer DEFAULT 0,
	"cantidad_rechazadas" integer DEFAULT 0,
	"hash_paquete" varchar(64),
	"cufd_paquete" text,
	"cuis_paquete" varchar(100),
	"codigo_documento_sector" smallint DEFAULT 1,
	"tipo_factura_documento" smallint DEFAULT 1,
	"codigo_punto_venta" integer DEFAULT 0,
	"cafc" varchar(100),
	"codigo_recepcion_evento_siat" varchar(100),
	"codigo_recepcion" varchar(100),
	"estado_paquete" varchar(50) DEFAULT 'pendiente' NOT NULL,
	"estado_envio" varchar(50) DEFAULT 'pendiente',
	"respuesta_siat" jsonb,
	"detalle_rechazo" jsonb,
	"mensaje_error" text,
	"fecha_generacion" timestamp DEFAULT now(),
	"fecha_envio" timestamp,
	"fecha_ultimo_envio" timestamp,
	"fecha_respuesta" timestamp,
	"ultimo_timeout" timestamp,
	"ultima_verificacion" timestamp,
	"intentos_envio" smallint DEFAULT 0,
	"numero_intento" smallint DEFAULT 0,
	"max_reintentos_verificacion" smallint DEFAULT 3,
	"proximo_reintento" timestamp,
	"archivo_paquete" varchar(255),
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_productos_servicios" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"codigo_actividad" varchar(20) DEFAULT '4772100' NOT NULL,
	"codigo_producto" varchar(20) NOT NULL,
	"descripcion_producto" text NOT NULL,
	"nandinas" jsonb,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "siat_productos_servicios_codigo_producto_unique" UNIQUE("codigo_producto")
);

CREATE TABLE "siat_reversiones" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_siat_factura" bigint,
	"cuf_original" varchar(255) NOT NULL,
	"codigo_motivo_reverso" smallint DEFAULT 1,
	"descripcion_motivo" varchar(255),
	"cufd_reverso" text,
	"cuis_reverso" varchar(100),
	"codigo_recepcion" varchar(100),
	"estado_reverso" varchar(50) DEFAULT 'pendiente',
	"respuesta_siat" jsonb,
	"mensaje_error" text,
	"fecha_solicitud" timestamp DEFAULT now(),
	"fecha_envio" timestamp,
	"fecha_respuesta" timestamp,
	"intentos" smallint DEFAULT 0,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "sin_catalogos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"catalogo" varchar(100) NOT NULL,
	"codigo" varchar(100) NOT NULL,
	"descripcion" text DEFAULT '' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "caja_sesiones" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_usuario" integer NOT NULL,
	"monto_apertura" numeric(12, 2) DEFAULT '0' NOT NULL,
	"efectivo_apertura" numeric(12, 2) DEFAULT '0' NOT NULL,
	"banco_qr_apertura" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_ventas" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_descuentos" numeric(12, 2) DEFAULT '0' NOT NULL,
	"cantidad_ventas" integer DEFAULT 0 NOT NULL,
	"total_ingresos" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_egresos" numeric(12, 2) DEFAULT '0' NOT NULL,
	"monto_cierre" numeric(12, 2),
	"efectivo_cierre" numeric(12, 2),
	"banco_qr_cierre" numeric(12, 2),
	"diferencia" numeric(12, 2),
	"estado" varchar(10) DEFAULT 'ABIERTA' NOT NULL,
	"observacion_cierre" text,
	"fecha_apertura" timestamp DEFAULT now() NOT NULL,
	"fecha_cierre" timestamp,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "clientes" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo_documento" varchar(20) DEFAULT 'NIT' NOT NULL,
	"nit_ci" varchar(50),
	"nit_verificado" boolean,
	"nit_verificado_fecha" timestamp,
	"nit_verificado_mensaje" varchar(255),
	"complemento" varchar(50),
	"nombre" varchar(255) NOT NULL,
	"correo" varchar(100),
	"telefono" varchar(30),
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "cotizaciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"nro_cotizacion" varchar(20),
	"id_cliente" integer,
	"nit_ci" varchar(30),
	"nombre_cliente" varchar(200),
	"nro_documento" varchar(50),
	"glosa" text,
	"importe" numeric(12, 2) DEFAULT '0' NOT NULL,
	"descuento" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tipo_cambio" numeric(8, 2) DEFAULT '6.96' NOT NULL,
	"forma_pago" varchar(100),
	"oferta_valida" varchar(100),
	"disposicion_entrega" varchar(200),
	"lugar_entrega" varchar(300),
	"estado" varchar(20) DEFAULT 'VIGENTE' NOT NULL,
	"id_usuario" integer,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_cotizaciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_cotizacion" integer NOT NULL,
	"id_producto" integer,
	"cantidad" integer DEFAULT 1 NOT NULL,
	"precio_unitario" numeric(12, 2) DEFAULT '0' NOT NULL,
	"sub_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "devoluciones_ventas" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_factura" integer NOT NULL,
	"id_producto" integer NOT NULL,
	"cantidad" integer NOT NULL,
	"motivo" varchar(255) NOT NULL,
	"estado" varchar(30) DEFAULT 'PENDIENTE_AUTORIZACION' NOT NULL,
	"cantidad_aprobada" integer,
	"observacion" text,
	"id_usuario_registra" integer NOT NULL,
	"id_usuario_autoriza" integer,
	"fecha_devolucion" timestamp DEFAULT now() NOT NULL,
	"fecha_autorizacion" timestamp,
	"fecha_completacion" timestamp,
	"id_nota_credito" integer,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "ventas_transacciones" (
	"transaction_id" varchar(64) PRIMARY KEY NOT NULL,
	"id_usuario" integer,
	"estado" varchar(20) DEFAULT 'en_proceso' NOT NULL,
	"id_factura" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "caja_chica" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_usuario" integer NOT NULL,
	"numero_comprobante" varchar(255),
	"monto_fondo" numeric(12, 2) NOT NULL,
	"beneficiario" varchar(255) NOT NULL,
	"concepto" varchar(255) NOT NULL,
	"monto_gasto" numeric(12, 2),
	"documento_soporte" varchar(255),
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"fecha_solicitud" timestamp DEFAULT now(),
	"fecha_pago" timestamp,
	"observaciones" text,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "cobros_ingresos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"numero_factura" varchar(50) NOT NULL,
	"cliente" varchar(200) NOT NULL,
	"id_factura" bigint,
	"id_cliente" bigint,
	"monto" numeric(12, 2) NOT NULL,
	"medio_pago" varchar(20) NOT NULL,
	"referencia" varchar(200),
	"observaciones" text,
	"estado" varchar(20) DEFAULT 'REGISTRADO' NOT NULL,
	"id_usuario" bigint,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "conceptos_pago" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"nombre" varchar(200) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"id_usuario" bigint,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "conciliacion_bancaria" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_movimiento_banco" integer NOT NULL,
	"id_factura" integer,
	"id_compra" integer,
	"estado" varchar(30) DEFAULT 'PENDIENTE' NOT NULL,
	"diferencia" numeric(14, 2) DEFAULT '0' NOT NULL,
	"observacion_problema" text,
	"fecha_conciliacion" timestamp,
	"id_usuario" integer,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "cuentas_por_cobrar" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_factura" bigint NOT NULL,
	"id_cliente" bigint NOT NULL,
	"monto_original" numeric(12, 2) NOT NULL,
	"monto_pagado" numeric(12, 2) DEFAULT '0' NOT NULL,
	"monto_pendiente" numeric(12, 2) NOT NULL,
	"fecha_vencimiento" date NOT NULL,
	"dias_vencida" integer,
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"observaciones" text,
	"fecha_creacion" timestamp DEFAULT now(),
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "cuentas_por_pagar" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_compra" bigint NOT NULL,
	"id_proveedor" bigint NOT NULL,
	"monto_original" numeric(12, 2) NOT NULL,
	"monto_pagado" numeric(12, 2) DEFAULT '0' NOT NULL,
	"monto_pendiente" numeric(12, 2) NOT NULL,
	"fecha_vencimiento" date NOT NULL,
	"dias_vencida" integer,
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"observaciones" text,
	"fecha_creacion" timestamp DEFAULT now(),
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_libro_diario" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_asiento" bigint NOT NULL,
	"id_cuenta" bigint NOT NULL,
	"glosa_detalle" varchar(255),
	"debe" numeric(14, 2) DEFAULT '0' NOT NULL,
	"haber" numeric(14, 2) DEFAULT '0' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "flujo_caja" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fecha" date NOT NULL,
	"dia_semana" varchar(30),
	"saldo_inicial" numeric(14, 2) NOT NULL,
	"ingresos_operacionales" numeric(14, 2) NOT NULL,
	"egresos_operacionales" numeric(14, 2) NOT NULL,
	"ingresos_no_operacionales" numeric(14, 2) DEFAULT '0' NOT NULL,
	"egresos_no_operacionales" numeric(14, 2) DEFAULT '0' NOT NULL,
	"saldo_final" numeric(14, 2) NOT NULL,
	"proyectado" boolean DEFAULT false NOT NULL,
	"observaciones" text,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "flujo_caja_movimientos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fecha" date NOT NULL,
	"tipo" varchar(10) NOT NULL,
	"nro_documento" varchar(100),
	"nro_factura" varchar(100),
	"deudor_acreedor" varchar(200),
	"concepto" varchar(200),
	"glosa" text,
	"metodo_pago" varchar(20) DEFAULT 'EFECTIVO' NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"responsable" varchar(200),
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"id_usuario" bigint,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "libro_diario" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"numero_asiento" integer NOT NULL,
	"fecha" date NOT NULL,
	"glosa" varchar(500) NOT NULL,
	"tipo_asiento" varchar(20) DEFAULT 'DIARIO' NOT NULL,
	"documento_referencia" varchar(100),
	"total_debe" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total_haber" numeric(14, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'BORRADOR' NOT NULL,
	"id_usuario" integer,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "movimientos_bancarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"numero_transaccion" varchar(100) NOT NULL,
	"numero_cuenta" varchar(50) NOT NULL,
	"descripcion" varchar(255) NOT NULL,
	"monto" numeric(14, 2) NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"fecha_movimiento" date NOT NULL,
	"fecha_registro" timestamp DEFAULT now(),
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "pagos_cobros" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_cuenta_por_cobrar" bigint,
	"id_cuenta_por_pagar" bigint,
	"tipo_pago" varchar(10) NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"referencia_pago" varchar(255),
	"medio_pago" varchar(20) NOT NULL,
	"numero_documento" varchar(255),
	"fecha_pago" timestamp DEFAULT now(),
	"estado" varchar(20) DEFAULT 'REGISTRADO' NOT NULL,
	"observaciones" text,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "pagos_compras" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fecha" date NOT NULL,
	"nro_documento" varchar(100),
	"pagar_a" varchar(200) NOT NULL,
	"id_concepto" bigint,
	"concepto_texto" varchar(200),
	"glosa" text,
	"responsable" varchar(200),
	"efectivo_referencia" varchar(200),
	"efectivo_bs" numeric(12, 2) DEFAULT '0' NOT NULL,
	"efectivo_sus" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tarjeta_referencia" varchar(200),
	"tarjeta_bs" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tarjeta_sus" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_bs" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_sus" numeric(12, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'REGISTRADO' NOT NULL,
	"id_usuario" bigint,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "plan_cuentas" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"codigo" varchar(20) NOT NULL,
	"nombre" varchar(255) NOT NULL,
	"tipo" varchar(20) NOT NULL,
	"naturaleza" varchar(20) NOT NULL,
	"nivel" integer DEFAULT 1 NOT NULL,
	"id_padre" bigint,
	"es_detalle" boolean DEFAULT false NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "codigos_verificacion" (
	"id" serial PRIMARY KEY NOT NULL,
	"proposito" varchar(60) NOT NULL,
	"clave" varchar(160) NOT NULL,
	"sal" varchar(40) NOT NULL,
	"hash" varchar(128) NOT NULL,
	"vence" timestamp NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"envios" jsonb,
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE "compras" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_proveedor" integer,
	"nit_proveedor" varchar(50),
	"razon_social" varchar(200),
	"nro_factura" varchar(50),
	"fecha_factura" date,
	"codigo_autorizacion" varchar(100),
	"nro_dui_dim" varchar(50) DEFAULT '0',
	"nro_doc_proveedor" varchar(50),
	"glosa" varchar(500),
	"codigo_control" varchar(50) DEFAULT '0',
	"importe_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"descuento" numeric(12, 2) DEFAULT '0' NOT NULL,
	"gift_card" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_pagar" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_pagado" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_saldo" numeric(12, 2) DEFAULT '0' NOT NULL,
	"importe_ice" numeric(12, 2) DEFAULT '0' NOT NULL,
	"importe_iehd" numeric(12, 2) DEFAULT '0' NOT NULL,
	"importe_ipj" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tasas" numeric(12, 2) DEFAULT '0' NOT NULL,
	"otro_no_sujeto_credito_fiscal" numeric(12, 2) DEFAULT '0' NOT NULL,
	"importes_exentos" numeric(12, 2) DEFAULT '0' NOT NULL,
	"importe_tasa_cero" numeric(12, 2) DEFAULT '0' NOT NULL,
	"sub_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"forma_pago" varchar(50),
	"fecha_vencimiento" date,
	"observacion_mora" varchar(300),
	"estado_envio" varchar(30) DEFAULT 'Pendiente' NOT NULL,
	"sucursal_id" integer DEFAULT 1,
	"id_usuario" bigint,
	"responsable_compra" varchar(100),
	"tipo_cambio" numeric(8, 2) DEFAULT '6.96' NOT NULL,
	"con_factura" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_compras" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_compra" integer NOT NULL,
	"id_producto" integer,
	"id_lote" integer,
	"numero_lote" varchar(100),
	"nombre_producto" varchar(200),
	"marca" varchar(100),
	"codigo_barras" varchar(100),
	"cantidad" integer DEFAULT 1 NOT NULL,
	"precio_unitario" numeric(12, 2) DEFAULT '0' NOT NULL,
	"precio_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"precio_venta" numeric(12, 2) DEFAULT '0' NOT NULL,
	"fecha_vencimiento" date,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "detalle_pedidos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"pedido_id" bigint NOT NULL,
	"id_producto" bigint,
	"nombre_producto" varchar(255),
	"marca" varchar(255),
	"codigo_barras" varchar(255),
	"cantidad" integer DEFAULT 1 NOT NULL,
	"precio_unitario" numeric(15, 2) DEFAULT '0' NOT NULL,
	"precio_total" numeric(15, 2) DEFAULT '0' NOT NULL,
	"precio_venta" numeric(15, 2) DEFAULT '0' NOT NULL,
	"fecha_vencimiento" date,
	"marcado" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "pedidos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fecha" timestamp DEFAULT now() NOT NULL,
	"id_proveedor" integer,
	"proveedor" varchar(255),
	"total" numeric(15, 2) DEFAULT '0' NOT NULL,
	"descuento" numeric(15, 2) DEFAULT '0' NOT NULL,
	"sucursal_id" integer DEFAULT 1,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "producto_proveedor" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_producto" integer NOT NULL,
	"id_proveedor" integer NOT NULL,
	"codigo_proveedor" varchar(100),
	"precio_compra" numeric(12, 2) NOT NULL,
	"cantidad_minima_pedido" integer DEFAULT 1 NOT NULL,
	"dias_entrega" integer DEFAULT 0 NOT NULL,
	"es_principal" boolean DEFAULT false NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"fecha_ultimo_pedido" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "proveedores" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo_documento" varchar(20) DEFAULT 'NIT' NOT NULL,
	"numero_documento" varchar(50) NOT NULL,
	"nombre_fiscal" varchar(200) NOT NULL,
	"telefono" varchar(50),
	"estado" varchar(20) DEFAULT 'ACTIVO' NOT NULL,
	"direccion" varchar(300),
	"email" varchar(150),
	"contacto" varchar(200),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "siat_compras" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"compra_id" integer,
	"nit_proveedor" varchar(15) NOT NULL,
	"nombre_proveedor" varchar(255),
	"cuf_proveedor" varchar(100) NOT NULL,
	"numero_factura" varchar(50) NOT NULL,
	"fecha_factura" date NOT NULL,
	"monto_base" numeric(15, 2) NOT NULL,
	"monto_impuesto" numeric(15, 2) DEFAULT '0' NOT NULL,
	"monto_total" numeric(15, 2) NOT NULL,
	"tipo_compra" varchar(20) DEFAULT 'BIEN' NOT NULL,
	"cuis" varchar(20),
	"cufd" varchar(100),
	"codigo_recepcion" varchar(100),
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"respuesta_siat" jsonb,
	"mensaje_error" text,
	"fecha_recepcion" timestamp DEFAULT now() NOT NULL,
	"fecha_envio_siat" timestamp,
	"fecha_respuesta_siat" timestamp,
	"intentos" smallint DEFAULT 0 NOT NULL,
	"proximo_reintento" timestamp,
	"usuario_id" bigint,
	"notas" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "acceso_avanzado" (
	"id_usuario" integer PRIMARY KEY NOT NULL,
	"hash" varchar(128),
	"sal" varchar(32),
	"vence" integer,
	"intentos" integer DEFAULT 0 NOT NULL,
	"envios" varchar(400) DEFAULT '' NOT NULL,
	"hasta" integer,
	"ua" varchar(32)
);

CREATE TABLE "column_resizes" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_usuario" integer NOT NULL,
	"tabla_key" varchar(100) NOT NULL,
	"columna_titulo" varchar(200) NOT NULL,
	"ancho" integer NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "dispositivos_moviles" (
	"id" serial PRIMARY KEY NOT NULL,
	"huella" varchar(64) NOT NULL,
	"codigo" varchar(20),
	"nombre" varchar(120),
	"plataforma" varchar(80),
	"user_agent" varchar(255),
	"ip" varchar(45),
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"licencia_ok" boolean DEFAULT true NOT NULL,
	"licencia_msg" varchar(255),
	"ultimo_usuario" varchar(120),
	"activado_en" timestamp,
	"ultimo_acceso" timestamp,
	"ultima_validacion" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "movil_limites" (
	"clave" varchar(200) PRIMARY KEY NOT NULL,
	"n" integer DEFAULT 0 NOT NULL,
	"expira" timestamp NOT NULL
);

CREATE TABLE "movil_tokens" (
	"hash" varchar(64) PRIMARY KEY NOT NULL,
	"id_usuario" integer NOT NULL,
	"expira" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE "presencia_usuarios" (
	"id_usuario" integer NOT NULL,
	"equipo" varchar(64) NOT NULL,
	"origen" varchar(10) DEFAULT 'web' NOT NULL,
	"pestana" varchar(40),
	"ruta" varchar(200),
	"pantalla" varchar(120),
	"detalle" varchar(160),
	"oculto" boolean DEFAULT false NOT NULL,
	"visto" timestamp with time zone DEFAULT now() NOT NULL,
	"interaccion" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" varchar(64),
	"user_agent" varchar(255),
	CONSTRAINT "presencia_usuarios_id_usuario_equipo_pk" PRIMARY KEY("id_usuario","equipo")
);

CREATE TABLE "conteo_detalles" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_conteo" integer NOT NULL,
	"id_producto" integer NOT NULL,
	"id_lote" integer,
	"sistema" integer NOT NULL,
	"contado" integer NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "conteos_inventario" (
	"id" serial PRIMARY KEY NOT NULL,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"id_usuario" integer NOT NULL,
	"id_usuario_cierre" integer,
	"estado" varchar(20) DEFAULT 'ABIERTO' NOT NULL,
	"observacion" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"cerrado_at" timestamp
);

CREATE TABLE "devolucion_proveedor_detalles" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_devolucion" integer NOT NULL,
	"id_producto" integer NOT NULL,
	"id_lote" integer NOT NULL,
	"numero_lote" varchar(100),
	"cantidad" integer NOT NULL,
	"costo" numeric(12, 2) DEFAULT '0' NOT NULL
);

CREATE TABLE "devoluciones_proveedor" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_proveedor" integer NOT NULL,
	"sucursal_id" integer DEFAULT 1 NOT NULL,
	"id_usuario" integer NOT NULL,
	"motivo" varchar(30) NOT NULL,
	"estado" varchar(20) DEFAULT 'PENDIENTE' NOT NULL,
	"total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"observacion" text,
	"resolucion" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"resuelto_at" timestamp
);

ALTER TABLE "permisos" ADD CONSTRAINT "permisos_id_modulo_modulos_id_fk" FOREIGN KEY ("id_modulo") REFERENCES "public"."modulos"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_id_rol_roles_id_fk" FOREIGN KEY ("id_rol") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_id_permiso_permisos_id_fk" FOREIGN KEY ("id_permiso") REFERENCES "public"."permisos"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "sucursal_usuario" ADD CONSTRAINT "sucursal_usuario_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "sucursal_usuario" ADD CONSTRAINT "sucursal_usuario_sucursal_id_sucursales_id_fk" FOREIGN KEY ("sucursal_id") REFERENCES "public"."sucursales"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_id_rol_roles_id_fk" FOREIGN KEY ("id_rol") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "subcategoria" ADD CONSTRAINT "subcategoria_id_categoria_categoria_id_fk" FOREIGN KEY ("id_categoria") REFERENCES "public"."categoria"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "detalle_cotizaciones" ADD CONSTRAINT "detalle_cotizaciones_id_cotizacion_cotizaciones_id_fk" FOREIGN KEY ("id_cotizacion") REFERENCES "public"."cotizaciones"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "detalle_libro_diario" ADD CONSTRAINT "detalle_libro_diario_id_asiento_libro_diario_id_fk" FOREIGN KEY ("id_asiento") REFERENCES "public"."libro_diario"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "detalle_libro_diario" ADD CONSTRAINT "detalle_libro_diario_id_cuenta_plan_cuentas_id_fk" FOREIGN KEY ("id_cuenta") REFERENCES "public"."plan_cuentas"("id") ON DELETE restrict ON UPDATE no action;
ALTER TABLE "pagos_cobros" ADD CONSTRAINT "pagos_cobros_id_cuenta_por_cobrar_cuentas_por_cobrar_id_fk" FOREIGN KEY ("id_cuenta_por_cobrar") REFERENCES "public"."cuentas_por_cobrar"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "pagos_cobros" ADD CONSTRAINT "pagos_cobros_id_cuenta_por_pagar_cuentas_por_pagar_id_fk" FOREIGN KEY ("id_cuenta_por_pagar") REFERENCES "public"."cuentas_por_pagar"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "compras" ADD CONSTRAINT "compras_id_proveedor_proveedores_id_fk" FOREIGN KEY ("id_proveedor") REFERENCES "public"."proveedores"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "detalle_compras" ADD CONSTRAINT "detalle_compras_id_compra_compras_id_fk" FOREIGN KEY ("id_compra") REFERENCES "public"."compras"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "detalle_pedidos" ADD CONSTRAINT "detalle_pedidos_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "siat_compras" ADD CONSTRAINT "siat_compras_compra_id_compras_id_fk" FOREIGN KEY ("compra_id") REFERENCES "public"."compras"("id") ON DELETE set null ON UPDATE no action;
CREATE UNIQUE INDEX "configuraciones_clave_uq" ON "configuraciones" USING btree ("clave");
CREATE UNIQUE INDEX "modulos_slug_uq" ON "modulos" USING btree ("slug");
CREATE UNIQUE INDEX "permisos_modulo_accion_uq" ON "permisos" USING btree ("id_modulo","accion");
CREATE INDEX "sucursal_usuario_suc_idx" ON "sucursal_usuario" USING btree ("sucursal_id");
CREATE UNIQUE INDEX "usuarios_email_uq" ON "usuarios" USING btree ("email");
CREATE UNIQUE INDEX "lotes_unique_producto_lote_suc" ON "lotes_medicamentos" USING btree ("id_producto","numero_lote","sucursal_id");
CREATE INDEX "lotes_venc_idx" ON "lotes_medicamentos" USING btree ("fecha_vencimiento");
CREATE INDEX "mov_prod_idx" ON "movimientos_inventario" USING btree ("id_producto");
CREATE INDEX "mov_fecha_idx" ON "movimientos_inventario" USING btree ("created_at");
CREATE UNIQUE INDEX "producto_precios_sucursal_uq" ON "producto_precios_sucursal" USING btree ("producto_id","sucursal_id");
CREATE INDEX "productos_codigo_idx" ON "productos" USING btree ("codigo");
CREATE INDEX "productos_barras_idx" ON "productos" USING btree ("Cod_barrras");
CREATE INDEX "stock_producto_suc_idx" ON "stock" USING btree ("id_producto","sucursal_id");
CREATE UNIQUE INDEX "cufd_cufd_uq" ON "cufd" USING btree ("cufd");
CREATE INDEX "detalle_factura_factura_idx" ON "detalle_factura" USING btree ("id_factura");
CREATE INDEX "facturas_cuf_idx" ON "facturas" USING btree ("cuf");
CREATE INDEX "facturas_estado_idx" ON "facturas" USING btree ("estado");
CREATE INDEX "siat_config_activo_idx" ON "siat_config" USING btree ("activo");
CREATE INDEX "siat_config_nit_activo_idx" ON "siat_config" USING btree ("nit","activo");
CREATE INDEX "siat_eventos_estado_idx" ON "siat_eventos" USING btree ("estado_evento");
CREATE INDEX "siat_facturas_estado_general_idx" ON "siat_facturas" USING btree ("estado_general","proximo_reintento");
CREATE INDEX "siat_paquetes_estado_idx" ON "siat_paquetes" USING btree ("estado_paquete");
CREATE UNIQUE INDEX "sin_catalogos_cat_cod_uq" ON "sin_catalogos" USING btree ("catalogo","codigo");
CREATE INDEX "caja_sesiones_usuario_estado_idx" ON "caja_sesiones" USING btree ("id_usuario","estado");
CREATE INDEX "caja_sesiones_suc_idx" ON "caja_sesiones" USING btree ("sucursal_id");
CREATE UNIQUE INDEX "clientes_nit_ci_uq" ON "clientes" USING btree ("nit_ci");
CREATE INDEX "cotizaciones_nro_idx" ON "cotizaciones" USING btree ("nro_cotizacion");
CREATE INDEX "cotizaciones_suc_idx" ON "cotizaciones" USING btree ("sucursal_id");
CREATE INDEX "detalle_cotizaciones_cot_idx" ON "detalle_cotizaciones" USING btree ("id_cotizacion");
CREATE INDEX "devoluciones_estado_fecha_idx" ON "devoluciones_ventas" USING btree ("estado","fecha_devolucion");
CREATE INDEX "devoluciones_factura_idx" ON "devoluciones_ventas" USING btree ("id_factura");
CREATE INDEX "caja_chica_usuario_idx" ON "caja_chica" USING btree ("id_usuario");
CREATE INDEX "caja_chica_estado_idx" ON "caja_chica" USING btree ("estado");
CREATE INDEX "cobros_ing_factura_idx" ON "cobros_ingresos" USING btree ("numero_factura");
CREATE INDEX "cobros_ing_estado_idx" ON "cobros_ingresos" USING btree ("estado");
CREATE INDEX "conc_banc_estado_idx" ON "conciliacion_bancaria" USING btree ("estado");
CREATE INDEX "conc_banc_mov_idx" ON "conciliacion_bancaria" USING btree ("id_movimiento_banco");
CREATE INDEX "cxc_cliente_idx" ON "cuentas_por_cobrar" USING btree ("id_cliente");
CREATE INDEX "cxc_estado_idx" ON "cuentas_por_cobrar" USING btree ("estado");
CREATE INDEX "cxc_venc_idx" ON "cuentas_por_cobrar" USING btree ("fecha_vencimiento");
CREATE INDEX "cxp_proveedor_idx" ON "cuentas_por_pagar" USING btree ("id_proveedor");
CREATE INDEX "cxp_estado_idx" ON "cuentas_por_pagar" USING btree ("estado");
CREATE INDEX "cxp_venc_idx" ON "cuentas_por_pagar" USING btree ("fecha_vencimiento");
CREATE INDEX "detalle_ld_asiento_idx" ON "detalle_libro_diario" USING btree ("id_asiento");
CREATE INDEX "detalle_ld_cuenta_idx" ON "detalle_libro_diario" USING btree ("id_cuenta");
CREATE UNIQUE INDEX "flujo_caja_fecha_uq" ON "flujo_caja" USING btree ("fecha");
CREATE INDEX "flujo_caja_proy_idx" ON "flujo_caja" USING btree ("proyectado");
CREATE INDEX "fcm_fecha_idx" ON "flujo_caja_movimientos" USING btree ("fecha");
CREATE INDEX "fcm_tipo_idx" ON "flujo_caja_movimientos" USING btree ("tipo");
CREATE INDEX "fcm_estado_idx" ON "flujo_caja_movimientos" USING btree ("estado");
CREATE INDEX "libro_diario_fecha_idx" ON "libro_diario" USING btree ("fecha");
CREATE INDEX "libro_diario_numero_idx" ON "libro_diario" USING btree ("numero_asiento");
CREATE UNIQUE INDEX "mov_banc_trans_uq" ON "movimientos_bancarios" USING btree ("numero_transaccion");
CREATE INDEX "mov_banc_fecha_idx" ON "movimientos_bancarios" USING btree ("fecha_movimiento","numero_cuenta");
CREATE INDEX "pagos_cobros_tipo_idx" ON "pagos_cobros" USING btree ("tipo_pago");
CREATE INDEX "pagos_cobros_fecha_idx" ON "pagos_cobros" USING btree ("fecha_pago");
CREATE INDEX "pagos_compras_fecha_idx" ON "pagos_compras" USING btree ("fecha");
CREATE INDEX "pagos_compras_estado_idx" ON "pagos_compras" USING btree ("estado");
CREATE UNIQUE INDEX "plan_cuentas_codigo_uq" ON "plan_cuentas" USING btree ("codigo");
CREATE UNIQUE INDEX "codigos_verificacion_uq" ON "codigos_verificacion" USING btree ("proposito","clave");
CREATE INDEX "compras_fecha_idx" ON "compras" USING btree ("fecha_factura");
CREATE INDEX "compras_proveedor_idx" ON "compras" USING btree ("id_proveedor");
CREATE INDEX "compras_estado_idx" ON "compras" USING btree ("estado");
CREATE INDEX "detalle_compras_compra_idx" ON "detalle_compras" USING btree ("id_compra");
CREATE INDEX "detalle_compras_lote_idx" ON "detalle_compras" USING btree ("id_lote");
CREATE INDEX "detalle_compras_numlote_idx" ON "detalle_compras" USING btree ("numero_lote");
CREATE INDEX "detalle_pedidos_pedido_idx" ON "detalle_pedidos" USING btree ("pedido_id");
CREATE UNIQUE INDEX "producto_proveedor_uq" ON "producto_proveedor" USING btree ("id_producto","id_proveedor");
CREATE INDEX "producto_proveedor_principal_idx" ON "producto_proveedor" USING btree ("es_principal");
CREATE INDEX "proveedores_doc_idx" ON "proveedores" USING btree ("numero_documento");
CREATE INDEX "proveedores_nombre_idx" ON "proveedores" USING btree ("nombre_fiscal");
CREATE UNIQUE INDEX "siat_compras_cuf_uq" ON "siat_compras" USING btree ("cuf_proveedor");
CREATE INDEX "siat_compras_compra_idx" ON "siat_compras" USING btree ("compra_id");
CREATE INDEX "siat_compras_nit_estado_idx" ON "siat_compras" USING btree ("nit_proveedor","estado");
CREATE INDEX "siat_compras_fecha_idx" ON "siat_compras" USING btree ("fecha_factura");
CREATE UNIQUE INDEX "column_resizes_uq" ON "column_resizes" USING btree ("id_usuario","tabla_key","columna_titulo");
CREATE UNIQUE INDEX "dispositivos_moviles_huella_uq" ON "dispositivos_moviles" USING btree ("huella");
CREATE INDEX "movil_tokens_usuario_idx" ON "movil_tokens" USING btree ("id_usuario");
CREATE INDEX "presencia_visto_idx" ON "presencia_usuarios" USING btree ("visto");
CREATE INDEX "conteo_detalles_conteo_idx" ON "conteo_detalles" USING btree ("id_conteo");
CREATE INDEX "dev_prov_det_idx" ON "devolucion_proveedor_detalles" USING btree ("id_devolucion");
