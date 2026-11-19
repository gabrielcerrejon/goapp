"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { MoveVertical, AlertCircle, Sparkles } from "lucide-react";
import { normalizeSection } from "@/lib/builder/viewport";

/**
 * SectionDividerHandle
 * Manejador de frontera y ajuste de altura entre secciones dentro del editor.
 * Permite estrechar secciones libremente (incluso con imágenes de fondo o hero)
 * recortando la imagen de arriba y de abajo tanto como se desee,
 * protegiendo los elementos contenidos con un tope matemático de reducción.
 */
export default function SectionDividerHandle({
  section,
  nextSection = null,
  isTopHandle = false,
  viewport = "desktop",
  selectedId = null,
  selectedType = null,
  onSelect = () => {},
  onUpdateSection = () => {},
  sharedData = {},
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isAtLimit, setIsAtLimit] = useState(false);
  const [liveHeight, setLiveHeight] = useState(null);
  const [liveSpacing, setLiveSpacing] = useState(null);
  const handleRootRef = useRef(null);

  const isMobile = viewport === "mobile";
  const vpKey = isMobile ? "mobile" : "desktop";

  // Determinar qué elemento o sección está seleccionada actualmente
  const isUpperSelected = selectedType === "section" && selectedId === section?.id;
  const isLowerSelected = Boolean(nextSection && selectedType === "section" && selectedId === nextSection?.id);
  const isDividerSelected = selectedType === "divider" && selectedId === section?.id;

  // Lado activo:
  // - isTopHandle: siempre actúa sobre el borde superior de la primera sección
  // - isLowerSelected: actúa sobre el borde superior de la sección inferior
  // - isUpperSelected o por defecto: actúa sobre el borde inferior de la sección superior (estrechar sección)
  let activeSide = null;
  if (isTopHandle) {
    activeSide = "first_top";
  } else if (isLowerSelected) {
    activeSide = "lower_top";
  } else {
    activeSide = "upper_bottom";
  }

  // Nombres descriptivos de las secciones
  const upperName = section?.name || section?.type || "Sección superior";
  const lowerName = nextSection?.name || nextSection?.type || "Sección inferior";

  // Manejo de drag interactivo a 60fps con cálculo de tope de reducción
  const handleMouseDown = (e) => {
    e.preventDefault();
    e.stopPropagation();

    let didMove = false;
    const startX = e.clientX;
    const startY = e.clientY;

    // Detectar factor de escala del simulador (zoom / transform scale de portátil o móvil)
    let scaleFactor = 1;
    if (handleRootRef.current) {
      const scaledAncestor = handleRootRef.current.closest("[data-canvas-scale]");
      if (scaledAncestor) {
        const parsedScale = parseFloat(scaledAncestor.getAttribute("data-canvas-scale"));
        if (!Number.isNaN(parsedScale) && parsedScale > 0.05) {
          scaleFactor = parsedScale;
        }
      }
    }

    const targetSide = activeSide || "upper_bottom";
    const normUpper = section ? normalizeSection(section) : null;
    const normLower = nextSection ? normalizeSection(nextSection) : null;

    setIsDragging(true);
    setIsAtLimit(false);

    // =========================================================================
    // CASO 1: FRONTERA INFERIOR DE LA SECCIÓN SUPERIOR (ESTRECHAR ALTURA / FONDO)
    // =========================================================================
    if (targetSide === "upper_bottom" && section) {
      const secDom = document.getElementById(section.id) ||
        handleRootRef.current?.closest?.("section") ||
        document.querySelector(`[data-section-id="${section.id}"]`);

      if (!secDom) {
        setIsDragging(false);
        return;
      }

      const secRect = secDom.getBoundingClientRect();
      const startH = Math.round(secRect.height / scaleFactor);
      const startPt = normUpper?.viewports?.[vpKey]?.paddingTop ?? 44;

      // CALCULAR TOPE DE REDUCCIÓN: inspeccionar solo elementos visuales de contenido real
      const candidates = secDom.querySelectorAll(
        '[data-builder-element="true"], [data-editable="block"], [data-element-id], ' +
          'h1, h2, h3, h4, h5, h6, p, img, button, a, form, input, table, ul, ol, ' +
          '.bento-grid, .grid, [data-bento-card="true"]'
      );

      let rawMaxBottomInSec = 0;
      candidates.forEach((el) => {
        if (el.closest('[data-editor-handle="true"]')) return;
        if (el.closest('[data-editor-badge="true"]')) return;
        if (el.closest('[aria-hidden="true"]')) return;
        if (el.getAttribute("aria-hidden") === "true") return;

        // Ignorar capas decorativas, de fondo o posicionadas de forma absoluta/fija
        const compStyle = typeof window !== "undefined" && window.getComputedStyle ? window.getComputedStyle(el) : null;
        if (compStyle && (compStyle.position === "absolute" || compStyle.position === "fixed")) {
          return;
        }

        // Si el elemento es un contenedor estructural que contiene otros elementos candidatos, ignorarlo para medir solo elementos visuales reales
        const hasChildCandidate = el.querySelector(
          '[data-builder-element="true"], [data-editable="block"], h1, h2, h3, h4, h5, h6, p, img, button, a'
        );
        if (hasChildCandidate) return;

        const r = el.getBoundingClientRect();
        if (r.height <= 2 || r.width <= 2) return;

        const bottomRelative = (r.bottom - secRect.top) / scaleFactor;
        if (bottomRelative > rawMaxBottomInSec) {
          rawMaxBottomInSec = bottomRelative;
        }
      });

      // El contenido se desplaza hacia arriba conforme se compacta el padding superior.
      // safetyMargin = 0 para permitir recortar y reducir al máximo la altura del fondo sin espacio muerto forzado.
      const maxBottomInSec = Math.max(0, rawMaxBottomInSec - startPt);
      const safetyMargin = 0;
      const minAllowedHeight = Math.max(80, Math.round(maxBottomInSec + safetyMargin));

      let lastClampedH = startH;
      let lastAutoPt = startPt;
      let lastAutoPb = Math.max(0, Math.min(48, Math.round(startH - rawMaxBottomInSec)));
      setLiveHeight(startH);

      const handleMouseMove = (moveEvent) => {
        moveEvent.preventDefault();
        const deltaX = moveEvent.clientX - startX;
        const deltaY = moveEvent.clientY - startY;

        if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
          if (!didMove) {
            didMove = true;
            onSelect("section", section.id);
          }
        }

        const scaledDeltaY = deltaY / scaleFactor;
        const rawNewH = Math.round(startH + scaledDeltaY);
        const clampedH = Math.max(minAllowedHeight, rawNewH);
        const atLimit = rawNewH <= minAllowedHeight;

        lastClampedH = clampedH;

        // Proporción de reducción para compactar suavemente el padding superior e inferior y estrechar el fondo
        const heightRange = Math.max(1, startH - minAllowedHeight);
        const progress = Math.max(0, Math.min(1, (clampedH - minAllowedHeight) / heightRange));
        lastAutoPt = Math.max(0, Math.round(startPt * progress));
        const effectiveContentBottom = maxBottomInSec + lastAutoPt;
        lastAutoPb = Math.max(0, Math.min(48, Math.round(clampedH - effectiveContentBottom)));

        // Modificar estilos inline a 60fps inmediatos
        secDom.style.minHeight = `${clampedH}px`;
        secDom.style.setProperty("--hero-min-h-desktop", `${clampedH}px`);
        secDom.style.setProperty("--hero-min-h-mobile", `${clampedH}px`);
        secDom.style.setProperty("--sec-pt-desktop", `${lastAutoPt}px`);
        secDom.style.setProperty("--sec-pt-mobile", `${lastAutoPt}px`);
        secDom.style.setProperty("--sec-pb-desktop", `${lastAutoPb}px`);
        secDom.style.setProperty("--sec-pb-mobile", `${lastAutoPb}px`);

        setLiveHeight(clampedH);
        setIsAtLimit(atLimit);
      };

      const handleMouseUp = () => {
        setIsDragging(false);
        setIsAtLimit(false);
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";

        if (didMove) {
          onUpdateSection(
            section.id,
            {
              style: {
                ...(section.style || {}),
                minHeight: `${lastClampedH}px`,
                frameHeight: `${lastClampedH}px`,
                paddingTop: lastAutoPt,
                paddingBottom: lastAutoPb,
              },
              viewports: {
                ...(section.viewports || {}),
                desktop: { ...(section.viewports?.desktop || {}) },
                mobile: { ...(section.viewports?.mobile || {}) },
                [vpKey]: {
                  ...(section.viewports?.[vpKey] || {}),
                  minHeight: `${lastClampedH}px`,
                  paddingTop: lastAutoPt,
                  paddingBottom: lastAutoPb,
                },
              },
            },
            true
          );
        } else {
          onSelect("divider", section.id);
        }
      };

      document.body.style.cursor = "row-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      return;
    }

    // =========================================================================
    // CASO 2: FRONTERA SUPERIOR (first_top o lower_top: margen superior)
    // =========================================================================
    const isFirstTop = targetSide === "first_top";
    const rawTarget = isFirstTop ? section : nextSection;
    const targetDom = rawTarget ? document.getElementById(rawTarget.id) : null;
    const startPt = isFirstTop
      ? (normUpper?.viewports?.[vpKey]?.paddingTop ?? 44)
      : (normLower?.viewports?.[vpKey]?.paddingTop ?? 44);

    let lastClampedPt = startPt;
    setLiveSpacing(startPt);

    const handleMouseMove = (moveEvent) => {
      moveEvent.preventDefault();
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;

      if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
        if (!didMove) {
          didMove = true;
          onSelect("section", rawTarget.id);
        }
      }

      const scaledDeltaY = deltaY / scaleFactor;
      // En first_top: arrastrar hacia abajo reduce el margen superior hacia el contenido
      // En lower_top: arrastrar hacia abajo expande el margen superior de la sección inferior
      const rawPt = targetSide === "lower_top"
        ? Math.round(startPt + scaledDeltaY)
        : Math.round(startPt - scaledDeltaY);
      const clampedPt = Math.max(0, Math.min(280, rawPt));
      lastClampedPt = clampedPt;

      if (targetDom) {
        targetDom.style.setProperty("--sec-pt-desktop", `${clampedPt}px`);
        targetDom.style.setProperty("--sec-pt-mobile", `${clampedPt}px`);
      }

      setLiveSpacing(clampedPt);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";

      if (didMove && rawTarget) {
        const legacyStyleProp = isMobile ? "mobilePaddingTop" : "paddingTop";
        onUpdateSection(
          rawTarget.id,
          {
            style: {
              ...(rawTarget.style || {}),
              [legacyStyleProp]: lastClampedPt,
            },
            viewports: {
              ...(rawTarget.viewports || {}),
              desktop: { ...(rawTarget.viewports?.desktop || {}) },
              mobile: { ...(rawTarget.viewports?.mobile || {}) },
              [vpKey]: {
                ...(rawTarget.viewports?.[vpKey] || {}),
                paddingTop: lastClampedPt,
              },
            },
          },
          true
        );
      } else {
        onSelect("divider", section.id);
      }
    };

    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  // Doble clic para restablecer la altura de la sección a Auto
  const handleDoubleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (section) {
      const secDom = document.getElementById(section.id);
      if (secDom) {
        secDom.style.minHeight = "";
        secDom.style.removeProperty("--hero-min-h-desktop");
        secDom.style.removeProperty("--hero-min-h-mobile");
        secDom.style.removeProperty("--sec-pt-desktop");
        secDom.style.removeProperty("--sec-pt-mobile");
        secDom.style.removeProperty("--sec-pb-desktop");
        secDom.style.removeProperty("--sec-pb-mobile");
      }

      onUpdateSection(
        section.id,
        {
          style: {
            ...(section.style || {}),
            minHeight: null,
            frameHeight: null,
            paddingTop: null,
            paddingBottom: null,
          },
          viewports: {
            ...(section.viewports || {}),
            [viewport]: {
              ...((section.viewports || {})[viewport] || {}),
              minHeight: null,
              paddingTop: null,
              paddingBottom: null,
            },
          },
        },
        true
      );
    }
  };

  const isUpperBottom = activeSide === "upper_bottom";

  return (
    <div
      ref={handleRootRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => !isDragging && setIsHovered(false)}
      className={`${isTopHandle ? "absolute top-0 left-0 right-0" : "relative w-full"} h-0 overflow-visible z-40 select-none group`}
    >
      {/* Hit-area accesible para arrastrar o hacer clic */}
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        onClick={(e) => {
          e.stopPropagation();
          onSelect("divider", section.id);
        }}
        className="w-full h-8 -translate-y-1/2 flex items-center justify-center cursor-row-resize relative pointer-events-auto"
        title={
          isTopHandle
            ? "Arrastra para ajustar o estrechar el margen superior de la primera sección"
            : `Arrastra para estrechar o ampliar "${upperName}" (el fondo se recorta automáticamente). Haz clic para diseño del separador.`
        }
      >
        {/* Línea divisoria interactiva con brillo en hover/drag */}
        <div
          className={`w-full transition-all duration-150 ${
            isDragging
              ? isAtLimit
                ? "h-[3px] bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                : "h-[3px] bg-blue-600 shadow-[0_0_14px_rgba(37,99,235,0.9)]"
              : isDividerSelected
              ? "h-[3px] bg-indigo-600 shadow-[0_0_12px_rgba(79,70,229,0.8)]"
              : isHovered || isUpperSelected || isLowerSelected
              ? "h-[2px] bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.6)]"
              : "h-[1px] bg-neutral-300/40 hover:bg-neutral-400"
          }`}
        />

        {/* Píldora de sugerencia al pasar el cursor (cuando no se está arrastrando) */}
        {!isDragging && isHovered && (
          <div className="absolute top-1/2 -translate-y-1/2 z-50 pointer-events-none flex items-center gap-1.5 bg-slate-900 text-white text-[10px] font-bold px-3 py-0.5 rounded-full shadow-xl border border-slate-700 animate-in fade-in zoom-in-95 duration-100">
            <MoveVertical className="w-3 h-3 text-blue-400" />
            <span>
              {isTopHandle
                ? "↕ Arrastrar margen superior"
                : `↕ Estrechar "${upperName}" (Arrastra hacia arriba)`}
            </span>
          </div>
        )}

        {/* Indicador visual de separador seleccionado */}
        {!isDragging && isDividerSelected && (
          <div className="absolute top-1/2 -translate-y-1/2 z-50 pointer-events-none flex items-center gap-1.5 bg-indigo-600 text-white text-[10px] font-bold px-3 py-0.5 rounded-full shadow-lg border border-indigo-400">
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Diseño del Separador</span>
          </div>
        )}
      </div>

      {/* Indicador en tiempo real durante el arrastre activo */}
      {isDragging && (
        <div className="pointer-events-none absolute left-0 right-0 flex items-center justify-center z-50 -top-4">
          <div
            className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-xl border transition-all ${
              isAtLimit
                ? "bg-amber-950 text-amber-200 border-amber-500 ring-2 ring-amber-500/30 scale-105"
                : "bg-slate-900 text-white border-blue-500 ring-2 ring-blue-500/30 scale-105"
            }`}
          >
            <MoveVertical className={`w-3.5 h-3.5 ${isAtLimit ? "text-amber-400 animate-pulse" : "text-blue-400"}`} />
            <span>
              {isUpperBottom
                ? (isAtLimit
                    ? `Tope alcanzado: ${liveHeight}px (elementos contenidos)`
                    : `↕ Altura "${upperName}": ${liveHeight}px`)
                : `↕ Margen superior: ${liveSpacing}px`}
            </span>
            {isAtLimit && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-900 text-amber-300 font-bold uppercase flex items-center gap-1">
                <AlertCircle className="w-2.5 h-2.5" />
                Límite
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
