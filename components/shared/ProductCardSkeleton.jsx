// components/shared/ProductCardSkeleton.jsx
"use client";

import React from "react";

/**
 * Esqueleto de carga animado (Skeleton Loader) con proporciones exactas a ProductCard.jsx
 */
export default function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-neutral-200 dark:border-zinc-800 bg-white dark:bg-[#0A1128] shadow-xs">
      {/* Aspect Ratio idéntico 4/5 */}
      <div className="aspect-[4/5] w-full bg-neutral-200/80 dark:bg-zinc-800/60 animate-pulse" />

      {/* Contenido simulado */}
      <div className="p-4 flex flex-col flex-grow space-y-3">
        {/* Título (2 líneas) */}
        <div className="space-y-1.5">
          <div className="h-3.5 bg-neutral-200 dark:bg-zinc-800 rounded w-5/6 animate-pulse" />
          <div className="h-3.5 bg-neutral-200 dark:bg-zinc-800 rounded w-1/2 animate-pulse" />
        </div>

        {/* Estrellas y rating */}
        <div className="flex items-center gap-2 pt-1">
          <div className="h-3 bg-neutral-200 dark:bg-zinc-800 rounded w-16 animate-pulse" />
          <div className="h-3 bg-neutral-200 dark:bg-zinc-800 rounded w-6 animate-pulse" />
        </div>

        {/* Precio inferior */}
        <div className="mt-auto pt-3">
          <div className="h-5 bg-neutral-200 dark:bg-zinc-800 rounded w-20 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

/**
 * Cuadrícula de esqueletos de producto reutilizable
 */
export function ProductGridSkeleton({ count = 8, isMobile = false }) {
  const skeletons = Array.from({ length: count });
  const gridClass = isMobile
    ? "grid grid-cols-2 gap-3"
    : "grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4";

  return (
    <div className={gridClass} aria-busy="true" aria-label="Cargando productos...">
      {skeletons.map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
