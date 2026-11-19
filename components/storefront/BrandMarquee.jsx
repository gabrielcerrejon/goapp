"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "@/components/shared/LocalizedLink";
import { BRANDS, getLiveBrandsCache } from "@/data/brands";
import { getBrandsRealtime } from "@/services/brands";
import BrandLogo from "@/components/brand/BrandLogos";
import NoxaLogo from "@/components/brand/NoxaLogo";
import { ArrowRight } from "lucide-react";
import useI18n from "@/hooks/useI18n";

// Colores identificativos únicos y auras de iluminación para cada una de las 7 marcas
export const BRAND_IDENTIFIERS = {
  nike: {
    color: "#FF5500", // Naranja Neón Icónico (Swoosh)
    glow: "rgba(255, 85, 0, 0.75)",
    bgAura: "rgba(255, 85, 0, 0.16)",
    border: "rgba(255, 85, 0, 0.45)",
    badgeBg: "rgba(255, 85, 0, 0.12)",
    label: "Nike",
    category: "Líder Global & Streetwear",
  },
  adidas: {
    color: "#0088FF", // Azul Deportivo Eléctrico (3-Stripes)
    glow: "rgba(0, 136, 255, 0.75)",
    bgAura: "rgba(0, 136, 255, 0.16)",
    border: "rgba(0, 136, 255, 0.45)",
    badgeBg: "rgba(0, 136, 255, 0.12)",
    label: "Adidas",
    category: "Las Tres Rayas & Trefoil",
  },
  puma: {
    color: "#E11D48", // Rojo Carmesí Intenso (Puma Cat)
    glow: "rgba(225, 29, 72, 0.75)",
    bgAura: "rgba(225, 29, 72, 0.16)",
    border: "rgba(225, 29, 72, 0.45)",
    badgeBg: "rgba(225, 29, 72, 0.12)",
    label: "Puma",
    category: "Retro Sport & B-Boy Culture",
  },
  converse: {
    color: "#EF4444", // Rojo Escarlata All-Star
    glow: "rgba(239, 68, 68, 0.75)",
    bgAura: "rgba(239, 68, 68, 0.16)",
    border: "rgba(239, 68, 68, 0.45)",
    badgeBg: "rgba(239, 68, 68, 0.12)",
    label: "Converse",
    category: "Icono All Star & Skater",
  },
  lacoste: {
    color: "#10B981", // Verde Esmeralda Radiante (Cocodrilo)
    glow: "rgba(16, 185, 129, 0.75)",
    bgAura: "rgba(16, 185, 129, 0.16)",
    border: "rgba(16, 185, 129, 0.45)",
    badgeBg: "rgba(16, 185, 129, 0.12)",
    label: "Lacoste",
    category: "Sport Chic & Elegancia Casual",
  },
  "under-armour": {
    color: "#8B5CF6", // Violeta Eléctrico Gym Tech
    glow: "rgba(139, 92, 246, 0.75)",
    bgAura: "rgba(139, 92, 246, 0.16)",
    border: "rgba(139, 92, 246, 0.45)",
    badgeBg: "rgba(139, 92, 246, 0.12)",
    label: "Under Armour",
    category: "Gym Tech & Compresión",
  },
  noxa: {
    color: "#FF5E00", // Naranja Puro Atelier / Ámbar Fuego
    glow: "rgba(255, 94, 0, 0.85)",
    bgAura: "rgba(255, 94, 0, 0.18)",
    border: "rgba(255, 94, 0, 0.50)",
    badgeBg: "rgba(255, 94, 0, 0.15)",
    label: "NOXA",
    category: "Atelier & Sello Matriz",
  },
  "calvin-klein-jeans": {
    color: "#F8FAFC", // Blanco Minimalista / Monocromo CK
    glow: "rgba(248, 250, 252, 0.75)",
    bgAura: "rgba(255, 255, 255, 0.12)",
    border: "rgba(255, 255, 255, 0.40)",
    badgeBg: "rgba(255, 255, 255, 0.10)",
    label: "Calvin Klein Jeans",
    category: "Denim & Minimalismo",
  },
  "guess-jeans": {
    color: "#E11D48", // Rojo Glamour Triángulo Guess
    glow: "rgba(225, 29, 72, 0.75)",
    bgAura: "rgba(225, 29, 72, 0.16)",
    border: "rgba(225, 29, 72, 0.45)",
    badgeBg: "rgba(225, 29, 72, 0.12)",
    label: "Guess Jeans",
    category: "Vintage Denim & Retro Glamour",
  },
  guess: {
    color: "#E11D48",
    glow: "rgba(225, 29, 72, 0.75)",
    bgAura: "rgba(225, 29, 72, 0.16)",
    border: "rgba(225, 29, 72, 0.45)",
    badgeBg: "rgba(225, 29, 72, 0.12)",
    label: "Guess",
    category: "Vintage Denim & Retro Glamour",
  },
  "tommy-hilfiger": {
    color: "#3B82F6", // Azul American Cool / Tricolor
    glow: "rgba(59, 130, 246, 0.75)",
    bgAura: "rgba(59, 130, 246, 0.16)",
    border: "rgba(59, 130, 246, 0.45)",
    badgeBg: "rgba(59, 130, 246, 0.12)",
    label: "Tommy Hilfiger",
    category: "Classic American Cool",
  },
  "tommy-jeans": {
    color: "#EF4444", // Rojo Bandera Streetwear 90s
    glow: "rgba(239, 68, 68, 0.75)",
    bgAura: "rgba(239, 68, 68, 0.16)",
    border: "rgba(239, 68, 68, 0.45)",
    badgeBg: "rgba(239, 68, 68, 0.12)",
    label: "Tommy Jeans",
    category: "90s Streetwear & Denim",
  },
  "us-polo-assn": {
    color: "#38BDF8", // Azul Real / Polo Ecuestre Heritage
    glow: "rgba(56, 189, 248, 0.75)",
    bgAura: "rgba(56, 189, 248, 0.16)",
    border: "rgba(56, 189, 248, 0.45)",
    badgeBg: "rgba(56, 189, 248, 0.12)",
    label: "U.S. Polo Assn.",
    category: "Heritage Ecuestre & Sport Casual",
  },
};

export default function BrandMarquee({
  isEditMode = false,
  content = {},
  onUpdateText = () => {},
  onSelect = () => {},
  viewport = "desktop",
  isMobileViewport = false,
}) {
  const { translate } = useI18n();
  const badgeText = content?.badge ?? "COLECCIONES OFICIALES // MARCAS SELECCIONADAS";
  const titleText = content?.title ?? "Streetwear & Deporte Global";
  const pillText = content?.pill ?? "Deslizable • Toca o arrastra para explorar";
  const linkText = content?.linkText ?? "Ver todas las marcas";

  const [hoveredSlug, setHoveredSlug] = useState(null);
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const isMobile = Boolean(isMobileViewport || viewport === "mobile" || isMobileDevice);

  const containerRef = useRef(null);
  const isInteractingRef = useRef(false);
  const resumeTimeoutRef = useRef(null);
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollStartRef = useRef(0);
  const draggedRef = useRef(false);
  const lastTimeRef = useRef(0);
  const animIdRef = useRef(null);
  const scrollAccumulatorRef = useRef(0);
  const isWrappingRef = useRef(false);
  const touchStartXRef = useRef(0);
  const touchStartYRef = useRef(0);
  const isTouchingRef = useRef(false);

  const [brandsList, setBrandsList] = useState([]);

  useEffect(() => {
    const cached = getLiveBrandsCache();
    if (Array.isArray(cached) && cached.length > 0) {
      setBrandsList([...cached].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    }
    const unsubscribe = getBrandsRealtime((brands) => {
      if (Array.isArray(brands)) {
        setBrandsList([...brands].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      }
    });

    const handleColorsUpdate = (e) => {
      if (e?.detail) {
        setBrandsList((prev) =>
          prev.map((b) => {
            const ov = e.detail[b.slug] || e.detail[b.id];
            if (!ov) return b;
            return {
              ...b,
              glowColor: ov.glowColor || b.glowColor,
              carouselColor: ov.carouselColor || b.carouselColor,
              logoCarrusel: ov.logoCarrusel !== undefined ? ov.logoCarrusel : b.logoCarrusel,
            };
          })
        );
      }
    };
    const handleStorageChange = (e) => {
      if (e.key === "puro_reset_live_brands" || e.key === "puro_reset_brands_last_update") {
        try {
          const stored = localStorage.getItem("puro_reset_live_brands");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
              setBrandsList([...parsed].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
            }
          }
        } catch (err) {}
      }
    };

    const handleBrandsUpdated = (e) => {
      if (e?.detail) {
        if (e.detail.reordered && Array.isArray(e.detail.brands)) {
          setBrandsList([...e.detail.brands].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
          return;
        }
        if (e.detail.deleted) {
          setBrandsList((prev) => prev.filter((b) => b.id !== e.detail.id && b.slug !== e.detail.id));
          return;
        }
        setBrandsList((prev) => {
          const matchSlug = e.detail.slug || e.detail.id;
          const matchId = e.detail.id || e.detail.slug;
          const idx = prev.findIndex((b) => 
            b.id === matchId || 
            b.slug === matchSlug || 
            b.slug === matchId || 
            b.id === matchSlug
          );
          let next;
          if (idx >= 0) {
            next = [...prev];
            next[idx] = { ...next[idx], ...e.detail };
          } else {
            next = [...prev, e.detail];
          }
          return next.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        });
      }
    };

    window.addEventListener("brand_colors_updated", handleColorsUpdate);
    window.addEventListener("brands_updated", handleBrandsUpdated);
    window.addEventListener("storage", handleStorageChange);

    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
      window.removeEventListener("brand_colors_updated", handleColorsUpdate);
      window.removeEventListener("brands_updated", handleBrandsUpdated);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  // Fuente única de verdad: /admin/brands (orden, logoCarrusel, carouselColor y glowColor)
  const effectiveBrands = [...brandsList]
    .filter((brand) => brand && brand.active !== false && !brand.deleted && !brand.isDeleted)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((brand) => {
      const cleanSlug = brand.slug || (brand.name ? brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : brand.id);
      const defaultCfg = BRAND_IDENTIFIERS[cleanSlug] || BRAND_IDENTIFIERS[brand.id] || {
        color: brand.colors?.accent || "#FF5E00",
        glow: "rgba(255, 94, 0, 0.7)",
        bgAura: "rgba(255, 94, 0, 0.15)",
        border: "rgba(255, 94, 0, 0.45)",
        badgeBg: "rgba(255, 94, 0, 0.12)",
        label: brand.name,
        category: brand.category || "Firma Oficial",
      };

      const contentOverride = content?.brandColors?.[cleanSlug] || content?.brandColors?.[brand.id] || {};

      const restColor =
        contentOverride.carouselColor ||
        brand.carouselColor ||
        (cleanSlug === "noxa" ? "#FF5E00" : "#9ca3af");

      const glowColor =
        contentOverride.glowColor ||
        brand.glowColor ||
        brand.colors?.accent ||
        defaultCfg.color ||
        "#FF5E00";

      const logoCarrusel =
        contentOverride.logoCarrusel !== undefined && contentOverride.logoCarrusel !== ""
          ? contentOverride.logoCarrusel
          : (brand.logoCarrusel || brand.logo || "");

      return {
        ...brand,
        slug: cleanSlug,
        carouselColor: restColor,
        glowColor: glowColor,
        logoCarrusel: logoCarrusel,
      };
    });

  // 4 repeticiones completas para bucle infinito perfecto, ligero y fluido
  const marqueeItems = [...effectiveBrands, ...effectiveBrands, ...effectiveBrands, ...effectiveBrands];

  // Detección reactiva de móvil y dispositivos táctiles
  useEffect(() => {
    const checkMobile = () => {
      const isMob = typeof window !== "undefined" && (
        window.innerWidth < 768 ||
        window.matchMedia("(hover: none)").matches ||
        /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
      );
      setIsMobileDevice(isMob);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Control de bucle infinito transparente
  const handleScrollWrap = useCallback(() => {
    const el = containerRef.current;
    if (!el || isWrappingRef.current) return;
    const singleCycleWidth = el.scrollWidth / 4;
    if (singleCycleWidth <= 10) return;

    // Si el usuario scrollea mucho hacia la derecha, retrocede 1 ciclo de forma invisible
    if (el.scrollLeft >= singleCycleWidth * 2.5) {
      isWrappingRef.current = true;
      el.scrollLeft -= singleCycleWidth;
      requestAnimationFrame(() => {
        isWrappingRef.current = false;
      });
    }
    // Si el usuario scrollea mucho hacia la izquierda, avanza 1 ciclo de forma invisible
    else if (el.scrollLeft <= singleCycleWidth * 0.5) {
      isWrappingRef.current = true;
      el.scrollLeft += singleCycleWidth;
      requestAnimationFrame(() => {
        isWrappingRef.current = false;
      });
    }
  }, []);

  // Inicializar en el ciclo 1 una vez montado
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const timer = setTimeout(() => {
      if (el && el.scrollWidth > 0) {
        el.scrollLeft = el.scrollWidth / 4;
      }
    }, 40);

    return () => clearTimeout(timer);
  }, []);

  // Motor de animación continua (Auto-Scroll) con acumulador de subpíxeles
  useEffect(() => {
    const autoScrollSpeed = 34; // px por segundo

    const loop = (currentTime) => {
      if (!lastTimeRef.current) lastTimeRef.current = currentTime;
      const dt = Math.min((currentTime - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = currentTime;

      const el = containerRef.current;
      if (el && !isInteractingRef.current) {
        scrollAccumulatorRef.current += autoScrollSpeed * dt;
        if (scrollAccumulatorRef.current >= 1) {
          const pxToScroll = Math.floor(scrollAccumulatorRef.current);
          el.scrollLeft += pxToScroll;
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
  }, [handleScrollWrap]);

  // Manejadores táctiles para móvil (Swiping voluntario y fluido con inercia nativa)
  const handleTouchStart = (e) => {
    isTouchingRef.current = true;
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
    isTouchingRef.current = false;
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    // Dejar margen generoso para que termine la inercia/momentum del scroll nativo antes de reactivar auto-scroll
    resumeTimeoutRef.current = setTimeout(() => {
      if (!isTouchingRef.current) {
        isInteractingRef.current = false;
      }
    }, 1800);

    setTimeout(() => {
      draggedRef.current = false;
    }, 150);
  };

  const handleScroll = () => {
    handleScrollWrap();
    // Prolongar la pausa si el usuario estaba interactuando o hay inercia táctil activa
    if (isInteractingRef.current || isTouchingRef.current) {
      if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
      resumeTimeoutRef.current = setTimeout(() => {
        if (!isTouchingRef.current) {
          isInteractingRef.current = false;
        }
      }, 1800);
    }
  };

  // Manejadores de arrastre con ratón para escritorio
  const handleMouseDown = (e) => {
    if (isEditMode) return;
    const el = containerRef.current;
    if (!el) return;
    isMouseDownRef.current = true;
    isInteractingRef.current = true;
    draggedRef.current = false;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollStartRef.current = el.scrollLeft;
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
  };

  const handleMouseMove = (e) => {
    if (!isMouseDownRef.current) return;
    const el = containerRef.current;
    if (!el) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startXRef.current) * 1.3;
    if (Math.abs(walk) > 4) {
      draggedRef.current = true;
    }
    el.scrollLeft = scrollStartRef.current - walk;
    handleScrollWrap();
  };

  const handleMouseUpOrLeave = () => {
    if (isMouseDownRef.current) {
      isMouseDownRef.current = false;
      if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
      resumeTimeoutRef.current = setTimeout(() => {
        isInteractingRef.current = false;
      }, 600);
      setTimeout(() => {
        draggedRef.current = false;
      }, 100);
    }
  };

  // Si no hay marcas en la base de datos y no estamos en modo edición, no renderizar carrusel
  if (!isEditMode && effectiveBrands.length === 0) {
    return null;
  }

  return (
    <section 
      aria-label="Carrusel de marcas oficiales"
      className="w-full m-0 py-8 sm:py-12 bg-white dark:bg-[#050507] border-t border-b border-neutral-200/80 dark:border-white/5 transition-colors duration-300 relative overflow-hidden select-none"
    >
      {/* Barra superior con encabezado editorial y enlace a /marcas */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5E00] animate-pulse shadow-[0_0_10px_#FF5E00]" />
          <div>
            <div className="flex items-center gap-2">
              <span
                contentEditable={isEditMode}
                suppressContentEditableWarning={true}
                onBlur={(e) => {
                  const val = e.currentTarget.innerText.trim();
                  if (val !== badgeText) onUpdateText("badge", val);
                }}
                className={`text-[11px] font-sans uppercase tracking-widest text-[#FF5E00] font-semibold block outline-none ${
                  isEditMode ? "hover:underline cursor-text" : ""
                }`}
              >
                {isEditMode ? badgeText : translate(badgeText)}
              </span>
              {pillText && (
                <span
                  contentEditable={isEditMode}
                  suppressContentEditableWarning={true}
                  onBlur={(e) => {
                    const val = e.currentTarget.innerText.trim();
                    if (val !== pillText) onUpdateText("pill", val);
                  }}
                  className={`text-[10px] font-sans px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300 hidden sm:inline-block outline-none tracking-wide ${
                    isEditMode ? "hover:underline cursor-text" : ""
                  }`}
                >
                  {isEditMode ? pillText : translate(pillText)}
                </span>
              )}
            </div>
            <h3
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onBlur={(e) => {
                const val = e.currentTarget.innerText.trim();
                if (val !== titleText) onUpdateText("title", val);
              }}
              className={`text-lg sm:text-xl font-heading italic font-extrabold uppercase text-neutral-900 dark:text-white tracking-tight transition-colors outline-none ${
                isEditMode ? "hover:outline-dashed hover:outline-1 hover:outline-[#FF5E00] rounded px-1 -mx-1 cursor-text" : ""
              }`}
            >
              {isEditMode ? titleText : translate(titleText)}
            </h3>
          </div>
        </div>

        <Link
          href={isEditMode ? "#" : (content?.linkUrl || "/marcas")}
          onClick={(e) => {
            if (isEditMode) {
              e.preventDefault();
              e.stopPropagation();
              onSelect();
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-neutral-500 hover:text-[#FF5E00] dark:text-gray-400 dark:hover:text-[#FF5E00] transition-colors group self-start sm:self-auto"
          title={translate("Ver el catálogo completo de marcas")}
        >
          <span
            contentEditable={isEditMode}
            suppressContentEditableWarning={true}
            onBlur={(e) => {
              const val = e.currentTarget.innerText.trim();
              if (val !== linkText) onUpdateText("linkText", val);
            }}
            className={`outline-none ${isEditMode ? "hover:underline cursor-text" : ""}`}
          >
            {isEditMode ? linkText : translate(linkText)}
          </span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform text-[#FF5E00]" />
        </Link>
      </div>

      {/* Contenedor del Marquee con máscaras degradadas laterales */}
      <div 
        className="relative w-full overflow-hidden marquee-wrapper py-2 sm:py-4"
        onMouseLeave={() => {
          setHoveredSlug(null);
          handleMouseUpOrLeave();
        }}
      >
        {/* Máscara de desvanecimiento izquierda */}
        <div 
          className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-36 bg-gradient-to-r from-white via-white/80 to-transparent dark:from-[#050507] dark:via-[#050507]/80 dark:to-transparent z-10 transition-colors duration-300" 
          aria-hidden="true" 
        />
        
        {/* Máscara de desvanecimiento derecha */}
        <div 
          className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-36 bg-gradient-to-l from-white via-white/80 to-transparent dark:from-[#050507] dark:via-[#050507]/80 dark:to-transparent z-10 transition-colors duration-300" 
          aria-hidden="true" 
        />

        {/* Pista scrollable y táctil nativa (permite deslizar voluntariamente con el dedo o ratón) */}
        <div 
          ref={containerRef}
          onScroll={handleScroll}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          className="marquee-scroll-container flex w-full overflow-x-auto overflow-y-hidden cursor-grab active:cursor-grabbing no-scrollbar py-2 touch-pan-x touch-pan-y"
          style={{
            WebkitOverflowScrolling: "touch",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            touchAction: "pan-x pan-y",
            overscrollBehaviorX: "contain",
          }}
        >
          <div className="flex w-max items-center marquee-track-inner shrink-0">
            {marqueeItems.map((brand, index) => {
              const defaultCfg = BRAND_IDENTIFIERS[brand.slug] || BRAND_IDENTIFIERS[brand.id] || {
                color: brand.glowColor || brand.colors?.accent || "#FF5E00",
                glow: "rgba(255, 94, 0, 0.7)",
                bgAura: "rgba(255, 94, 0, 0.15)",
                border: "rgba(255, 94, 0, 0.45)",
                badgeBg: "rgba(255, 94, 0, 0.12)",
                label: brand.name,
                category: brand.category || "Firma Oficial",
              };

              // Color en reposo configurable por marca (por defecto gris excepto NOXA)
              const restColor = brand.carouselColor || (brand.slug === "noxa" ? "#FF5E00" : "#9ca3af");
              // Color de resplandor neón configurable
              const glowColor = brand.glowColor || defaultCfg.color || "#FF5E00";

              const isThisHovered = hoveredSlug === brand.slug;
              const isAnyHovered = hoveredSlug !== null && !isMobile;
              // En móvil: logotipos SIEMPRE brillan y con su color neón activo
              const isGlowActive = isThisHovered || isMobile;

              return (
                <Link
                  key={`${brand.slug}-${index}`}
                  href={isEditMode ? "#" : `/marcas/${brand.slug}`}
                  prefetch={false}
                  onClick={(e) => {
                    if (isEditMode) {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelect();
                      return;
                    }
                    if (draggedRef.current) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  onMouseEnter={() => {
                    if (!isMobile) {
                      setHoveredSlug(brand.slug);
                      isInteractingRef.current = true;
                    }
                  }}
                  onMouseLeave={() => {
                    if (!isMobile) {
                      setHoveredSlug(null);
                      isInteractingRef.current = false;
                    }
                  }}
                  className="marquee-item group/item relative flex flex-col items-center justify-center px-4 sm:px-7 py-2 shrink-0 select-none touch-manipulation transition-all duration-300"
                  style={{
                    "--brand-color": glowColor,
                    "--brand-glow": glowColor,
                    "--brand-aura": defaultCfg.bgAura,
                    "--brand-border": defaultCfg.border,
                  }}
                  title={`${translate("Ver colección oficial de")} ${brand.name || defaultCfg.label}`}
                >
                  <div 
                    className={`marquee-content relative flex flex-col items-center justify-center px-3 sm:px-6 py-2 transition-all duration-300 ${
                      isThisHovered 
                        ? "scale-110 z-20" 
                        : isAnyHovered 
                        ? "opacity-35 grayscale" 
                        : "opacity-100 sm:opacity-85 sm:hover:opacity-100"
                    }`}
                  >
                    {/* Logotipo oficial de la marca: monocromático en reposo, brilla intensamente al tocar o hover */}
                    <div className="marquee-logo-wrapper relative z-10 flex items-center justify-center h-10 sm:h-12 w-28 sm:w-36 transition-all duration-300">
                      <div 
                        className="marquee-logo w-full h-full flex items-center justify-center transition-all duration-300"
                        style={{
                          color: isGlowActive ? glowColor : restColor,
                          filter: isGlowActive 
                            ? `drop-shadow(0 0 8px ${glowColor}) drop-shadow(0 0 16px ${glowColor})` 
                            : undefined,
                        }}
                      >
                        <BrandLogo 
                          slug={brand.slug} 
                          name={brand.name}
                          logoCarrusel={brand.logoCarrusel}
                          className="h-7 sm:h-8 w-auto max-w-[110px] sm:max-w-[130px] object-contain transition-all duration-300"
                          colorMode="currentColor"
                          color={isGlowActive ? glowColor : restColor}
                          style={{
                            color: isGlowActive ? glowColor : restColor,
                          }}
                        />
                      </div>
                    </div>

                    {/* Nombre de la marca con iluminación cromática y resplandor de texto */}
                    <div className="h-4 mt-2 flex items-center justify-center pointer-events-none transition-all duration-200">
                      <span 
                        className={`marquee-label text-[11px] font-mono font-bold uppercase tracking-wider whitespace-nowrap transition-all duration-200 flex items-center gap-1.5 ${
                          isGlowActive 
                            ? "opacity-100 translate-y-0" 
                            : "opacity-60 text-neutral-400 dark:text-neutral-500"
                        }`}
                        style={{
                          color: isGlowActive ? glowColor : restColor,
                          textShadow: isGlowActive 
                            ? `0 0 6px ${glowColor}, 0 0 14px ${glowColor}` 
                            : "none",
                        }}
                      >
                        <span 
                          className="w-1.5 h-1.5 rounded-full inline-block transition-all duration-200" 
                          style={{ 
                            backgroundColor: isGlowActive ? glowColor : restColor, 
                            boxShadow: isGlowActive ? `0 0 6px ${glowColor}` : "none" 
                          }}
                        />
                        <span>{brand.name || defaultCfg.label}</span>
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Estilos CSS específicos para scroll voluntario ocultando barras y resplandor permanente en móvil */}
      <style jsx>{`
        .marquee-scroll-container::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }

        .marquee-scroll-container {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
          will-change: scroll-position;
          -webkit-overflow-scrolling: touch !important;
          touch-action: pan-x pan-y !important;
          overscroll-behavior-x: contain;
        }

        /* En versión móvil y táctil: Logotipos SIEMPRE brillan con su color oficial y neón */
        @media (max-width: 639px), (hover: none) {
          .marquee-item {
            opacity: 1 !important;
          }
          .marquee-content {
            opacity: 1 !important;
          }
          .marquee-logo {
            color: var(--brand-color) !important;
            filter: drop-shadow(0 0 8px var(--brand-glow)) drop-shadow(0 0 16px var(--brand-color)) !important;
            opacity: 1 !important;
          }
          .marquee-label {
            opacity: 1 !important;
            color: var(--brand-color) !important;
            text-shadow: 0 0 6px var(--brand-glow), 0 0 12px var(--brand-color) !important;
          }
          .marquee-label span:first-child {
            background-color: var(--brand-color) !important;
            box-shadow: 0 0 6px var(--brand-color) !important;
          }
        }

        /* En escritorio: Efecto interactivo al pasar el ratón */
        @media (min-width: 640px) and (hover: hover) {
          .marquee-item:hover .marquee-logo {
            color: var(--brand-color) !important;
            filter: drop-shadow(0 0 10px var(--brand-glow)) drop-shadow(0 0 22px var(--brand-color)) !important;
            transform: scale(1.08);
          }

          .marquee-item:hover .marquee-label {
            opacity: 1 !important;
            color: var(--brand-color) !important;
            text-shadow: 0 0 8px var(--brand-glow), 0 0 18px var(--brand-color) !important;
            transform: translateY(0) !important;
          }

          .marquee-item:hover .marquee-label span:first-child {
            background-color: var(--brand-color) !important;
            box-shadow: 0 0 8px var(--brand-color) !important;
          }
        }
      `}</style>
    </section>
  );
}
