/**
 * Manejador de scroll horizontal con botones de navegación
 * Para tablas en ventas_facturacion.blade.php
 */

(function() {
    'use strict';

    let activeScrollWrapper = null; // Controlar cual tabla tiene foco

    /**
     * Inicializa los botones de scroll horizontal
     * @param {string} wrapperId - ID del contenedor con scroll (ej: 'jspread-catalogo-wrapper')
     * @param {number} scrollStep - Píxeles para desplazar en cada click (default: 100)
     */
    window.initScrollNav = function(wrapperId, scrollStep = 100) {
        const wrapper = document.getElementById(wrapperId);
        if (!wrapper) {
            console.warn(`[ScrollNav] Contenedor #${wrapperId} no encontrado`);
            return;
        }

        const header = wrapper.previousElementSibling;
        if (!header || !header.classList.contains('fact-section-header')) {
            console.warn(`[ScrollNav] Header no encontrado para #${wrapperId}`);
            return;
        }

        // Crear contenedor de botones
        const navContainer = document.createElement('div');
        navContainer.className = 'fact-section-header-nav';
        
        // Botón izquierda
        const btnLeft = document.createElement('button');
        btnLeft.className = 'btn-scroll-nav';
        btnLeft.innerHTML = '<i class="fas fa-chevron-left"></i>';
        btnLeft.title = 'Desplazar izquierda (← Flecha)';
        btnLeft.type = 'button';
        btnLeft.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            scroll(wrapper, -scrollStep);
        };

        // Botón derecha
        const btnRight = document.createElement('button');
        btnRight.className = 'btn-scroll-nav';
        btnRight.innerHTML = '<i class="fas fa-chevron-right"></i>';
        btnRight.title = 'Desplazar derecha (→ Flecha)';
        btnRight.type = 'button';
        btnRight.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            scroll(wrapper, scrollStep);
        };

        navContainer.appendChild(btnLeft);
        navContainer.appendChild(btnRight);
        header.appendChild(navContainer);

        // Actualizar estado de botones y sombra visual
        const updateButtonStates = () => {
            const atStart = wrapper.scrollLeft === 0;
            const atEnd = wrapper.scrollLeft >= (wrapper.scrollWidth - wrapper.clientWidth - 5);
            
            btnLeft.disabled = atStart;
            btnRight.disabled = atEnd;

            // Agregar/remover clase para sombra visual
            if (wrapper.scrollWidth > wrapper.clientWidth) {
                wrapper.classList.add('has-horizontal-scroll');
                if (!atStart) wrapper.classList.add('scroll-start-hidden');
                else wrapper.classList.remove('scroll-start-hidden');
                if (!atEnd) wrapper.classList.add('scroll-end-hidden');
                else wrapper.classList.remove('scroll-end-hidden');
            }
        };

        // Escuchar eventos de scroll
        wrapper.addEventListener('scroll', updateButtonStates, false);
        
        // Agregar listener para detectar cuando este wrapper tiene foco
        wrapper.addEventListener('mouseenter', () => {
            activeScrollWrapper = wrapper;
        }, false);
        wrapper.addEventListener('mouseleave', () => {
            if (activeScrollWrapper === wrapper) activeScrollWrapper = null;
        }, false);

        // Inicializar
        setTimeout(updateButtonStates, 100);
        window.addEventListener('resize', updateButtonStates);

        console.log(`[ScrollNav] Inicializado para #${wrapperId}`);
    };

    /**
     * Realiza scroll suave
     * @param {Element} element - Elemento a desplazar
     * @param {number} amount - Cantidad de píxeles (negativo = izquierda, positivo = derecha)
     */
    function scroll(element, amount) {
        element.scrollBy({
            left: amount,
            behavior: 'smooth'
        });
    }

    /**
     * Manejo de teclado para controlar scroll horizontal
     */
    document.addEventListener('keydown', function(e) {
        if (!activeScrollWrapper) return;
        
        // Solo procesar si el wrapper está visible
        if (!activeScrollWrapper.offsetParent) return;

        let shouldScroll = false;
        let direction = 0;
        const scrollAmount = 100;

        // Teclas de flecha izquierda/derecha
        if (e.key === 'ArrowLeft') {
            shouldScroll = true;
            direction = -scrollAmount;
        } else if (e.key === 'ArrowRight') {
            shouldScroll = true;
            direction = scrollAmount;
        }

        if (shouldScroll) {
            e.preventDefault();
            e.stopPropagation();
            scroll(activeScrollWrapper, direction);
        }
    }, false);

    /**
     * Alias para compatibilidad
     */
    window.initTableScrollNav = window.initScrollNav;

    // Auto-inicializar si existen elementos
    document.addEventListener('DOMContentLoaded', function() {
        // Inicializar automáticamente si los elementos existen
        if (document.getElementById('jspread-catalogo-wrapper')) {
            window.initScrollNav('jspread-catalogo-wrapper', 150);
        }
        if (document.getElementById('jspread-detalle-wrapper')) {
            window.initScrollNav('jspread-detalle-wrapper', 150);
        }
    });
})();
