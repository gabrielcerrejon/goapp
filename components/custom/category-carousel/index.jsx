"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "@/components/shared/LocalizedLink";
import { DEFAULT_CATEGORIES, getCategoriesRealtime } from "@/services/categories";

const FALLBACK_CATEGORY_IMAGES = {};

/**
 * CategoryCarousel (Elemento Interactivo Complejo - Tipo B)
 *
 * Características:
 * 1. Proporción exacta 1:1 en cada tarjeta (aspect-square).
 * 2. Entran exactamente 2 imágenes en el frame de la pantalla (w-1/2 flex-shrink-0).
 * 3. Auto-deslizamiento continuo de izquierda a derecha (60 FPS vía RAF).
 * 4. Imágenes ligeramente oscurecidas con overlay editorial.
 * 5. Título de categoría centrado sobre la imagen en tipografía de alto impacto.
 * 6. Interactivo: pulsar sobre cualquier categoría te redirige a ella en todo momento.
 * 7. Soporte táctil y ratón con inercia y pausa interactiva al interactuar/hover.
 */
export default function CategoryCarousel({
  id = "custom_category_carousel",
  className = "",
  style = {},
  categories: initialCategories = null,
  isEditMode = false,
  speed = 36, // px por segundo
  onSelect = () => {},
  isSelected = false,
}) {
  const containerRef = useRef(null);
  const animIdRef = useRef(null);
  const lastTimeRef = useRef(0);
  const scrollAccumulatorRef = useRef(0);
  const isInteractingRef = useRef(false);
  const isWrappingRef = useRef(false);
  const resumeTimeoutRef = useRef(null);
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollStartRef = useRef(0);
  const draggedRef = useRef(false);
  const touchStartXRef = useRef(0);
  const touchStartYRef = useRef(0);

  const [categoriesList, setCategoriesList] = useState(() => {
    if (Array.isArray(initialCategories) && initialCategories.length > 0) {
      return initialCategories.filter((c) => c.active !== false);
    }
    return DEFAULT_CATEGORIES;
  });

  // Suscripción a categorías en tiempo real si no se proporcionan por props fijas
  useEffect(() => {
    if (Array.isArray(initialCategories) && initialCategories.length > 0) {
      setCategoriesList(initialCategories.filter((c) => c.active !== false));
      return;
    }

    const unsub = getCategoriesRealtime((data) => {
      if (Array.isArray(data) && data.length > 0) {
        setCategoriesList(data.filter((c) => c.active !== false));
      }
    });

    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [initialCategories]);

  // Lista normalizada con imágenes especificadas
  const rawList =
    Array.isArray(categoriesList) && categoriesList.length > 0
      ? categoriesList
      : Array.isArray(initialCategories) && initialCategories.length > 0
      ? initialCategories
      : DEFAULT_CATEGORIES;

  const effectiveCategories = rawList.map((cat) => {
    return {
      ...cat,
      image: (cat.image || cat.imageUrl || "").trim(),
    };
  });

  // Repetición 8 veces para garantizar bucle infinito continuo e imperceptible
  const marqueeItems = [
    ...effectiveCategories,
    ...effectiveCategories,
    ...effectiveCategories,
    ...effectiveCategories,
    ...effectiveCategories,
    ...effectiveCategories,
    ...effectiveCategories,
    ...effectiveCategories,
  ];

  // Control de bucle infinito bidireccional y transparente
  const handleScrollWrap = useCallback(() => {
    const el = containerRef.current;
    if (!el || isWrappingRef.current) return;
    const singleCycleWidth = el.scrollWidth / 8;
    if (singleCycleWidth <= 10) return;

    // Al deslizarse hacia la DERECHA, scrollLeft decrece progresivamente.
    // Cuando baja de 2 ciclos, sumamos 3 ciclos de manera atómica sin salto visual.
    if (el.scrollLeft <= singleCycleWidth * 2) {
      isWrappingRef.current = true;
      el.scrollLeft += singleCycleWidth * 3;
      requestAnimationFrame(() => {
        isWrappingRef.current = false;
      });
    }
    // Si el usuario arrastró mucho hacia la izquierda y scrollLeft creció:
    else if (el.scrollLeft >= singleCycleWidth * 6) {
      isWrappingRef.current = true;
      el.scrollLeft -= singleCycleWidth * 3;
      requestAnimationFrame(() => {
        isWrappingRef.current = false;
      });
    }
  }, []);

  // Posicionar en el centro de la pista en el ciclo 4 al inicio
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const timer = setTimeout(() => {
      if (el && el.scrollWidth > 0) {
        const singleCycleWidth = el.scrollWidth / 8;
        el.scrollLeft = singleCycleWidth * 4;
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [effectiveCategories.length]);

  // Motor de animación continua (Auto-Scroll de izquierda a derecha a 60 FPS)
  useEffect(() => {
    const loop = (currentTime) => {
      if (!lastTimeRef.current) lastTimeRef.current = currentTime;
      const dt = Math.min((currentTime - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = currentTime;

      const el = containerRef.current;
      if (el && !isInteractingRef.current) {
        scrollAccumulatorRef.current += speed * dt;
        if (scrollAccumulatorRef.current >= 1) {
          const pxToScroll = Math.floor(scrollAccumulatorRef.current);
          // Desplazamiento hacia la derecha: scrollLeft decrece
          el.scrollLeft -= pxToScroll;
          scrollAccumulatorRef.current -= pxToScroll;
          handleScrollWrap();
        }
      }

      animIdRef.current = requestAnimationFrame(loop);
    };

    animIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
    };
  }, [speed, handleScrollWrap]);

  // Manejo de Interacción Táctil (Móvil / Tablet)
  const handleTouchStart = (e) => {
    isInteractingRef.current = true;
    draggedRef.current = false;
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    if (e.touches && e.touches[0]) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e) => {
    isInteractingRef.current = true;
    if (e.touches && e.touches[0]) {
      const dx = Math.abs(e.touches[0].clientX - touchStartXRef.current);
      const dy = Math.abs(e.touches[0].clientY - touchStartYRef.current);
      if (dx > 6 || dy > 6) {
        draggedRef.current = true;
      }
    }
  };

  const handleTouchEnd = () => {
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    resumeTimeoutRef.current = setTimeout(() => {
      isInteractingRef.current = false;
      draggedRef.current = false;
    }, 1200);
  };

  // Manejo de Arrastre con Ratón en PC
  const handleMouseDown = (e) => {
    if (e.button !== 0) return; // Solo clic primario
    isMouseDownRef.current = true;
    isInteractingRef.current = true;
    draggedRef.current = false;
    startXRef.current = e.pageX - (containerRef.current?.offsetLeft || 0);
    scrollStartRef.current = containerRef.current?.scrollLeft || 0;
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
  };

  const handleMouseMove = (e) => {
    if (!isMouseDownRef.current || !containerRef.current) return;
    const x = e.pageX - (containerRef.current?.offsetLeft || 0);
    const walk = x - startXRef.current;
    if (Math.abs(walk) > 5) {
      draggedRef.current = true;
    }
    containerRef.current.scrollLeft = scrollStartRef.current - walk;
    handleScrollWrap();
  };

  const handleMouseUp = () => {
    isMouseDownRef.current = false;
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    resumeTimeoutRef.current = setTimeout(() => {
      isInteractingRef.current = false;
      draggedRef.current = false;
    }, 1200);
  };

  const handleMouseEnter = () => {
    if (!isMouseDownRef.current) {
      isInteractingRef.current = true;
    }
  };

  const handleMouseLeave = () => {
    isMouseDownRef.current = false;
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    resumeTimeoutRef.current = setTimeout(() => {
      isInteractingRef.current = false;
      draggedRef.current = false;
    }, 600);
  };

  const handleCardClick = (e, cat) => {
    if (isEditMode) {
      e.preventDefault();
      onSelect("category_marquee", cat.id);
      return;
    }
    if (draggedRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Si no hay categorías en la base de datos y no estamos en modo edición, no renderizar carrusel
  if (!isEditMode && effectiveCategories.length === 0) {
    return null;
  }

  return (
    <div
      id={id}
      data-complex-type="category_marquee"
      className={`w-full relative overflow-hidden bg-black select-none ${className}`}
      style={style}
    >
      {/* Contenedor con scroll horizontal oculto y acelerado por hardware */}
      <div
        ref={containerRef}
        onScroll={handleScrollWrap}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="w-full flex items-center overflow-x-scroll no-scrollbar cursor-grab active:cursor-grabbing will-change-scroll"
        style={{
          scrollbarWidth: "none",
          msOverflowStyle: "none",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {marqueeItems.map((cat, idx) => {
          const catKey = `${cat.id || cat.slug || idx}-${idx}`;
          const targetUrl = `/categories/${cat.slug || cat.id}`;

          return (
            <Link
              key={catKey}
              href={targetUrl}
              onClick={(e) => handleCardClick(e, cat)}
              className="relative w-1/2 flex-shrink-0 aspect-square group overflow-hidden block border-r border-neutral-900/60 dark:border-neutral-950/80 focus:outline-none"
              style={{
                // Garantizar exactamente 2 elementos 1:1 en el frame visible
                width: "50%",
                maxWidth: "50%",
                minWidth: "50%",
              }}
              aria-label={`Categoría ${cat.name}`}
            >
              {/* Fotografía de Categoría 1:1 con zoom sutil en hover */}
              {cat.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cat.image}
                  alt={cat.name}
                  loading={idx < 6 ? "eager" : "lazy"}
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105 pointer-events-none"
                />
              ) : (
                <div className="w-full h-full bg-neutral-900 border-r border-neutral-800" />
              )}

              {/* Capa oscurecida editorial (scrim sutil para máxima legibilidad) */}
              <div
                className="absolute inset-0 bg-black/40 group-hover:bg-black/30 transition-colors duration-300 pointer-events-none"
                aria-hidden="true"
              />

              {/* Título de la categoría centrado sobre la imagen */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-3 sm:p-6 md:p-8 z-10 pointer-events-none">
                <span className="text-white font-heading font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] text-base sm:text-2xl md:text-3xl lg:text-4xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] select-none transition-transform duration-300 group-hover:scale-105">
                  {cat.name}
                </span>
                <span className="mt-1 sm:mt-2 text-[9px] sm:text-[11px] font-mono tracking-widest uppercase text-white/70 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  Explorar Colección →
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
