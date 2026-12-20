// CSS de complements/print-document.blade.php (sin cambios)
export const PRINT_DOCUMENT_CSS = `
        /* ── Reset ── */
        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
            font-size: 11px;
            color: #222;
            background: #e8e8e8;
        }

        /* ── Barra de botones (solo pantalla) ── */
        .no-print {
            display: flex;
            gap: 10px;
            justify-content: center;
            align-items: center;
            padding: 10px 16px;
            background: #1a2836;
            position: sticky;
            top: 0;
            z-index: 100;
        }
        .no-print button {
            padding: 8px 22px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-weight: 600;
            font-size: 13px;
        }
        .btn-print  { background: #28a745; color: #fff; }
        .btn-print:hover  { background: #218838; }
        .btn-back   { background: #6c757d; color: #fff; }
        .btn-back:hover   { background: #545b62; }


        /* ── Marco tipo modal (solo pantalla, cuando la página se abre sola) ── */
        .no-print.win-head { display: flex; justify-content: space-between; align-items: center; padding: 10px 18px; background: #1a2836; color: #fff; font: 700 14px 'Segoe UI', Arial, sans-serif; gap: 10px; }
        .no-print.win-head .win-x { background: none; border: 0; color: #fff; font-size: 24px; line-height: 1; padding: 0 6px; cursor: pointer; font-weight: 400; }
        .no-print.win-foot { position: fixed; left: 0; right: 0; bottom: 0; top: auto; display: flex; justify-content: center; gap: 12px; padding: 10px; background: #f5f6fa; border-top: 1px solid #dcdfe6; z-index: 100; }
        body { padding-bottom: 64px; }
        @media print { body { padding-bottom: 0; } }

        /* ── Hoja ── */
        .sheet {
            background: #fff;
            width: 216mm;
            max-width: 100%;
            min-height: 279mm;
            margin: 20px auto;
            padding: 16mm 18mm 14mm;
            box-shadow: 0 2px 12px rgba(0,0,0,.18);
            display: flex;
            flex-direction: column;
        }

        /* ══════════════════════════════════════════
           ENCABEZADO: LOGO (izq) | INFO+TÍTULO (der)
           ══════════════════════════════════════════ */
        .doc-header {
            display: flex;
            gap: 20px;
            align-items: flex-start;
            padding-bottom: 12px;
            border-bottom: 2px solid #1a2836;
            margin-bottom: 14px;
        }

        /* Columna izquierda: logo */
        .header-logo {
            flex: 0 0 110px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .header-logo img {
            max-width: 110px;
            max-height: 80px;
            object-fit: contain;
        }
        .logo-placeholder {
            width: 110px;
            height: 70px;
            border: 2px dashed #ccc;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 4px;
            color: #aaa;
            font-size: 10px;
        }

        /* Columna derecha: datos negocio + tipo documento */
        .header-info {
            flex: 1;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
        }
        .biz-data { font-size: 10px; line-height: 1.7; }
        .biz-name {
            font-size: 16px;
            font-weight: 700;
            color: #1a2836;
            margin-bottom: 2px;
        }
        .biz-sub  { color: #555; }

        .doc-title-block { text-align: right; min-width: 160px; }
        .doc-type {
            font-size: 14px;
            font-weight: 700;
            color: #1a2836;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        .doc-number {
            font-size: 20px;
            font-weight: 700;
            color: #1a2836;
            background: #f0f3f8;
            border-left: 4px solid #1a2836;
            padding: 4px 10px;
            margin: 6px 0;
            border-radius: 3px;
            display: inline-block;
        }
        .doc-date { font-size: 10px; color: #666; }

        /* ══════════════════════════════════════════
           PARTES (cliente / proveedor)
           ══════════════════════════════════════════ */
        .parties {
            display: flex;
            gap: 16px;
            margin-bottom: 12px;
            padding: 10px 12px;
            background: #f7f9fc;
            border-left: 4px solid #1a2836;
            border-radius: 3px;
            font-size: 10px;
        }
        .party { flex: 1; }
        .party-lbl { font-weight: 700; color: #1a2836; margin-bottom: 4px; text-transform: uppercase; font-size: 9px; }
        .party-row { display: flex; gap: 6px; margin-bottom: 2px; }
        .party-row b { min-width: 50px; color: #777; }

        /* ══════════════════════════════════════════
           INFO ADICIONAL (grilla de etiqueta:valor)
           ══════════════════════════════════════════ */
        .add-info {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 6px 16px;
            margin-bottom: 12px;
            padding: 8px 12px;
            background: #fafbfc;
            border: 1px solid #e5e9ef;
            border-radius: 3px;
            font-size: 10px;
        }
        .add-info-item b { color: #1a2836; display: block; font-size: 9px; }

        /* ══════════════════════════════════════════
           CUERPO: tabla de ítems
           ══════════════════════════════════════════ */
        .body-section { flex: 1; }

        table.items {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 12px;
            font-size: 10px;
        }
        table.items thead tr { background: #1a2836; color: #fff; }
        table.items thead th {
            padding: 7px 8px;
            text-align: left;
            font-weight: 600;
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: .4px;
        }
        table.items thead th.r { text-align: right; }
        table.items thead th.c { text-align: center; }
        table.items tbody tr:nth-child(even) { background: #f6f8fc; }
        table.items tbody td {
            padding: 6px 8px;
            border-bottom: 1px solid #e8ecf0;
            vertical-align: top;
        }
        table.items tbody td.r { text-align: right; }
        table.items tbody td.c { text-align: center; }
        .item-sub { font-size: 8px; color: #999; margin-top: 1px; }

        /* ══════════════════════════════════════════
           TOTALES
           ══════════════════════════════════════════ */
        .totals-wrap { display: flex; justify-content: flex-end; margin-bottom: 12px; }
        .totals-box {
            width: 46%;
            border: 1px solid #dce3eb;
            border-radius: 4px;
            overflow: hidden;
            font-size: 10px;
        }
        .tot-row {
            display: flex;
            justify-content: space-between;
            padding: 5px 12px;
            border-bottom: 1px solid #eef1f5;
        }
        .tot-row:last-child {
            border-bottom: none;
            background: #1a2836;
            color: #fff;
            font-weight: 700;
            font-size: 12px;
            padding: 7px 12px;
        }
        .tot-row.desc-row { background: #fff8e1; }

        /* ══════════════════════════════════════════
           OBSERVACIONES
           ══════════════════════════════════════════ */
        .obs-box {
            margin-bottom: 12px;
            padding: 8px 12px;
            background: #fffbee;
            border-left: 4px solid #f0ad00;
            border-radius: 3px;
            font-size: 9px;
            color: #555;
        }
        .obs-box b { color: #b07800; }

        /* ══════════════════════════════════════════
           FIRMAS
           ══════════════════════════════════════════ */
        .sigs {
            display: flex;
            gap: 30px;
            margin-top: 28px;
            text-align: center;
            font-size: 9px;
            color: #555;
        }
        .sig { flex: 1; }
        .sig-line { border-top: 1px solid #999; padding-top: 36px; margin-bottom: 5px; }
        .sig-lbl { font-weight: 700; color: #1a2836; }

        /* ══════════════════════════════════════════
           PIE DE PÁGINA
           ══════════════════════════════════════════ */
        .legal-notice { font-size: 8px; color: #777; text-align: center; margin: 8px 0 0; }
        .doc-footer {
            margin-top: auto;
            padding-top: 10px;
            border-top: 1px solid #ccc;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            font-size: 8px;
            color: #aaa;
        }
        .footer-stamp {
            font-size: 11px;
            font-weight: 700;
            color: #1a2836;
            letter-spacing: 2px;
        }

        /* ══════════════════════════════════════════
           MEDIA PRINT
           ══════════════════════════════════════════ */
        @page { margin: 0; size: letter; }
        tr, .parties, .totals-wrap, .obs-box, .sigs { page-break-inside: avoid; break-inside: avoid; }
        table.items thead { display: table-header-group; }
        table.items td, .party-row, .add-info-item { overflow-wrap: anywhere; word-break: break-word; }
        @media print {
            body { background: #fff; }
            .no-print { display: none !important; }
            .logo-placeholder { display: none !important; }
            .sheet {
                margin: 0;
                box-shadow: none;
                width: 100%;
                max-width: none;
                min-height: 0;
                padding: 14mm 16mm 12mm;
            }
        }

        /* ══════════ TÉRMICO 80 mm ══════════ */
        body.thermal { background: #fff; }
        body.thermal .sheet { width: 80mm; max-width: 100%; min-height: 0; margin: 0 auto; padding: 4mm; box-shadow: none; font-size: 10px; }
        body.thermal .doc-header { flex-direction: column; gap: 4px; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1px dashed #000; text-align: center; }
        body.thermal .header-logo, body.thermal .logo-placeholder { display: none; }
        body.thermal .header-info { flex-direction: column; align-items: center; gap: 6px; }
        body.thermal .doc-title-block { text-align: center; min-width: 0; }
        body.thermal .doc-number { font-size: 14px; }
        body.thermal .biz-data { font-size: 9px; line-height: 1.4; }
        body.thermal .biz-name { font-size: 13px; }
        body.thermal .parties { flex-direction: column; gap: 6px; padding: 4px 6px; }
        body.thermal .add-info { grid-template-columns: 1fr 1fr; padding: 4px 6px; gap: 3px 8px; }
        body.thermal table.items { font-size: 9px; }
        body.thermal table.items th, body.thermal table.items td { padding: 2px 2px; width: auto !important; }
        body.thermal table.items thead th:first-child, body.thermal table.items tbody td:first-child { display: none; }
        body.thermal .totals-box { width: 100%; }
        body.thermal .sigs { flex-direction: column; gap: 14px; margin-top: 18px; }
        body.thermal .sig-line { padding-top: 18px; }
        @media print {
            body.thermal .sheet { width: 80mm; padding: 2mm 3mm; }
        }

        /* ── Pantalla en celular/tablet (no afecta la impresión) ── */
        @media screen and (max-width: 1023.98px) {
            .no-print { flex-wrap: wrap; padding-left: max(16px, env(safe-area-inset-left)); padding-right: max(16px, env(safe-area-inset-right)); }
            .no-print.win-foot { padding-bottom: calc(10px + env(safe-area-inset-bottom)); }
            .no-print button { min-height: 40px; }
            .sheet { margin: 8px auto; padding: 14px 12px; min-height: 0; overflow-x: auto; -webkit-overflow-scrolling: touch; }
            .doc-header { flex-wrap: wrap; gap: 10px; }
            .doc-footer { flex-wrap: wrap; gap: 6px; }
            body:not(.thermal) table.items { min-width: 420px; }
        }
    `;
