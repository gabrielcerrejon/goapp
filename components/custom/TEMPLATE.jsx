"use client";

import React, { useEffect, useRef } from "react";

/**
 * Plantilla Canónica para Elementos Complejos Manuales
 * 
 * DIRECTRICES:
 * 1. 100% Autocontenido: NO importar desde los módulos del editor ni constructores de interfaz.
 * 2. NO registrar este componente en `ElementLibrary.jsx` ni `schema.js`.
 * 3. Si se monta en una página pública, recibe props limpias (opacas) y maneja su propio estado interno.
 * 4. Documentar cada elemento nuevo en su propio archivo README.md dentro de `components/custom/<nombre>/`.
 *
 * @param {Object} props
 * @param {string} [props.id] - Identificador único de instancia
 * @param {string} [props.className] - Clases Tailwind opcionales para el contenedor exterior
 * @param {Object} [props.style] - Estilos en línea opcionales para el contenedor exterior
 * @param {boolean} [props.isVisible=true] - Visibilidad controlada desde el contenedor
 */
export default function CustomElementTemplate({
  id = "custom_element_instance",
  className = "",
  style = {},
  isVisible = true,
  children,
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    // Inicialización de recursos de animación, Three.js, GSAP o WebGL si aplica.
    // Garantizar siempre la limpieza (cleanup) al desmontar.
    return () => {
      // Limpieza de listeners, timers, o escenas 3D
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div
      ref={containerRef}
      id={id}
      className={`relative w-full overflow-hidden transition-all duration-300 ${className}`}
      style={style}
      data-custom-element="true"
    >
      {/* Contenido interno del elemento complejo (Caja negra para el editor) */}
      <div className="w-full flex flex-col items-center justify-center p-6 text-center">
        <h3 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100 mb-2">
          Elemento Complejo Personalizado
        </h3>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md">
          Este bloque está completamente desacoplado del sistema de edición y funciona de forma autónoma.
        </p>
        {children}
      </div>
    </div>
  );
}
