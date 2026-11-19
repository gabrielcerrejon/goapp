"use client";

import React, { useState, useEffect, useRef } from "react";
import { ShieldCheck, CheckCircle2 } from "lucide-react";

/**
 * BrandGuaranteeBadge
 * Elemento de Confianza y Autenticidad (Tipo B - Desacoplado)
 *
 * Muestra el distintivo solicitado de Marcas Originales, Autenticidad Garantizada
 * y Calidad y Confianza con ajuste automático e instantáneo de tema Claro / Oscuro.
 *
 * Cumple estrictamente con .agents/rules/decoupled-custom-elements.md:
 * - 100% autocontenido, sin imports desde el editor.
 * - Caja negra opaca para el builder.
 */
export default function BrandGuaranteeBadge({
  id = "brand_guarantee_badge",
  className = "",
  style = {},
  isDarkTheme: isDarkThemeProp,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
}) {
  const containerRef = useRef(null);
  const [isClientDark, setIsClientDark] = useState(true);

  useEffect(() => {
    const updateTheme = () => {
      if (typeof isDarkThemeProp === "boolean") {
        setIsClientDark(isDarkThemeProp);
        return;
      }
      if (typeof document !== "undefined") {
        const isDark = Boolean(
          containerRef.current?.closest(".dark") ||
          document.documentElement.classList.contains("dark")
        );
        setIsClientDark(isDark);
      }
    };

    updateTheme();

    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      const observer = new MutationObserver(updateTheme);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
      window.addEventListener("theme_changed", updateTheme);
      return () => {
        observer.disconnect();
        window.removeEventListener("theme_changed", updateTheme);
      };
    }
  }, [isDarkThemeProp]);

  // Colores dinámicos según el tema detectado
  const cardBg = isClientDark ? "#060A14" : "#FAF7F2";
  const textDark = isClientDark ? "#FFFFFF" : "#0A1128";
  const textBlack = isClientDark ? "#FFFFFF" : "#000000";
  const orangeBrand = "#FF5E00";

  return (
    <div
      ref={containerRef}
      id={id}
      className={`relative inline-block w-fit max-w-full select-none transition-colors duration-200 ${className}`}
      style={style}
      data-custom-element="brand-guarantee"
    >
      <div
        className="rounded-[20px] sm:rounded-[22px] border-2 sm:border-[2.5px] px-5 py-3 sm:px-6 sm:py-3.5 shadow-sm transition-colors duration-200 flex flex-col gap-2 items-center"
        style={{
          borderColor: orangeBrand,
          backgroundColor: cardBg,
        }}
      >
        {/* Bloque superior con los dos renglones de iconos y textos alineados */}
        <div className="flex flex-col gap-1.5 w-fit">
          {/* Línea 1: MARCAS ORIGINALES */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <ShieldCheck
              className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
              style={{ color: orangeBrand }}
              strokeWidth={2.4}
            />
            <span
              className="font-black tracking-wider text-[14px] sm:text-[16px] uppercase leading-none whitespace-nowrap transition-colors duration-200"
              style={{ color: textBlack }}
            >
              MARCAS ORIGINALES
            </span>
          </div>

          {/* Línea 2: AUTENTICIDAD GARANTIZADA */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <CheckCircle2
              className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
              style={{ color: orangeBrand }}
              strokeWidth={2.4}
            />
            <span
              className="font-black tracking-wider text-[14px] sm:text-[16px] uppercase leading-none whitespace-nowrap transition-colors duration-200"
              style={{ color: textDark }}
            >
              AUTENTICIDAD GARANTIZADA
            </span>
          </div>
        </div>

        {/* Línea 3: — CALIDAD Y CONFIANZA — */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-3 w-full pt-0.5">
          <span
            className="h-[2px] w-6 sm:w-8 rounded-full shrink-0"
            style={{ backgroundColor: orangeBrand }}
          />
          <span
            className="font-bold tracking-[0.16em] sm:tracking-[0.18em] text-[10.5px] sm:text-[11.5px] uppercase leading-none whitespace-nowrap transition-colors duration-200"
            style={{ color: textDark }}
          >
            CALIDAD Y CONFIANZA
          </span>
          <span
            className="h-[2px] w-6 sm:w-8 rounded-full shrink-0"
            style={{ backgroundColor: orangeBrand }}
          />
        </div>
      </div>
    </div>
  );
}
