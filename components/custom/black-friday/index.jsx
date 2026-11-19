"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { ArrowUpRight, Zap, ShieldCheck, Pause, Play, Sparkles } from "lucide-react";
import LocalizedLink from "@/components/shared/LocalizedLink";
import { useCurrency } from "@/contexts/CurrencyContext";
import { getDevicePerformanceTier } from "@/lib/motion/performance";

const SAFE_EXTERNAL_ORIGIN_BASE = "https://corux.local";
const SIGNAL_ACCENT = "#FF5E00";

function getSafeImageSrc(src) {
  if (!src || typeof src !== "string") return "";
  const trimmed = src.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const parsed = new URL(trimmed, SAFE_EXTERNAL_ORIGIN_BASE);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return "";
  }
  return "";
}

function resolveProductHref(product) {
  if (!product) return "/categories";
  const identifier = product.sku
    ? String(product.sku).trim().toLowerCase()
    : product.slug
      ? String(product.slug).trim()
      : "";
  return identifier ? `/products/${encodeURIComponent(identifier)}` : "/categories";
}

function getPositiveCents(val) {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Calcula el cierre de la ventana activa de Black Friday / Cyber Week
 * (4º viernes de noviembre + fin del lunes siguiente a las 23:59:59).
 * Si ya pasó en el año en curso, apunta automáticamente a la siguiente edición.
 */
function getNextBlackFridayEnd(nowMs) {
  const now = new Date(nowMs);
  const resolveCyberEndForYear = (year) => {
    const novFirst = new Date(year, 10, 1); // Noviembre = 10
    const dayOfWeek = novFirst.getDay(); // 0 dom .. 5 vie
    const offsetToFriday = (5 - dayOfWeek + 7) % 7;
    const fourthFridayDate = 1 + offsetToFriday + 21;
    // Ventana extendida hasta el cierre del Cyber Monday (3 días después)
    return new Date(year, 10, fourthFridayDate + 3, 23, 59, 59, 999).getTime();
  };

  let target = resolveCyberEndForYear(now.getFullYear());
  if (nowMs >= target) {
    target = resolveCyberEndForYear(now.getFullYear() + 1);
  }
  return target;
}

function computeCountdown(nowMs) {
  const target = getNextBlackFridayEnd(nowMs);
  const diff = Math.max(0, target - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

const FALLBACK_DROP_PILLARS = [
  {
    id: "drop-archive",
    tag: "01 // ARCHIVO",
    title: "Prendas de Culto",
    subtitle: "Selección curada en stock",
    href: "/categories",
  },
  {
    id: "drop-footwear",
    tag: "02 // CALZADO",
    title: "Ediciones Técnicas",
    subtitle: "Siluetas icónicas disponibles",
    href: "/categories",
  },
  {
    id: "drop-dispatch",
    tag: "03 // EXPRÉS",
    title: "Salida 24–48h",
    subtitle: "Garantía y devolución 14 días",
    href: "/shipping",
  },
];

/**
 * BlackFridayEditorialSection
 * Elemento Complejo Desacoplado (Tipo B) - Minimalismo Editorial Arquitectónico
 *
 * Cumple con .agents/rules/decoupled-custom-elements.md:
 * - 100% autocontenido en components/custom/black-friday/.
 * - Sin importaciones del editor (components/admin, components/builder, lib/builder).
 * - Adaptación reactiva automática al tema Claro / Oscuro y control de movimiento reducido.
 */
export default function BlackFridayEditorialSection({
  id = "sec_black_friday_canonical",
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  sharedData = null,
  selectedProductIds = [],
  isDarkTheme: isDarkThemeProp = undefined,
  className = "",
}) {
  const { formatCurrency } = useCurrency();
  const isEditMode = mode === "edit";
  const isMobileViewport = viewport === "mobile";
  const isTabletViewport = viewport === "tablet";

  const containerRef = useRef(null);
  const boundsRef = useRef({ left: 0, top: 0, width: 1, height: 1 });

  const [isClientDark, setIsClientDark] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isLowTier, setIsLowTier] = useState(false);
  const [isAmbientPaused, setIsAmbientPaused] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [countdown, setCountdown] = useState({
    days: "--",
    hours: "--",
    minutes: "--",
    seconds: "--",
  });
  const [pointer, setPointer] = useState({ x: 50, y: 50, active: false });
  const [pulseBoost, setPulseBoost] = useState(false);
  const [vaultRevealed, setVaultRevealed] = useState(false);

  // Sincronización reactiva de tema (Claro / Oscuro)
  useEffect(() => {
    const syncTheme = () => {
      if (typeof isDarkThemeProp === "boolean") {
        setIsClientDark(isDarkThemeProp);
        return;
      }
      if (typeof document !== "undefined") {
        const darkActive = Boolean(
          containerRef.current?.closest(".dark") ||
            document.documentElement.classList.contains("dark")
        );
        setIsClientDark(darkActive);
      }
    };

    syncTheme();

    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      const observer = new MutationObserver(syncTheme);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
      window.addEventListener("theme_changed", syncTheme);
      return () => {
        observer.disconnect();
        window.removeEventListener("theme_changed", syncTheme);
      };
    }
  }, [isDarkThemeProp]);

  const effectiveDark =
    sharedData?.isSectionBgDark !== undefined
      ? Boolean(sharedData.isSectionBgDark)
      : isDarkThemeProp !== undefined
        ? Boolean(isDarkThemeProp)
        : sharedData?.isDarkTheme !== undefined
          ? Boolean(sharedData.isDarkTheme)
          : isClientDark;

  // Preferencia de movimiento reducido y tier GPU
  useEffect(() => {
    setIsMounted(true);
    if (typeof window === "undefined") return;

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq) {
      setPrefersReducedMotion(mq.matches);
      const onChange = (e) => setPrefersReducedMotion(e.matches);
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", onChange);
      }
      setIsLowTier(getDevicePerformanceTier() === "low");
      return () => {
        if (typeof mq.removeEventListener === "function") {
          mq.removeEventListener("change", onChange);
        }
      };
    }
    setIsLowTier(getDevicePerformanceTier() === "low");
  }, []);

  // Reloj de cuenta atrás en cliente (evita mismatch SSR y respeta pausa)
  useEffect(() => {
    if (!isMounted) return;
    setCountdown(computeCountdown(Date.now()));
    if (isAmbientPaused) return;

    const interval = setInterval(() => {
      setCountdown(computeCountdown(Date.now()));
    }, 1000);

    return () => clearInterval(interval);
  }, [isMounted, isAmbientPaused]);

  const hasManualProductSelection =
    Array.isArray(selectedProductIds) && selectedProductIds.length > 0;

  const featuredDropProducts = useMemo(() => {
    const pool = Array.isArray(sharedData?.allProducts) ? sharedData.allProducts : [];
    const active = pool.filter((p) => p && p.active !== false);
    if (active.length === 0) return [];

    if (hasManualProductSelection) {
      const picked = selectedProductIds
        .map((pid) =>
          active.find(
            (p) =>
              String(p.id) === String(pid) ||
              (p.sku && String(p.sku) === String(pid)) ||
              (p.slug && String(p.slug) === String(pid))
          )
        )
        .filter(Boolean);
      return picked;
    }

    // Sin selección manual: prioriza productos con descuento real o marcados como destacados
    const ranked = [...active].sort((a, b) => {
      const aOrig = Number(a.originalPrice ?? a.compareAtPrice);
      const bOrig = Number(b.originalPrice ?? b.compareAtPrice);
      const aHasDiscount = aOrig > Number(a.price) ? 1 : 0;
      const bHasDiscount = bOrig > Number(b.price) ? 1 : 0;
      if (bHasDiscount !== aHasDiscount) return bHasDiscount - aHasDiscount;
      const aFeat = a.featured === true || a.featured === "true" || a.featured === 1 ? 1 : 0;
      const bFeat = b.featured === true || b.featured === "true" || b.featured === 1 ? 1 : 0;
      return bFeat - aFeat;
    });

    return ranked.slice(0, 3);
  }, [sharedData?.allProducts, hasManualProductSelection, selectedProductIds]);

  const activeCatalogCount = useMemo(() => {
    const pool = Array.isArray(sharedData?.allProducts) ? sharedData.allProducts : [];
    return pool.filter((p) => p && p.active !== false).length;
  }, [sharedData?.allProducts]);

  const updateBounds = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    boundsRef.current = {
      left: rect.left,
      top: rect.top,
      width: rect.width || 1,
      height: rect.height || 1,
    };
  }, []);

  const handlePointerEnter = useCallback(() => {
    if (prefersReducedMotion || isLowTier || isAmbientPaused) return;
    updateBounds();
  }, [prefersReducedMotion, isLowTier, isAmbientPaused, updateBounds]);

  const handlePointerMove = useCallback(
    (e) => {
      if (prefersReducedMotion || isLowTier || isAmbientPaused) return;
      const b = boundsRef.current;
      const relX = ((e.clientX - b.left) / b.width) * 100;
      const relY = ((e.clientY - b.top) / b.height) * 100;
      setPointer({
        x: Math.max(0, Math.min(100, relX)),
        y: Math.max(0, Math.min(100, relY)),
        active: true,
      });
    },
    [prefersReducedMotion, isLowTier, isAmbientPaused]
  );

  const handlePointerLeave = useCallback(() => {
    setPointer((prev) => ({ ...prev, active: false }));
  }, []);

  const triggerVaultPulse = useCallback(
    (e) => {
      if (isEditMode) {
        e.stopPropagation();
        onSelect?.();
      }
      setVaultRevealed((prev) => !prev);
      setPulseBoost(true);
      setTimeout(() => setPulseBoost(false), 520);
    },
    [isEditMode, onSelect]
  );

  const handleNavigationClick = useCallback(
    (e) => {
      if (isEditMode) {
        e.preventDefault();
        e.stopPropagation();
        onSelect?.();
      }
    },
    [isEditMode, onSelect]
  );

  const sectionBgClass = effectiveDark
    ? "bg-[#07080D] text-white border-white/[0.08]"
    : "bg-[var(--main-bg,#ffffff)] text-neutral-950 border-neutral-900/[0.08]";

  const outerShellClass = effectiveDark
    ? "bg-white/[0.04] ring-white/[0.10]"
    : "bg-neutral-900/[0.03] ring-neutral-900/[0.07]";

  const innerCoreClass = effectiveDark
    ? "bg-[#0C0E14] border-white/[0.08]"
    : "bg-white border-neutral-200/80";

  const mutedTextClass = effectiveDark ? "text-neutral-400" : "text-neutral-600";
  const faintTextClass = effectiveDark ? "text-neutral-500" : "text-neutral-500";
  const hairlineClass = effectiveDark ? "border-white/[0.08]" : "border-neutral-900/[0.08]";

  const splitLayoutClass = isMobileViewport
    ? "grid-cols-1 gap-8"
    : isTabletViewport
      ? "grid-cols-1 gap-8"
      : "grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center";

  const motionAllowed = !prefersReducedMotion && !isAmbientPaused;

  return (
    <section
      ref={containerRef}
      id={id}
      data-custom-element="black-friday"
      aria-label="Edición Black Friday"
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={
        isEditMode
          ? (e) => {
              e.stopPropagation();
              onSelect?.();
            }
          : undefined
      }
      className={`relative w-full overflow-hidden border-y transition-colors duration-300 select-none ${sectionBgClass} ${className}`}
    >
      {/* Foco especular sutil al cursor (compositor puro, sin blur en nodos scrollables) */}
      {motionAllowed && !isLowTier && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: pointer.active || pulseBoost ? 1 : 0.45,
            background: `radial-gradient(620px circle at ${pointer.x}% ${pointer.y}%, rgba(255, 94, 0, ${
              pulseBoost ? (effectiveDark ? 0.16 : 0.11) : effectiveDark ? 0.09 : 0.055
            }), transparent 62%)`,
          }}
        />
      )}

      {/* Línea láser superior minimalista de respuesta táctil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] origin-left transition-transform duration-700 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${SIGNAL_ACCENT} 50%, transparent 100%)`,
          transform: pulseBoost || vaultRevealed ? "scaleX(1)" : "scaleX(0.28)",
          opacity: pulseBoost || vaultRevealed ? 0.95 : 0.5,
        }}
      />

      <div
        className={`relative z-10 max-w-[1360px] mx-auto ${
          isMobileViewport ? "px-4 py-12" : "px-4 sm:px-8 lg:px-12 py-16 sm:py-22 lg:py-24"
        }`}
      >
        <div className={`grid ${splitLayoutClass}`}>
          {/* COLUMNA IZQUIERDA: Declaración Editorial + Cronómetro de Precisión + CTA */}
          <div className={isMobileViewport || isTabletViewport ? "space-y-6" : "lg:col-span-6 space-y-7"}>
            {/* Fila superior: Micro-estado live + control de pausa accesible */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  {motionAllowed && (
                    <span
                      className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping"
                      style={{ backgroundColor: SIGNAL_ACCENT, animationDuration: "2.4s" }}
                    />
                  )}
                  <span
                    className="relative inline-flex rounded-full h-2 w-2"
                    style={{ backgroundColor: SIGNAL_ACCENT }}
                  />
                </span>
                <span className={`font-mono text-[10px] font-semibold uppercase tracking-[0.22em] ${mutedTextClass}`}>
                  BLACK FRIDAY // ARCHIVE DROP
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAmbientPaused((prev) => !prev);
                }}
                aria-label={isAmbientPaused ? "Reanudar movimiento visual" : "Pausar movimiento visual"}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] font-mono uppercase tracking-[0.16em] transition-colors duration-200 active:scale-[0.97] ${hairlineClass} ${mutedTextClass} ${
                  effectiveDark ? "hover:bg-white/[0.06] hover:text-white" : "hover:bg-neutral-900/[0.05] hover:text-neutral-950"
                }`}
              >
                {isAmbientPaused ? (
                  <>
                    <Play className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>Animar</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>Pausar</span>
                  </>
                )}
              </button>
            </div>

            {/* Titular Monumental Editorial */}
            <div className="space-y-3">
              <h2
                className={`font-bold tracking-[-0.04em] leading-[0.94] uppercase ${
                  isMobileViewport
                    ? "text-4xl"
                    : "text-4xl sm:text-5xl lg:text-6xl xl:text-[4.25rem]"
                }`}
                style={{ fontFamily: "var(--font-space-grotesk), 'Space Grotesk', sans-serif" }}
              >
                <span className="block">BLACK</span>
                <span className="inline-flex items-baseline gap-3">
                  <span>FRIDAY</span>
                  <span
                    className="font-mono text-xs sm:text-sm tracking-[0.18em] font-semibold align-baseline"
                    style={{ color: SIGNAL_ACCENT }}
                  >
                    EDITION
                  </span>
                </span>
              </h2>

              <p className={`text-sm sm:text-[15px] leading-relaxed max-w-md ${mutedTextClass}`}>
                Piezas seleccionadas de archivo, calzado técnico y streetwear oficial con rotación limitada por ventana temporal.
              </p>
            </div>

            {/* Cronómetro Tabular Minimalista */}
            <div
              role="timer"
              aria-label="Cuenta atrás Black Friday"
              className={`grid grid-cols-4 gap-2 sm:gap-3 max-w-md`}
            >
              {[
                { label: "Días", value: countdown.days },
                { label: "Hrs", value: countdown.hours },
                { label: "Min", value: countdown.minutes },
                { label: "Seg", value: countdown.seconds, accent: true },
              ].map((slot) => (
                <div
                  key={slot.label}
                  className={`rounded-xl border px-3 py-2.5 sm:py-3 flex flex-col justify-between transition-colors duration-200 ${hairlineClass} ${
                    effectiveDark ? "bg-white/[0.025]" : "bg-neutral-900/[0.02]"
                  }`}
                >
                  <span
                    className="font-mono text-xl sm:text-2xl font-bold tracking-tight tabular-nums leading-none"
                    style={slot.accent ? { color: SIGNAL_ACCENT } : undefined}
                  >
                    {slot.value}
                  </span>
                  <span className={`mt-1.5 font-mono text-[9px] uppercase tracking-[0.2em] ${faintTextClass}`}>
                    {slot.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Llamada a la Acción Táctil (Button-in-Button Architecture) */}
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <LocalizedLink
                href="/categories"
                onClick={handleNavigationClick}
                className={`group inline-flex items-center gap-3 pl-5 pr-2 py-2 rounded-full text-xs font-semibold tracking-wide transition-[transform,background-color] duration-200 [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] ${
                  effectiveDark
                    ? "bg-white text-neutral-950 hover:bg-neutral-200"
                    : "bg-neutral-950 text-white hover:bg-neutral-800"
                }`}
              >
                <span>Explorar Selección</span>
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform duration-300 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:scale-105 ${
                    effectiveDark ? "bg-neutral-950/10 text-neutral-950" : "bg-white/15 text-white"
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </LocalizedLink>

              <div className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${mutedTextClass}`}>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: SIGNAL_ACCENT }} aria-hidden="true" />
                <span>Stock verificado · Envío 24/48h</span>
              </div>
            </div>
          </div>

          {/* COLUMNA DERECHA: Bóveda Dopamínica Double-Bezel + Radar de Drops */}
          <div className={isMobileViewport || isTabletViewport ? "space-y-4" : "lg:col-span-6 space-y-4"}>
            {/* Tarjeta Principal Interactiva Double-Bezel */}
            <div className={`rounded-2xl p-1.5 ring-1 transition-colors duration-300 ${outerShellClass}`}>
              <div
                className={`relative overflow-hidden rounded-[calc(1rem-0.375rem)] border p-5 sm:p-6 transition-colors duration-300 ${innerCoreClass}`}
              >
                {/* Barrido cinético al activar pulso */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                  style={{
                    opacity: pulseBoost ? 1 : 0,
                    background:
                      "radial-gradient(circle at 80% 20%, rgba(255, 94, 0, 0.22), transparent 65%)",
                  }}
                />

                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: SIGNAL_ACCENT }}>
                      <Zap className="w-3 h-3" aria-hidden="true" />
                      Acceso Prioritario
                    </span>
                    <h3 className="text-base sm:text-lg font-bold tracking-tight">
                      {vaultRevealed ? "Ventaja Black Activada" : "Pulso de Temporada Black"}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={triggerVaultPulse}
                    aria-pressed={vaultRevealed}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-[transform,background-color,border-color] duration-200 [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] active:scale-[0.97] ${hairlineClass} ${
                      vaultRevealed
                        ? "border-[#FF5E00]/50 bg-[#FF5E00]/10 text-[#FF5E00]"
                        : effectiveDark
                          ? "bg-white/[0.04] text-white hover:bg-white/[0.09]"
                          : "bg-neutral-900/[0.04] text-neutral-950 hover:bg-neutral-900/[0.08]"
                    }`}
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>{vaultRevealed ? "Activo" : "Activar"}</span>
                  </button>
                </div>

                {/* Métricas minimalistas / Revelación interactiva */}
                <div className={`relative z-10 mt-5 pt-4 border-t grid grid-cols-3 gap-3 ${hairlineClass}`}>
                  <div>
                    <span className={`block font-mono text-[9px] uppercase tracking-[0.18em] ${faintTextClass}`}>
                      Catálogo
                    </span>
                    <span className="mt-1 block text-sm sm:text-base font-bold tabular-nums">
                      {activeCatalogCount > 0 ? `${activeCatalogCount} piezas` : "Colección 26"}
                    </span>
                  </div>
                  <div>
                    <span className={`block font-mono text-[9px] uppercase tracking-[0.18em] ${faintTextClass}`}>
                      Despacho
                    </span>
                    <span className="mt-1 block text-sm sm:text-base font-bold tabular-nums">
                      24 – 48h
                    </span>
                  </div>
                  <div>
                    <span className={`block font-mono text-[9px] uppercase tracking-[0.18em] ${faintTextClass}`}>
                      Garantía
                    </span>
                    <span className="mt-1 block text-sm sm:text-base font-bold tabular-nums" style={vaultRevealed ? { color: SIGNAL_ACCENT } : undefined}>
                      {vaultRevealed ? "14D Free" : "14 Días"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tira de Productos Reales del Catálogo o Pilares Fallback (sin precios inventados) */}
            <div
              className={`grid ${
                isMobileViewport
                  ? "grid-cols-1 gap-2.5"
                  : featuredDropProducts.length === 1
                    ? "grid-cols-1 gap-3"
                    : featuredDropProducts.length === 2 || featuredDropProducts.length === 4
                      ? "grid-cols-2 gap-3"
                      : "grid-cols-3 gap-3"
              }`}
            >
              {featuredDropProducts.length > 0
                ? featuredDropProducts.map((product, idx) => {
                    const thumb = getSafeImageSrc(product.image || product.images?.[0]);
                    const rawPriceCents = getPositiveCents(product.price);
                    const rawCompareCents = getPositiveCents(
                      product.originalPrice ?? product.compareAtPrice
                    );
                    const formattedPrice =
                      rawPriceCents !== null ? formatCurrency(rawPriceCents) : null;
                    const formattedCompare =
                      rawPriceCents !== null &&
                      rawCompareCents !== null &&
                      rawCompareCents > rawPriceCents
                        ? formatCurrency(rawCompareCents)
                        : null;
                    const href = resolveProductHref(product);

                    return (
                      <LocalizedLink
                        key={product.id || product.sku || idx}
                        href={href}
                        onClick={handleNavigationClick}
                        className={`group rounded-2xl p-1 ring-1 transition-transform duration-300 [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] ${outerShellClass} ${
                          motionAllowed ? "hover:-translate-y-0.5" : ""
                        }`}
                      >
                        <div className={`h-full rounded-[calc(1rem-0.25rem)] border p-2.5 flex ${isMobileViewport ? "flex-row items-center gap-3" : "flex-col justify-between gap-2.5"} ${innerCoreClass}`}>
                          <div className={`${isMobileViewport ? "w-14 h-14 shrink-0" : "w-full aspect-square"} rounded-lg overflow-hidden ${effectiveDark ? "bg-white/[0.04]" : "bg-neutral-100"}`}>
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={product.name || "Drop Black Friday"}
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-500 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-mono text-[10px] uppercase tracking-widest opacity-50">
                                DROP
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
                            <p className="text-xs font-semibold truncate">{product.name}</p>
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                {formattedPrice && (
                                  <span className="font-mono text-xs font-bold tabular-nums">
                                    {formattedPrice}
                                  </span>
                                )}
                                {formattedCompare && (
                                  <span className={`font-mono text-[10px] line-through tabular-nums ${faintTextClass}`}>
                                    {formattedCompare}
                                  </span>
                                )}
                              </div>
                              <ArrowUpRight
                                className="w-3.5 h-3.5 shrink-0 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                                style={{ color: SIGNAL_ACCENT }}
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        </div>
                      </LocalizedLink>
                    );
                  })
                : FALLBACK_DROP_PILLARS.map((pillar) => (
                    <LocalizedLink
                      key={pillar.id}
                      href={pillar.href}
                      onClick={handleNavigationClick}
                      className={`group rounded-2xl p-1 ring-1 transition-transform duration-300 [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] ${outerShellClass} ${
                        motionAllowed ? "hover:-translate-y-0.5" : ""
                      }`}
                    >
                      <div className={`h-full rounded-[calc(1rem-0.25rem)] border p-3.5 flex flex-col justify-between gap-4 ${innerCoreClass}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-mono text-[9px] uppercase tracking-[0.18em] ${faintTextClass}`}>
                            {pillar.tag}
                          </span>
                          <ArrowUpRight
                            className="w-3.5 h-3.5 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                            style={{ color: SIGNAL_ACCENT }}
                            aria-hidden="true"
                          />
                        </div>
                        <div>
                          <p className="text-xs font-bold tracking-tight">{pillar.title}</p>
                          <p className={`text-[11px] mt-0.5 leading-snug ${mutedTextClass}`}>
                            {pillar.subtitle}
                          </p>
                        </div>
                      </div>
                    </LocalizedLink>
                  ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
