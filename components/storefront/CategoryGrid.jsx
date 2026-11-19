"use client";

import React from "react";
import Link from "@/components/shared/LocalizedLink";
import { getShapeStyles } from "@/lib/builder/shapes";
import { useI18n } from "@/hooks/useI18n";
import { Sparkles } from "lucide-react";

/**
 * CategoryGrid
 * Rejilla de cuadrados grandes, responsiva y personalizable.
 * - Enorme: 2 por fila en PC, 1 por fila en móvil.
 * - Grande: 3 por fila en PC, 2 por fila en móvil.
 * - Mediano: 4 por fila en PC, 3 por fila en móvil.
 * - Pequeño: 6 por fila en PC, 4 por fila en móvil.
 */
const SIZE_GRID_MAP = {
  enorme: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-2",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-2",
    gap: "gap-3 sm:gap-4 md:gap-6",
    labelText: "text-xs sm:text-sm md:text-base font-bold",
  },
  xlarge: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-2",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-2",
    gap: "gap-3 sm:gap-4 md:gap-6",
    labelText: "text-xs sm:text-sm md:text-base font-bold",
  },
  grande: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-3",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-3",
    gap: "gap-3 sm:gap-4 md:gap-6",
    labelText: "text-xs sm:text-sm md:text-base font-bold",
  },
  large: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-3",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-3",
    gap: "gap-3 sm:gap-4 md:gap-6",
    labelText: "text-xs sm:text-sm md:text-base font-bold",
  },
  mediano: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-4",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-4",
    gap: "gap-3 sm:gap-3.5 md:gap-5",
    labelText: "text-[11px] sm:text-xs md:text-sm font-semibold",
  },
  medium: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-4",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-4",
    gap: "gap-3 sm:gap-3.5 md:gap-5",
    labelText: "text-[11px] sm:text-xs md:text-sm font-semibold",
  },
  pequeño: {
    mobileCols: "grid-cols-3",
    desktopCols: "md:grid-cols-6",
    canvasColsMobile: "grid-cols-3",
    canvasColsDesktop: "grid-cols-6",
    gap: "gap-2 sm:gap-2.5 md:gap-3.5",
    labelText: "text-[10px] sm:text-[11px] md:text-xs font-semibold",
  },
  small: {
    mobileCols: "grid-cols-3",
    desktopCols: "md:grid-cols-6",
    canvasColsMobile: "grid-cols-3",
    canvasColsDesktop: "grid-cols-6",
    gap: "gap-2 sm:gap-2.5 md:gap-3.5",
    labelText: "text-[10px] sm:text-[11px] md:text-xs font-semibold",
  },
  xl: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-2",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-2",
    gap: "gap-3 sm:gap-4 md:gap-6",
    labelText: "text-xs sm:text-sm md:text-base font-bold",
  },
  lg: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-3",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-3",
    gap: "gap-3 sm:gap-4 md:gap-6",
    labelText: "text-xs sm:text-sm md:text-base font-bold",
  },
  md: {
    mobileCols: "grid-cols-2",
    desktopCols: "md:grid-cols-4",
    canvasColsMobile: "grid-cols-2",
    canvasColsDesktop: "grid-cols-4",
    gap: "gap-3 sm:gap-3.5 md:gap-5",
    labelText: "text-[11px] sm:text-xs md:text-sm font-semibold",
  },
  sm: {
    mobileCols: "grid-cols-3",
    desktopCols: "md:grid-cols-6",
    canvasColsMobile: "grid-cols-3",
    canvasColsDesktop: "grid-cols-6",
    gap: "gap-2 sm:gap-2.5 md:gap-3.5",
    labelText: "text-[10px] sm:text-[11px] md:text-xs font-semibold",
  },
};

export default function CategoryGrid({
  categories = [],
  isMobile = false,
  cardShape = "cuadrado_sin_bordes",
  alignment = "center",
  blockSize = "enorme",
  isInteractive = true,
  cardBgColor = "",
  cardTextColor = "",
  accentColor = "",
  buttonBgColor = "",
  buttonTextColor = "",
}) {
  const { translate } = useI18n();
  const [hoveredId, setHoveredId] = React.useState(null);
  const gridRef = React.useRef(null);
  const [isClientMobile, setIsClientMobile] = React.useState(false);

  React.useEffect(() => {
    const check = () => {
      const isMob = typeof window !== "undefined" && (
        window.innerWidth < 768 ||
        window.matchMedia("(hover: none)").matches ||
        /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        Boolean(gridRef.current?.closest('[data-simulator="true"]') || gridRef.current?.closest('.builder-mobile-canvas'))
      );
      setIsClientMobile(isMob);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const isEffectiveMobile = Boolean(isMobile || isClientMobile);

  if (!categories || categories.length === 0) return null;

  // Normalizar shape para que cuadrado_redondeado se convierta en cuadrado_sin_bordes
  const normalizedShape =
    cardShape === "cuadrado_redondeado" || cardShape === "rounded_square"
      ? "cuadrado_sin_bordes"
      : cardShape;

  const shapeInfo = getShapeStyles(normalizedShape);
  const isAnchoPremium =
    normalizedShape === "ancho_premium" ||
    normalizedShape === "wide_premium" ||
    normalizedShape === "ancho";
  const isCleanSquare =
    normalizedShape === "cuadrado_sin_bordes" ||
    normalizedShape === "cuadrado_esquinas" ||
    normalizedShape === "cuadrado" ||
    normalizedShape === "square" ||
    isAnchoPremium ||
    isEffectiveMobile;

  const sizeCfg = SIZE_GRID_MAP[blockSize] || SIZE_GRID_MAP.enorme;

  // Determinar clases de columnas según el contexto (Editor PC vs Editor Móvil vs Live Storefront)
  let colsClass = "";
  if (isEffectiveMobile) {
    // Modo edición móvil o simulador de teléfono
    colsClass = sizeCfg.canvasColsMobile || "grid-cols-2";
  } else if (!isInteractive) {
    // Modo edición escritorio
    colsClass = sizeCfg.canvasColsDesktop;
  } else {
    // Tienda viva responsiva: combina clases móviles y de escritorio
    colsClass = `${sizeCfg.mobileCols} ${sizeCfg.desktopCols}`;
  }

  const getCardLinkProps = (category) => {
    const slug = category.slug || category.id || "";
    const targetUrl = category.url || category.link || (slug.startsWith("/") ? slug : `/categories/${slug}`);
    return isInteractive ? { href: targetUrl } : { role: "button", tabIndex: 0 };
  };

  const CardWrapper = isInteractive ? Link : "div";

  return (
    <div ref={gridRef} className="w-full relative select-none">
      <div
        className={`grid category-grid-cols w-full ${colsClass} ${sizeCfg.gap} ${
          alignment === "left"
            ? "mr-auto justify-items-start"
            : alignment === "right"
            ? "ml-auto justify-items-end"
            : "mx-auto justify-items-center"
        }`}
      >
        {categories.map((category) => {
          const catImg = category.image || category.imageUrl || "";
          const catKey = category.id || category.slug || category.name;
          const isHovered = hoveredId === catKey;
          const effectiveAccent = accentColor || buttonBgColor || "#FF5E00";

          return (
            <CardWrapper
              key={catKey}
              {...getCardLinkProps(category)}
              onMouseEnter={() => setHoveredId(catKey)}
              onMouseLeave={() => setHoveredId(null)}
              className="group flex flex-col items-center gap-1.5 sm:gap-2.5 text-center transition-all duration-300 focus:outline-none select-none md:hover:-translate-y-1.5 active:scale-[0.98] w-full cursor-pointer"
            >
              <div
                className={`w-full aspect-square ${
                  !cardBgColor ? "bg-white dark:bg-[#0A0E17]" : ""
                } ${
                  isCleanSquare
                    ? "border-0 shadow-none rounded-none"
                    : "border border-neutral-200/80 dark:border-[#1F2937] shadow-xs"
                } ${
                  !accentColor && !buttonBgColor ? "group-hover:border-[#FF5E00] group-hover:shadow-[0_8px_30px_rgba(255,94,0,0.20)]" : ""
                } transition-all duration-300 ${shapeInfo.className} flex items-center justify-center relative overflow-hidden`}
                style={{
                  ...shapeInfo.style,
                  ...(cardBgColor ? { backgroundColor: cardBgColor } : {}),
                  ...(isHovered && (accentColor || buttonBgColor) ? {
                    borderColor: effectiveAccent,
                    boxShadow: `0 8px 30px ${effectiveAccent}33`,
                  } : {}),
                }}
              >
                <div 
                  className={`w-full h-full overflow-hidden flex items-center justify-center ${
                    !cardBgColor ? "bg-neutral-100 dark:bg-[#121826]" : ""
                  }`}
                  style={cardBgColor ? { backgroundColor: cardBgColor } : undefined}
                >
                  {catImg ? (
                    <img
                      src={catImg}
                      alt={category.name || "Categoría"}
                      className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-108"
                      loading="lazy"
                      draggable={false}
                    />
                  ) : (
                    <div className="flex items-center justify-center text-neutral-400">
                      <Sparkles 
                        className="w-6 h-6 transition-colors duration-300" 
                        style={{ color: effectiveAccent }}
                      />
                    </div>
                  )}
                </div>
              </div>
              <span
                className={`${isAnchoPremium || isEffectiveMobile ? "text-xs sm:text-[13px] font-bold font-sans tracking-[0.06em] uppercase text-neutral-900 dark:text-neutral-100 mt-1" : `${sizeCfg.labelText} ${!cardTextColor ? "text-neutral-800 dark:text-neutral-200" : ""} font-heading uppercase italic tracking-tight`} ${
                  !accentColor && !buttonBgColor ? "group-hover:text-[#FF5E00]" : ""
                } transition-colors px-1 w-full line-clamp-2 break-words text-center`}
                style={{
                  ...(cardTextColor ? { color: cardTextColor } : {}),
                  ...(isHovered && (accentColor || buttonBgColor) ? { color: effectiveAccent } : {}),
                }}
              >
                {translate(category.name || category.title || "Categoría")}
              </span>
            </CardWrapper>
          );
        })}
      </div>
    </div>
  );
}
