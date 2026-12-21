/**
 * demo-global.js
 * Script para funcionalidades de demostración global
 * Funciona en todos los módulos del sistema CHAVIX
 * 
 * Creado: 31 de Marzo de 2026
 */

(function() {
    'use strict';
    
    // Inicializar script global de demo
    console.log('[demo-global.js] Loaded successfully');
    
    // Flag para saber si estamos en modo demo
    window.DEMO_MODE = window.DEMO_MODE || false;
    
    /**
     * Función auxiliar: Obtener parámetro de URL
     */
    function getUrlParam(name) {
        const url = new URL(window.location);
        return url.searchParams.get(name);
    }
    
    /**
     * Detectar si está en modo demo
     */
    function checkDemoMode() {
        return getUrlParam('demo') === '1' || 
               localStorage.getItem('demo_mode') === 'true' ||
               window.DEMO_MODE === true;
    }
    
    // Inicializar
    document.addEventListener('DOMContentLoaded', function() {
        if (checkDemoMode()) {
            window.DEMO_MODE = true;
            console.log('[demo-global.js] Demo mode ENABLED');
        } else {
            console.log('[demo-global.js] Demo mode disabled');
        }
    });
    
    // Exportar funciones globales
    window.DemoGlobal = {
        isEnabled: function() {
            return window.DEMO_MODE;
        },
        enable: function() {
            window.DEMO_MODE = true;
            localStorage.setItem('demo_mode', 'true');
            console.log('[demo-global.js] Demo mode enabled');
        },
        disable: function() {
            window.DEMO_MODE = false;
            localStorage.removeItem('demo_mode');
            console.log('[demo-global.js] Demo mode disabled');
        }
    };
    
})();
