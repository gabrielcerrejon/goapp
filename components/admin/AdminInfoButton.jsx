"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * Botón cuadrado "i" estilo CoruxWeb para revelar información técnica,
 * estado de integraciones (Stripe / Sendcloud), IDs o ayudas contextuales
 * bajo demanda, manteniendo las vistas del admin limpias y enfocadas en lo esencial.
 */
export default function AdminInfoButton({
  title = "Información",
  subtitle = "",
  items = [],
  children = null,
  statusTone = "neutral", // "neutral" | "ok" | "warn" | "error"
  size = "sm", // "xs" | "sm" | "md"
  align = "right", // "left" | "right" | "center"
  widthClass = "w-80 sm:w-96",
  ariaLabel = "Ver información y detalles",
  badgeText = "",
  variant = "light", // "light" | "dark"
  className = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const estimatedWidth = Math.min(384, vw - margin * 2);

    let left = rect.right - estimatedWidth;
    if (align === "left") {
      left = rect.left;
    } else if (align === "center") {
      left = rect.left + rect.width / 2 - estimatedWidth / 2;
    }
    left = Math.max(margin, Math.min(left, vw - estimatedWidth - margin));

    const spaceBelow = vh - rect.bottom;
    const placeAbove = spaceBelow < 260 && rect.top > spaceBelow;

    setCoords({
      top: placeAbove ? undefined : rect.bottom + 8,
      bottom: placeAbove ? vh - rect.top + 8 : undefined,
      left,
      maxHeight: Math.max(200, (placeAbove ? rect.top : spaceBelow) - 20),
      transformOrigin: `${placeAbove ? "bottom" : "top"} ${align === "left" ? "left" : "right"}`,
    });
  }, [align]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    const handlePointerDown = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        panelRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleReposition = () => updatePosition();

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const sizeStyles =
    size === "xs"
      ? "w-6 h-6 rounded-md text-[11px]"
      : size === "md"
      ? "w-8 h-8 rounded-md text-xs"
      : "w-7 h-7 rounded-md text-xs";

  const isDarkVariant = variant === "dark";

  const buttonTheme = isDarkVariant
    ? isOpen
      ? "bg-white text-neutral-950 border-white"
      : "bg-white/[0.08] text-neutral-200 border-white/15 hover:bg-white/[0.14] hover:border-white/30 hover:text-white"
    : isOpen
    ? "bg-neutral-950 text-white border-neutral-950"
    : "bg-white/55 text-slate-500 border-black/[0.08] hover:bg-white/90 hover:border-black/15 hover:text-slate-950 backdrop-blur-md";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        title={title}
        className={`relative inline-flex items-center justify-center shrink-0 border font-serif italic font-bold select-none cursor-pointer corux-tactile transition-colors ${sizeStyles} ${buttonTheme} ${className}`}
      >
        <span className="leading-none tracking-tight">i</span>
        {badgeText ? (
          <span className="ml-1 font-sans not-italic text-[10px] font-semibold tracking-normal">
            {badgeText}
          </span>
        ) : null}
      </button>

      {isOpen &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              maxHeight: `${coords.maxHeight}px`,
              transformOrigin: coords.transformOrigin,
              zIndex: 9999,
            }}
            className={`${widthClass} max-w-[calc(100vw-24px)] overflow-y-auto corux-popover-enter rounded-2xl p-1.5 border backdrop-blur-2xl ${
              isDarkVariant
                ? "bg-neutral-900/90 border-white/15 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] text-white"
                : "bg-white/80 border-white/95 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.18),0_4px_16px_-4px_rgba(15,23,42,0.08)] text-slate-900"
            }`}
          >
            <div
              className={`rounded-[12px] p-3.5 sm:p-4 border ${
                isDarkVariant
                  ? "bg-neutral-950/90 border-white/10"
                  : "bg-white/92 border-slate-200/70"
              }`}
            >
              {/* Header del popover */}
              <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-200/60">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-md border font-serif italic font-bold text-[11px] shrink-0 ${
                        isDarkVariant
                          ? "bg-white/10 border-white/20 text-white"
                          : "bg-slate-900 text-white border-slate-900"
                      }`}
                    >
                      i
                    </span>
                    <h4
                      className={`text-xs font-bold uppercase tracking-[0.08em] truncate ${
                        isDarkVariant ? "text-white" : "text-slate-900"
                      }`}
                    >
                      {title}
                    </h4>
                  </div>
                  {subtitle ? (
                    <p
                      className={`text-[11px] mt-1 leading-relaxed ${
                        isDarkVariant ? "text-neutral-400" : "text-slate-500"
                      }`}
                    >
                      {subtitle}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Cerrar información"
                  className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isDarkVariant
                      ? "text-neutral-400 hover:text-white hover:bg-white/10"
                      : "text-slate-400 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Lista clave-valor compacta */}
              {Array.isArray(items) && items.length > 0 && (
                <dl className="mt-2.5 space-y-2 text-xs">
                  {items.map((item, idx) => {
                    if (!item || (item.value === undefined && !item.node)) return null;
                    const toneColors = {
                      ok: isDarkVariant
                        ? "text-emerald-300 bg-emerald-500/15 border-emerald-500/30"
                        : "text-emerald-800 bg-emerald-50 border-emerald-200/80",
                      warn: isDarkVariant
                        ? "text-amber-300 bg-amber-500/15 border-amber-500/30"
                        : "text-amber-800 bg-amber-50 border-amber-200/80",
                      error: isDarkVariant
                        ? "text-rose-300 bg-rose-500/15 border-rose-500/30"
                        : "text-rose-800 bg-rose-50 border-rose-200/80",
                    };
                    const badgeStyle = item.tone ? toneColors[item.tone] : "";
                    return (
                      <div
                        key={item.label || idx}
                        className="flex items-start justify-between gap-3 py-1 border-b border-slate-100 last:border-b-0"
                      >
                        <dt
                          className={`text-[11px] font-medium shrink-0 ${
                            isDarkVariant ? "text-neutral-400" : "text-slate-500"
                          }`}
                        >
                          {item.label}
                        </dt>
                        <dd
                          className={`text-right min-w-0 break-words ${
                            item.mono ? "font-mono text-[11px]" : "text-xs font-semibold"
                          } ${isDarkVariant ? "text-neutral-100" : "text-slate-800"}`}
                        >
                          {item.node ? (
                            item.node
                          ) : badgeStyle ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeStyle}`}
                            >
                              {item.value}
                            </span>
                          ) : (
                            item.value
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}

              {/* Contenido personalizado (ej. StripeStatusBanner, botones Sync, CSV, etc.) */}
              {children ? <div className="mt-3 space-y-2.5">{children}</div> : null}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
