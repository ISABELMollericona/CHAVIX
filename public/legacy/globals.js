        // ===== SISTEMA DE TEMAS =====
        window.applyTheme = function(themeName) {
            if (!themeName || themeName === 'default') {
                document.documentElement.removeAttribute('data-theme');
                localStorage.removeItem('CHAVIX-theme');
            } else {
                document.documentElement.setAttribute('data-theme', themeName);
                localStorage.setItem('CHAVIX-theme', themeName);
            }
            // Disparar evento para que otras vistas puedan reaccionar
            window.dispatchEvent(new CustomEvent('themeChanged', { detail: themeName || 'default' }));
        }
        window.getCurrentTheme = function() {
            return localStorage.getItem('CHAVIX-theme') || 'default';
        }

        // ===== SISTEMA DE TAMAÑO DE FUENTE =====
        window.applyFontSize = function(size) {
            if (!size || size === 'normal') {
                document.documentElement.removeAttribute('data-font-size');
                localStorage.removeItem('CHAVIX-font-size');
            } else {
                document.documentElement.setAttribute('data-font-size', size);
                localStorage.setItem('CHAVIX-font-size', size);
            }
            window.dispatchEvent(new CustomEvent('fontSizeChanged', { detail: size || 'normal' }));
        }
        window.getCurrentFontSize = function() {
            return localStorage.getItem('CHAVIX-font-size') || 'normal';
        }
    /**
     * Exporta datos a un archivo .xlsx real (no CSV).
     * @param {string[][]} filas  - Array de arrays: primera fila = cabecera, resto = datos
     * @param {string}     nombre - Nombre del archivo sin extensión
     * @param {string}     hoja   - Nombre de la hoja (opcional)
     */
    function exportarXLSX(filas, nombre, hoja) {
        hoja = hoja || 'Datos';
        var wb = XLSX.utils.book_new();
        var ws = XLSX.utils.aoa_to_sheet(filas);
        // Ancho automático de columnas
        var maxCols = filas[0] ? filas[0].length : 0;
        var colWidths = [];
        for (var c = 0; c < maxCols; c++) {
            var maxLen = 10;
            filas.forEach(function(row) {
                var cell = row[c] != null ? String(row[c]) : '';
                if (cell.length > maxLen) maxLen = cell.length;
            });
            colWidths.push({ wch: Math.min(maxLen + 2, 50) });
        }
        ws['!cols'] = colWidths;
        XLSX.utils.book_append_sheet(wb, ws, hoja);
        XLSX.writeFile(wb, nombre + '.xlsx');
    }
        /**
         * Formatea una fecha ISO o timestamp al formato dd/mm/yyyy (Bolivia)
         * @param {string|Date} fecha - Fecha ISO (YYYY-MM-DD) o Date object
         * @returns {string} Fecha formateada (DD/MM/YYYY)
         */
        window.formatearFechaBolivia = function(fecha) {
            if (!fecha) return '';
            try {
                const date = typeof fecha === 'string' ? new Date(fecha) : fecha;
                if (isNaN(date.getTime())) return fecha; // Si no es válida, retorna el valor original
                
                const day = String(date.getDate()).padStart(2, '0');
                const month = String(date.getMonth() + 1).padStart(2, '0');
                const year = date.getFullYear();
                
                return `${day}/${month}/${year}`;
            } catch (e) {
                console.warn('Error formateando fecha:', fecha, e);
                return fecha;
            }
        };

        /**
         * Formatea una fecha ISO o timestamp al formato dd/mm/yyyy hh:mm:ss (Bolivia)
         * @param {string|Date} fecha - Fecha ISO o Date object
         * @returns {string} Fecha y hora formateadas
         */
        window.formatearFechaHoraBolivia = function(fecha) {
            if (!fecha) return '';
            try {
                const date = typeof fecha === 'string' ? new Date(fecha) : fecha;
                if (isNaN(date.getTime())) return fecha;
                
                const day = String(date.getDate()).padStart(2, '0');
                const month = String(date.getMonth() + 1).padStart(2, '0');
                const year = date.getFullYear();
                const hours = String(date.getHours()).padStart(2, '0');
                const minutes = String(date.getMinutes()).padStart(2, '0');
                const seconds = String(date.getSeconds()).padStart(2, '0');

                return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
            } catch (e) {
                console.warn('Error formateando fecha/hora:', fecha, e);
                return fecha;
            }
        };
