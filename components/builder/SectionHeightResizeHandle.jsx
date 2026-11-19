"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { MoveVertical, AlertCircle, Sparkles, RotateCcw } from "lucide-react";

/**
 * SectionHeightResizeHandle
 * Tirador interactivo en el borde inferior de la sección seleccionada en el editor.
 * Permite ajustar libremente la altura de cualquier sección (drag vertical).
 * Incorpora "Tope de reducción": calcula matemáticamente la posición del elemento más bajo
 * dentro de la sección y bloquea el encogimiento para nunca cortar, chafar ni sobreponer elementos.
 */
export default function SectionHeightResizeHandle({
  section,
  sectionRef,
  viewport = "desktop",
  onUpdateSection = () => {},
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isAtLimit, setIsAtLimit] = useState(false);
  const [displayHeight, setDisplayHeight] = useState(null);

  const dragStartY = useRef(0);
  const dragStartHeight = useRef(0);
  const minAllowedHeightRef = useRef(100);
  const maxElementBottomRef = useRef(0);
  const scaleFactorRef = useRef(1);
  const lastClampedHeightRef = useRef(null);

  // Leer altura inicial del DOM o del modelo de datos
  useEffect(() => {
    if (!sectionRef?.current) return;
    const secRect = sectionRef.current.getBoundingClientRect();
    const storedH =
      section?.viewports?.[viewport]?.minHeight ||
      section?.style?.minHeight ||
      section?.style?.frameHeight;

    if (storedH && typeof storedH === "string" && storedH.endsWith("px")) {
      setDisplayHeight(parseInt(storedH, 10));
    } else {
      setDisplayHeight(Math.round(secRect.height));
    }
  }, [section, viewport, sectionRef]);

  // Iniciar interacción de arrastre
  const startDrag = useCallback(
    (clientY) => {
      const secDom = sectionRef?.current;
      if (!secDom) return;

      const secRect = secDom.getBoundingClientRect();

      // Detectar factor de zoom / escala del simulador
      let scale = 1;
      const scaledAncestor = secDom.closest("[data-canvas-scale]");
      if (scaledAncestor) {
        const parsed = parseFloat(scaledAncestor.getAttribute("data-canvas-scale"));
        if (parsed && !isNaN(parsed) && parsed > 0) scale = parsed;
      } else if (secDom.offsetWidth > 0) {
        const computedScale = secRect.width / secDom.offsetWidth;
        if (computedScale > 0.1 && computedScale < 5 && Math.abs(computedScale - 1) > 0.02) {
          scale = computedScale;
        }
      }
      scaleFactorRef.current = scale;

      const startH = Math.round(secRect.height / scale);
      dragStartY.current = clientY;
      dragStartHeight.current = startH;

      // CALCULAR TOPE DE REDUCCIÓN:
      // Inspeccionar todos los elementos de contenido visual dentro de la sección
      const candidates = secDom.querySelectorAll(
        '[data-builder-element="true"], [data-editable="block"], [data-element-id], ' +
          'h1, h2, h3, h4, h5, h6, p, img, button, a, form, input, table, ul, ol, ' +
          '.bento-grid, .grid, [data-bento-card="true"]'
      );

      let maxBottomInSec = 0;

      candidates.forEach((el) => {
        // Ignorar manejadores de edición, badges y capas puramente decorativas/ocultas
        if (el.closest('[data-editor-handle="true"]')) return;
        if (el.closest('[data-editor-badge="true"]')) return;
        if (el.closest('[aria-hidden="true"]')) return;
        if (el.getAttribute("aria-hidden") === "true") return;

        const r = el.getBoundingClientRect();
        if (r.height <= 2 || r.width <= 2) return;

        // Distancia del borde inferior del elemento respecto al inicio superior de la sección
        const bottomRelative = (r.bottom - secRect.top) / scale;
        if (bottomRelative > maxBottomInSec) {
          maxBottomInSec = bottomRelative;
        }
      });

      maxElementBottomRef.current = maxBottomInSec;

      // Margen de seguridad inferior (16px debajo del elemento más bajo)
      const safetyMargin = 20;
      const computedMinH = Math.max(100, Math.round(maxBottomInSec + safetyMargin));
      minAllowedHeightRef.current = computedMinH;

      setIsDragging(true);
      setIsAtLimit(startH <= computedMinH);
      lastClampedHeightRef.current = startH;

      // Listener de movimiento
      const handleMove = (moveY) => {
        const deltaY = (moveY - dragStartY.current) / scaleFactorRef.current;
        const rawNewH = Math.round(dragStartHeight.current + deltaY);
        const minH = minAllowedHeightRef.current;

        // TOPE DE REDUCCIÓN: Si intenta reducir más allá del primer elemento, se detiene
        const clampedH = Math.max(minH, rawNewH);
        const atLimit = rawNewH <= minH;

        setIsAtLimit(atLimit);
        setDisplayHeight(clampedH);
        lastClampedHeightRef.current = clampedH;

        // Modificar el estilo inline para 60fps inmediatos sin lag
        secDom.style.minHeight = `${clampedH}px`;
        secDom.style.setProperty("--hero-min-h-desktop", `${clampedH}px`);
        secDom.style.setProperty("--hero-min-h-mobile", `${clampedH}px`);
      };

      const handlePointerMove = (e) => {
        handleMove(e.clientY);
      };

      const handleTouchMove = (e) => {
        if (e.touches && e.touches[0]) {
          handleMove(e.touches[0].clientY);
        }
      };

      const handleStop = () => {
        window.removeEventListener("mousemove", handlePointerMove);
        window.removeEventListener("mouseup", handleStop);
        window.removeEventListener("touchmove", handleTouchMove);
        window.removeEventListener("touchend", handleStop);
        setIsDragging(false);

        const finalH = lastClampedHeightRef.current;
        if (!finalH) return;

        // Guardar la altura persistente en el modelo de la sección y en el viewport activo
        const maxBottom = maxElementBottomRef.current;
        const autoPb = Math.max(16, Math.min(64, finalH - maxBottom));

        onUpdateSection(section.id, {
          style: {
            ...(section.style || {}),
            minHeight: `${finalH}px`,
            frameHeight: `${finalH}px`,
          },
          viewports: {
            ...(section.viewports || {}),
            [viewport]: {
              ...((section.viewports || {})[viewport] || {}),
              minHeight: `${finalH}px`,
              paddingBottom: autoPb,
            },
          },
        });
      };

      window.addEventListener("mousemove", handlePointerMove, { passive: true });
      window.addEventListener("mouseup", handleStop);
      window.addEventListener("touchmove", handleTouchMove, { passive: true });
      window.addEventListener("touchend", handleStop);
    },
    [section, sectionRef, viewport, onUpdateSection]
  );

  const handleMouseDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    startDrag(e.clientY);
  };

  const handleTouchStart = (e) => {
    if (e.touches && e.touches[0]) {
      e.stopPropagation();
      startDrag(e.touches[0].clientY);
    }
  };

  // Restablecer altura a Auto al hacer doble clic
  const handleDoubleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (sectionRef?.current) {
      sectionRef.current.style.minHeight = "";
      sectionRef.current.style.removeProperty("--hero-min-h-desktop");
      sectionRef.current.style.removeProperty("--hero-min-h-mobile");
    }

    onUpdateSection(section.id, {
      style: {
        ...(section.style || {}),
        minHeight: null,
        frameHeight: null,
      },
      viewports: {
        ...(section.viewports || {}),
        [viewport]: {
          ...((section.viewports || {})[viewport] || {}),
          minHeight: null,
        },
      },
    });
  };

  return (
    <div
      data-editor-handle="true"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      onDoubleClick={handleDoubleClick}
      title="Arrastra para ajustar la altura de la sección. Doble clic para restablecer."
      className="absolute bottom-0 left-0 right-0 h-6 -mb-3 z-30 flex items-center justify-center cursor-ns-resize select-none pointer-events-auto group/handle"
    >
      {/* Barra transversal con brillo al pasar el cursor o arrastrar */}
      <div
        className={`h-1.5 w-[96%] mx-auto rounded-full transition-all duration-150 ${
          isAtLimit
            ? "bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)]"
            : isDragging
            ? "bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.8)]"
            : isHovered
            ? "bg-blue-400/80 shadow-xs"
            : "bg-blue-500/40"
        }`}
      />

      {/* Píldora flotante con indicador en tiempo real */}
      <div
        className={`absolute px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-xl border transition-all duration-150 ${
          isAtLimit
            ? "bg-amber-950 text-amber-200 border-amber-500/80 ring-2 ring-amber-500/30 scale-105"
            : isDragging
            ? "bg-slate-900 text-white border-blue-500 ring-2 ring-blue-500/30 scale-105"
            : isHovered
            ? "bg-slate-900 text-slate-100 border-slate-600 scale-100"
            : "bg-slate-900/90 text-slate-300 border-slate-700/80"
        }`}
      >
        <MoveVertical className={`w-3.5 h-3.5 ${isAtLimit ? "text-amber-400 animate-pulse" : "text-blue-400"}`} />
        <span>
          {isAtLimit
            ? `Tope alcanzado: ${displayHeight}px (primer elemento)`
            : isDragging
            ? `Altura: ${displayHeight}px`
            : `↕ Ajustar altura (${displayHeight ? `${displayHeight}px` : "Auto"})`}
        </span>

        {isAtLimit ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-900/80 text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1">
            <AlertCircle className="w-2.5 h-2.5" />
            Límite
          </span>
        ) : isDragging ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-900/80 text-blue-200 font-bold uppercase tracking-wider">
            Arrastrando
          </span>
        ) : null}
      </div>
    </div>
  );
}
