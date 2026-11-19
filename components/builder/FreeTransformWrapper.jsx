"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Move, RotateCcw, Copy, Trash2 } from "lucide-react";
import { normalizeElement, buildIsolatedElementUpdate } from "@/lib/builder/viewport";

/**
 * FreeTransformWrapper
 * Motor de Edición Dual ("Modo Canva" con Separación PC vs. Móvil).
 * Permite posicionar libremente (X, Y) y redimensionar (W, H, FontSize)
 * cualquier elemento de forma 100% independiente entre Escritorio y Móvil,
 * garantizando paridad 1:1 exacta entre el editor y la web real.
 */
export default function FreeTransformWrapper({
  element: rawElement,
  isEditMode,
  isSelected,
  viewport = "desktop",
  onSelect = () => {},
  onUpdateElement = () => {},
  onDeleteElement = () => {},
  onDuplicateElement = () => {},
  alignFlexClass = "",
  alignVars = {},
  responsiveClasses = "",
  children,
}) {
  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const isMobile = viewport === "mobile";
  const isTablet = viewport === "tablet";

  const element = normalizeElement(rawElement);
  const { style = {}, type = "element", viewports = {} } = element;
  const deskVp = viewports.desktop || {};
  const tabVp = viewports.tablet || {};
  const mobVp = viewports.mobile || {};
  const activeVp = isMobile ? mobVp : isTablet ? tabVp : deskVp;

  const isButton = type === "button";
  const hasSvg = !isButton && Boolean(element.content?.svg || style.svgHeight || activeVp.svgHeight || type === "svg" || type === "icon");
  const isTextElement = (type === "heading" || type === "paragraph" || type === "text" || type === "quote" || type === "rich_text" || type === "badge") && !hasSvg;
  const isImageElement = type === "image";
  const isCollectionGrid = type === "category_grid" || type === "categories" || type === "product_grid" || type === "bento_grid" || type === "brand_marquee" || type === "brands" || type === "divider" || type === "spacer";

  // Coordenadas y dimensiones guardadas estrictamente según el viewport activo (desktop vs mobile)
  const savedOffsetX = Number(activeVp.x ?? 0) || 0;
  const savedOffsetY = Number(activeVp.y ?? 0) || 0;

  const formatDim = (val) => {
    if (val === undefined || val === null || val === "" || val === "auto") return "";
    return typeof val === "number" ? `${Math.round(val)}px` : String(val);
  };

  const savedWidth = hasSvg
    ? formatDim(activeVp.svgWidth || activeVp.width)
    : formatDim(activeVp.width);

  const savedHeight = hasSvg
    ? formatDim(activeVp.svgHeight || activeVp.height)
    : formatDim(activeVp.height);

  // Estados locales para manipulación en tiempo real (60 FPS sin lag)
  const [localOffset, setLocalOffset] = useState({ x: savedOffsetX, y: savedOffsetY });
  const [localSize, setLocalSize] = useState({ width: savedWidth, height: savedHeight });
  const [isDraggingMove, setIsDraggingMove] = useState(false);
  const [activeResizeCorner, setActiveResizeCorner] = useState(null); // 'nw' | 'ne' | 'se' | 'sw' | 'e' | 'w' | 's'
  const [liveResizeFontSize, setLiveResizeFontSize] = useState(null);
  const [activeGuides, setActiveGuides] = useState({ vertical: null, horizontal: null });
  const [sectionElement, setSectionElement] = useState(null);
  const [isNearTopEdge, setIsNearTopEdge] = useState(false);

  // Sincronizar estado local cuando cambien los datos guardados o el viewport
  useEffect(() => {
    setLocalOffset({ x: savedOffsetX, y: savedOffsetY });
  }, [savedOffsetX, savedOffsetY, viewport]);

  useEffect(() => {
    setLocalSize({ width: savedWidth, height: savedHeight });
  }, [savedWidth, savedHeight, viewport]);

  // Persistir nueva posición de desplazamiento (aislada en el viewport actual)
  const commitOffset = useCallback((newX, newY) => {
    const patch = buildIsolatedElementUpdate(element, viewport, {
      x: Math.round(newX),
      y: Math.round(newY),
    });
    onUpdateElement(element.id, patch);
  }, [element, viewport, onUpdateElement]);

  // Persistir nuevo tamaño de anchura y altura (aislado en el viewport actual)
  const commitSize = useCallback((newW, newH, extraViewportPatch = {}, extraTopLevelPatch = {}) => {
    const formattedW = newW === undefined ? activeVp.width : (newW === "" || newW === "auto" || newW === null ? "" : (typeof newW === "number" ? `${Math.round(newW)}px` : String(newW)));
    const formattedH = newH === undefined ? activeVp.height : (newH === "" || newH === "auto" || newH === null ? "" : (typeof newH === "number" ? `${Math.round(newH)}px` : String(newH)));

    const vpPatch = {
      width: formattedW,
      height: formattedH,
      ...extraViewportPatch,
    };

    if (hasSvg) {
      vpPatch.svgWidth = formattedW;
      vpPatch.svgHeight = formattedH;
    }

    const isolatedUpdate = buildIsolatedElementUpdate(element, viewport, vpPatch, extraTopLevelPatch);

    if (type === "image") {
      isolatedUpdate.style = {
        ...isolatedUpdate.style,
        maxHeight: "max-h-none",
      };
    }

    onUpdateElement(element.id, isolatedUpdate);
  }, [element, viewport, activeVp.width, activeVp.height, hasSvg, type, onUpdateElement]);

  // Restablecer posición y tamaño del viewport activo sin tocar el otro viewport
  const handleResetTransform = (e) => {
    e.stopPropagation();
    setLocalOffset({ x: 0, y: 0 });
    setLocalSize({ width: "", height: "" });

    if (containerRef.current) {
      containerRef.current.style.removeProperty("--dynamic-font-size");
      containerRef.current.style.removeProperty("--dynamic-button-font-size");
      containerRef.current.style.removeProperty("--dynamic-svg-height");
      containerRef.current.style.removeProperty("--dynamic-svg-width");
    }

    const resetPatch = buildIsolatedElementUpdate(element, viewport, {
      x: 0,
      y: 0,
      width: "",
      height: "",
      fontSize: "",
      buttonFontSize: "",
      svgWidth: "",
      svgHeight: "",
    });

    onUpdateElement(element.id, resetPatch);
  };

  // ================= 1. MANEJADOR DE ARRASTRE LIBRE (PINCHAR Y MOVER) =================
  const handleStartMove = (e) => {
    if (!isEditMode) return;

    // Si el usuario hace clic sobre el texto editable (línea editora de texto), permitir editar texto y no arrastrar
    const isTextTarget = e.target.isContentEditable || 
                         e.target.tagName === 'INPUT' || 
                         e.target.tagName === 'TEXTAREA' || 
                         Boolean(e.target.closest?.('label')) ||
                         Boolean(e.target.closest?.('form')) ||
                         Boolean(e.target.closest?.('[contenteditable="true"]'));
    if (isTextTarget) {
      onSelect("element", element.id);
      return;
    }

    // Prevenir activación de enlaces nativos, clics accidentales de botones o arrastre fantasma de imágenes
    e.preventDefault();
    e.stopPropagation();

    onSelect("element", element.id);

    const elDom = containerRef.current;
    if (!elDom) return;

    const sectionDom = elDom.closest("section") || elDom.closest("[data-simulator='true']") || elDom.parentElement;
    if (sectionDom && typeof window !== "undefined") {
      const computedPos = window.getComputedStyle(sectionDom).position;
      if (computedPos === "static") {
        sectionDom.style.position = "relative";
      }
    }
    setSectionElement(sectionDom);

    const scaledAncestor = elDom.closest("[data-canvas-scale]");
    const parsedAttrScale = scaledAncestor ? parseFloat(scaledAncestor.getAttribute("data-canvas-scale")) : NaN;
    const zoomAncestor = elDom.closest('[data-editor-zoom]');
    const editorZoom = zoomAncestor ? parseFloat(zoomAncestor.getAttribute('data-editor-zoom')) : 1;
    const baseCanvasScale = (!Number.isNaN(parsedAttrScale) && parsedAttrScale > 0.05) ? parsedAttrScale : 1;
    const effectiveScale = baseCanvasScale * (editorZoom > 0 ? editorZoom : 1);

    const secRect = sectionDom ? sectionDom.getBoundingClientRect() : null;
    const secW = sectionDom ? (sectionDom.offsetWidth || Math.round((secRect?.width || 1200) / effectiveScale)) : 1200;
    const secH = sectionDom ? (sectionDom.offsetHeight || Math.round((secRect?.height || 600) / effectiveScale)) : 600;
    const secCenterX = Math.round(secW / 2);

    setIsDraggingMove(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const startOffX = localOffset.x || 0;
    const startOffY = localOffset.y || 0;

    const elRect = elDom.getBoundingClientRect();
    const elW = elDom.offsetWidth;
    const elH = elDom.offsetHeight;

    // Posición neutra del elemento en coordenadas relativas a la sección (con offset = 0)
    const secLeftBase = secRect ? secRect.left : 0;
    const secTopBase = secRect ? secRect.top : 0;
    const elSecLeft = Math.round((elRect.left - secLeftBase) / effectiveScale - startOffX);
    const elSecTop = Math.round((elRect.top - secTopBase) / effectiveScale - startOffY);

    // Límites estrictos para que el elemento no se salga del recuadro de previsualización bajo ningún concepto
    const rawMinX = -elSecLeft;
    const rawMaxX = secW - elW - elSecLeft;
    const minX = Math.min(rawMinX, rawMaxX);
    const maxX = Math.max(rawMinX, rawMaxX);

    const rawMinY = -elSecTop;
    const rawMaxY = secH - elH - elSecTop;
    const minY = Math.min(rawMinY, rawMaxY);
    const maxY = Math.max(rawMinY, rawMaxY);

    // Precálculo instantáneo de anclajes de elementos hermanos en la sección
    const siblingTargets = [];
    if (sectionDom) {
      const allElements = sectionDom.querySelectorAll('[data-builder-element="true"]');
      allElements.forEach((sibDom) => {
        if (sibDom === elDom) return;
        const sRect = sibDom.getBoundingClientRect();
        const sW = sibDom.offsetWidth;
        const sH = sibDom.offsetHeight;
        if (sW <= 0 || sH <= 0) return;
        const sLeft = Math.round((sRect.left - secLeftBase) / effectiveScale);
        const sTop = Math.round((sRect.top - secTopBase) / effectiveScale);
        siblingTargets.push({
          left: sLeft,
          right: sLeft + sW,
          centerX: Math.round(sLeft + sW / 2),
          top: sTop,
          bottom: sTop + sH,
          centerY: Math.round(sTop + sH / 2),
        });
      });
    }

    let finalX = startOffX;
    let finalY = startOffY;

    const onPointerMove = (moveEvent) => {
      moveEvent.preventDefault();
      const deltaX = (moveEvent.clientX - startX) / effectiveScale;
      const deltaY = (moveEvent.clientY - startY) / effectiveScale;

      let nextX = Math.round(startOffX + deltaX);
      let nextY = Math.round(startOffY + deltaY);

      // Clamping estricto previo para impedir que el cursor empuje el elemento fuera del recuadro
      nextX = Math.max(minX, Math.min(maxX, nextX));
      nextY = Math.max(minY, Math.min(maxY, nextY));

      // Zona magnética sutil (no intrusiva, solo en rango muy cercano de 6px)
      const SNAP_THRESHOLD = 6;
      let snapX = nextX;
      let snapY = nextY;
      let activeVGuide = null;
      let activeHGuide = null;

      const curLeft = elSecLeft + nextX;
      const curRight = curLeft + elW;
      const curCenterX = Math.round(curLeft + elW / 2);

      const curTop = elSecTop + nextY;
      const curBottom = curTop + elH;
      const curCenterY = Math.round(curTop + elH / 2);

      // X: 1. Simetría con el centro de la página / sección
      let bestXDiff = Infinity;
      const secCenterDiff = secCenterX - curCenterX;
      if (Math.abs(secCenterDiff) <= SNAP_THRESHOLD) {
        bestXDiff = secCenterDiff;
        snapX = nextX + secCenterDiff;
        activeVGuide = { x: secCenterX, label: "Simetría Central" };
      }

      // X: 2. Alineación con origen neutro (0px)
      if (Math.abs(nextX) <= SNAP_THRESHOLD && Math.abs(nextX) < Math.abs(bestXDiff)) {
        bestXDiff = -nextX;
        snapX = 0;
        activeVGuide = { x: Math.round(elSecLeft + elW / 2), label: "Eje Base (0px)" };
      }

      // X: 3. Alineación con elementos hermanos
      for (const sib of siblingTargets) {
        const cDiff = sib.centerX - curCenterX;
        if (Math.abs(cDiff) <= SNAP_THRESHOLD && Math.abs(cDiff) < Math.abs(bestXDiff)) {
          bestXDiff = cDiff;
          snapX = nextX + cDiff;
          activeVGuide = { x: sib.centerX, label: "Eje Central" };
        }
        const lDiff = sib.left - curLeft;
        if (Math.abs(lDiff) <= SNAP_THRESHOLD && Math.abs(lDiff) < Math.abs(bestXDiff)) {
          bestXDiff = lDiff;
          snapX = nextX + lDiff;
          activeVGuide = { x: sib.left, label: "Alineado Izquierda" };
        }
        const rDiff = sib.right - curRight;
        if (Math.abs(rDiff) <= SNAP_THRESHOLD && Math.abs(rDiff) < Math.abs(bestXDiff)) {
          bestXDiff = rDiff;
          snapX = nextX + rDiff;
          activeVGuide = { x: sib.right, label: "Alineado Derecha" };
        }
      }

      // Y: 1. Alineación con origen neutro vertical (0px)
      let bestYDiff = Infinity;
      if (Math.abs(nextY) <= SNAP_THRESHOLD) {
        bestYDiff = -nextY;
        snapY = 0;
        activeHGuide = { y: Math.round(elSecTop + elH / 2), label: "Eje Base (0px)" };
      }

      // Y: 2. Alineación vertical con elementos hermanos
      for (const sib of siblingTargets) {
        const cDiff = sib.centerY - curCenterY;
        if (Math.abs(cDiff) <= SNAP_THRESHOLD && Math.abs(cDiff) < Math.abs(bestYDiff)) {
          bestYDiff = cDiff;
          snapY = nextY + cDiff;
          activeHGuide = { y: sib.centerY, label: "Alineado Centro" };
        }
        const tDiff = sib.top - curTop;
        if (Math.abs(tDiff) <= SNAP_THRESHOLD && Math.abs(tDiff) < Math.abs(bestYDiff)) {
          bestYDiff = tDiff;
          snapY = nextY + tDiff;
          activeHGuide = { y: sib.top, label: "Alineado Superior" };
        }
        const bDiff = sib.bottom - curBottom;
        if (Math.abs(bDiff) <= SNAP_THRESHOLD && Math.abs(bDiff) < Math.abs(bestYDiff)) {
          bestYDiff = bDiff;
          snapY = nextY + bDiff;
          activeHGuide = { y: sib.bottom, label: "Alineado Inferior" };
        }
      }

      // Re-clampeo estricto tras la atracción magnética para garantizar 100% que no se sale del recuadro
      finalX = Math.max(minX, Math.min(maxX, snapX));
      finalY = Math.max(minY, Math.min(maxY, snapY));

      setLocalOffset({ x: finalX, y: finalY });
      setActiveGuides({ vertical: activeVGuide, horizontal: activeHGuide });
    };

    const onPointerUp = (upEvent) => {
      if (upEvent) {
        upEvent.preventDefault();
        upEvent.stopPropagation();
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      setIsDraggingMove(false);
      setActiveGuides({ vertical: null, horizontal: null });
      setSectionElement(null);

      const preventClick = (clickEvent) => {
        clickEvent.stopPropagation();
        clickEvent.preventDefault();
        window.removeEventListener("click", preventClick, true);
      };
      window.addEventListener("click", preventClick, true);
      setTimeout(() => {
        window.removeEventListener("click", preventClick, true);
      }, 150);

      onSelect("element", element.id);
      if (finalX !== startOffX || finalY !== startOffY) {
        commitOffset(finalX, finalY);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  // ================= 2. MANEJADOR DE REDIMENSIONADO POR ESQUINAS Y LADOS (MODO CANVA) =================
  const handleStartResize = (corner, e) => {
    if (!isEditMode) return;
    e.preventDefault();
    e.stopPropagation();

    setActiveResizeCorner(corner);

    const elDom = containerRef.current;
    if (!elDom) return;

    const scaledAncestor = elDom.closest("[data-canvas-scale]");
    const parsedAttrScale = scaledAncestor ? parseFloat(scaledAncestor.getAttribute("data-canvas-scale")) : NaN;
    const zoomAncestor = elDom.closest('[data-editor-zoom]');
    const editorZoom = zoomAncestor ? parseFloat(zoomAncestor.getAttribute('data-editor-zoom')) : 1;
    const baseCanvasScale = (!Number.isNaN(parsedAttrScale) && parsedAttrScale > 0.05) ? parsedAttrScale : 1;
    const effectiveScale = baseCanvasScale * (editorZoom > 0 ? editorZoom : 1);

    const startX = e.clientX;
    const startY = e.clientY;

    const startOffX = localOffset.x || 0;
    const startOffY = localOffset.y || 0;

    const sectionDom = elDom.closest("section") || elDom.closest("[data-simulator='true']") || elDom.parentElement;
    const secRect = sectionDom ? sectionDom.getBoundingClientRect() : null;
    const secW = sectionDom ? (sectionDom.offsetWidth || Math.round((secRect?.width || 1200) / effectiveScale)) : 1200;
    const secH = sectionDom ? (sectionDom.offsetHeight || Math.round((secRect?.height || 600) / effectiveScale)) : 600;
    const secLeftBase = secRect ? secRect.left : 0;
    const secTopBase = secRect ? secRect.top : 0;
    const elRect = elDom.getBoundingClientRect();
    const elSecLeft = Math.round((elRect.left - secLeftBase) / effectiveScale - startOffX);
    const elSecTop = Math.round((elRect.top - secTopBase) / effectiveScale - startOffY);

    // Aislar búsqueda del contenido interno (para no capturar botones, iconos o spans de la barra de herramientas superior)
    const contentEl = contentRef.current || elDom;
    const isSideHandle = corner === "e" || corner === "w" || corner === "s";
    const textDom = isTextElement
      ? (contentEl.querySelector("h1, h2, h3, h4, h5, h6, p, blockquote, [contenteditable='true'], [data-preserve-color]") || contentEl)
      : null;
    const initialFontSize = textDom
      ? (parseFloat(window.getComputedStyle(textDom).fontSize) || (activeVp.fontSize ? parseFloat(activeVp.fontSize) : 24))
      : (activeVp.fontSize ? parseFloat(activeVp.fontSize) : 24);

    const btnDom = isButton
      ? (contentEl.querySelector("span.tactile-btn, a.tactile-btn, button, a") || contentEl)
      : null;
    const btnPreset = activeVp.buttonSize || activeVp.size || "md";
    const baseBtnSize = btnPreset === "sm" ? 12 : btnPreset === "lg" ? 16 : 14;
    const savedBtnFontSize = activeVp.buttonFontSize || activeVp.fontSize;
    const initialBtnFontSize = btnDom
      ? Math.max(11, parseFloat(window.getComputedStyle(btnDom).fontSize) || (savedBtnFontSize ? parseFloat(savedBtnFontSize) : baseBtnSize))
      : (savedBtnFontSize ? Math.max(11, parseFloat(savedBtnFontSize)) : baseBtnSize);

    const svgDom = hasSvg
      ? (contentEl.querySelector("svg, span[role='img']") || contentEl)
      : null;
    const imgDom = isImageElement
      ? (contentEl.querySelector("img") || contentEl)
      : null;

    let startW = 0;
    let startH = 0;
    let svgAspect = 1;
    let imgAspect = 1;

    if (hasSvg && svgDom) {
      const sRect = svgDom.getBoundingClientRect();
      const sW = Math.round(sRect.width / effectiveScale);
      const sH = Math.round(sRect.height / effectiveScale);
      startW = Math.max(16, sW || svgDom.offsetWidth || 24);
      startH = Math.max(16, sH || svgDom.offsetHeight || 24);
      svgAspect = (startW > 0 && startH > 0) ? (startW / startH) : 1;
    } else if (isButton && btnDom) {
      const bRect = btnDom.getBoundingClientRect();
      const bW = Math.round(bRect.width / effectiveScale);
      const bH = Math.round(bRect.height / effectiveScale);
      startW = Math.max(30, bW || btnDom.offsetWidth);
      startH = Math.max(20, bH || btnDom.offsetHeight);
    } else if (isTextElement && textDom) {
      const tRect = textDom.getBoundingClientRect();
      const tW = Math.round(tRect.width / effectiveScale);
      const tH = Math.round(tRect.height / effectiveScale);
      startW = Math.max(20, tW || textDom.offsetWidth);
      startH = Math.max(16, tH || textDom.offsetHeight);
    } else if (isImageElement && imgDom) {
      const iRect = imgDom.getBoundingClientRect();
      const iW = Math.round(iRect.width / effectiveScale);
      const iH = Math.round(iRect.height / effectiveScale);
      startW = Math.max(24, iW || imgDom.offsetWidth);
      startH = Math.max(20, iH || imgDom.offsetHeight);
      imgAspect = (startW > 0 && startH > 0) ? (startW / startH) : 1;
    } else {
      const cRect = (contentEl || elDom).getBoundingClientRect();
      startW = Math.max(24, Math.round(cRect.width / effectiveScale) || elDom.offsetWidth);
      startH = Math.max(20, Math.round(cRect.height / effectiveScale) || elDom.offsetHeight);
    }

    const hadExplicitWidth = Boolean(localSize.width);
    const hadExplicitHeight = Boolean(localSize.height);

    let finalW = startW;
    let finalH = startH;
    let finalOffX = startOffX;
    let finalOffY = startOffY;
    let liveFontSize = initialFontSize;
    let liveBtnFontSize = initialBtnFontSize;
    if (isTextElement && !isSideHandle) {
      setLiveResizeFontSize(initialFontSize);
    }

    const onPointerMove = (moveEvent) => {
      moveEvent.preventDefault();
      const deltaX = (moveEvent.clientX - startX) / effectiveScale;
      const deltaY = (moveEvent.clientY - startY) / effectiveScale;

      // Manejadores laterales ('e', 'w', 's') con tope estricto de pantalla
      if (isSideHandle) {
        if (corner === "e") {
          const maxAllowedW = Math.max(30, secW - (elSecLeft + startOffX));
          finalW = Math.max(30, Math.min(maxAllowedW, Math.round(startW + deltaX)));
          setLocalSize((prev) => ({ ...prev, width: `${finalW}px` }));
        } else if (corner === "w") {
          const maxAllowedW = Math.max(30, startW + startOffX + elSecLeft);
          finalW = Math.max(30, Math.min(maxAllowedW, Math.round(startW - deltaX)));
          finalOffX = Math.max(-elSecLeft, Math.round(startOffX + (startW - finalW)));
          setLocalSize((prev) => ({ ...prev, width: `${finalW}px` }));
          setLocalOffset((prev) => ({ ...prev, x: finalOffX }));
        } else if (corner === "s") {
          const maxAllowedH = Math.max(20, secH - (elSecTop + startOffY));
          finalH = Math.max(20, Math.min(maxAllowedH, Math.round(startH + deltaY)));
          setLocalSize((prev) => ({ ...prev, height: `${finalH}px` }));
        }
        return;
      }

      const factorX = (corner === "se" || corner === "ne") ? deltaX : -deltaX;
      const factorY = (corner === "se" || corner === "sw") ? deltaY : -deltaY;

      if (isButton) {
        const currentW = Math.max(30, startW + factorX);
        const btnScale = Math.max(0.2, Math.min(5, currentW / startW));
        liveBtnFontSize = Math.max(11, Math.min(84, Math.round(initialBtnFontSize * btnScale)));
        elDom.style.setProperty("--dynamic-button-font-size", `${liveBtnFontSize}px`);
        elDom.style.setProperty("--btn-font-desktop", `${liveBtnFontSize}px`);
        elDom.style.setProperty("--btn-font-tablet", `${liveBtnFontSize}px`);
        elDom.style.setProperty("--btn-font-mobile", `${liveBtnFontSize}px`);

        if (hadExplicitWidth) {
          finalW = Math.max(30, Math.round(startW * btnScale));
          setLocalSize((prev) => ({ ...prev, width: `${finalW}px` }));
        }
        if (corner === "sw" || corner === "nw") {
          const scaledW = hadExplicitWidth ? finalW : currentW;
          finalOffX = Math.max(-elSecLeft, Math.round(startOffX + (startW - scaledW)));
          setLocalOffset((prev) => ({ ...prev, x: finalOffX }));
        }
        if (corner === "ne" || corner === "nw") {
          finalOffY = Math.max(-elSecTop, Math.round(startOffY - factorY));
          setLocalOffset((prev) => ({ ...prev, y: finalOffY }));
        }
        return;
      }

      if (hasSvg) {
        const candidateW = Math.max(16, Math.round(startW + factorX));
        const candidateH = Math.max(16, Math.round(candidateW / svgAspect));
        finalW = candidateW;
        finalH = candidateH;

        if (corner === "sw" || corner === "nw") {
          finalOffX = Math.max(-elSecLeft, Math.round(startOffX + (startW - finalW)));
        }
        if (corner === "ne" || corner === "nw") {
          finalOffY = Math.max(-elSecTop, Math.round(startOffY + (startH - finalH)));
        }

        setLocalSize({
          width: `${finalW}px`,
          height: `${finalH}px`,
        });
        if (corner !== "se") {
          setLocalOffset({ x: finalOffX, y: finalOffY });
        }
        elDom.style.setProperty("--dynamic-svg-height", `${finalH}px`);
        elDom.style.setProperty("--dynamic-svg-width", `${finalW}px`);
        elDom.style.setProperty("--svg-h-desktop", `${finalH}px`);
        elDom.style.setProperty("--svg-h-tablet", `${finalH}px`);
        elDom.style.setProperty("--svg-h-mobile", `${finalH}px`);
        elDom.style.setProperty("--svg-w-desktop", `${finalW}px`);
        elDom.style.setProperty("--svg-w-tablet", `${finalW}px`);
        elDom.style.setProperty("--svg-w-mobile", `${finalW}px`);
        return;
      }

      if (isTextElement) {
        const currentW = Math.max(20, startW + factorX);
        const textScale = Math.max(0.15, Math.min(6, currentW / startW));
        liveFontSize = Math.max(10, Math.min(260, Math.round(initialFontSize * textScale)));
        setLiveResizeFontSize(liveFontSize);
        elDom.style.setProperty("--dynamic-font-size", `${liveFontSize}px`);
        elDom.style.setProperty("--font-size-desktop", `${liveFontSize}px`);
        elDom.style.setProperty("--font-size-tablet", `${liveFontSize}px`);
        elDom.style.setProperty("--font-size-mobile", `${liveFontSize}px`);
        elDom.style.setProperty("--text-font-size-desktop", `${liveFontSize}px`);
        elDom.style.setProperty("--text-font-size-tablet", `${liveFontSize}px`);
        elDom.style.setProperty("--text-font-size-mobile", `${liveFontSize}px`);

        if (hadExplicitWidth) {
          finalW = Math.max(30, Math.round(startW * textScale));
          finalH = Math.max(20, Math.round(startH * textScale));
          setLocalSize((prev) => ({
            width: `${finalW}px`,
            height: hadExplicitHeight ? `${finalH}px` : prev.height,
          }));
        }
        if (corner === "sw" || corner === "nw") {
          const scaledW = hadExplicitWidth ? finalW : currentW;
          finalOffX = Math.max(-elSecLeft, Math.round(startOffX + (startW - scaledW)));
          setLocalOffset((prev) => ({ ...prev, x: finalOffX }));
        }
        if (corner === "ne" || corner === "nw") {
          const scaledH = Math.round(startH * textScale);
          finalOffY = Math.max(-elSecTop, Math.round(startOffY + (startH - scaledH)));
          setLocalOffset((prev) => ({ ...prev, y: finalOffY }));
        }
        return;
      }

      if (isImageElement) {
        const candidateW = Math.max(30, Math.round(startW + factorX));
        const candidateH = Math.max(20, Math.round(candidateW / imgAspect));
        finalW = candidateW;
        finalH = candidateH;

        if (corner === "sw" || corner === "nw") {
          finalOffX = Math.max(-elSecLeft, Math.round(startOffX + (startW - finalW)));
        }
        if (corner === "ne" || corner === "nw") {
          finalOffY = Math.max(-elSecTop, Math.round(startOffY + (startH - finalH)));
        }

        setLocalSize({
          width: `${finalW}px`,
          height: `${finalH}px`,
        });
        if (corner !== "se") {
          setLocalOffset({ x: finalOffX, y: finalOffY });
        }
        return;
      }

      // Elementos genéricos / otros
      finalW = Math.max(30, Math.round(startW + factorX));
      finalH = Math.max(20, Math.round(startH + factorY));
      if (corner === "sw" || corner === "nw") {
        finalOffX = Math.max(-elSecLeft, Math.round(startOffX + (startW - finalW)));
      }
      if (corner === "ne" || corner === "nw") {
        finalOffY = Math.max(-elSecTop, Math.round(startOffY + (startH - finalH)));
      }
      setLocalSize({
        width: `${finalW}px`,
        height: `${finalH}px`,
      });
      if (corner !== "se") {
        setLocalOffset({ x: finalOffX, y: finalOffY });
      }
    };

    const onPointerUp = (upEvent) => {
      if (upEvent) {
        upEvent.preventDefault();
        upEvent.stopPropagation();
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      setActiveResizeCorner(null);
      setLiveResizeFontSize(null);

      const preventClick = (clickEvent) => {
        clickEvent.stopPropagation();
        clickEvent.preventDefault();
        window.removeEventListener("click", preventClick, true);
      };
      window.addEventListener("click", preventClick, true);
      setTimeout(() => {
        window.removeEventListener("click", preventClick, true);
      }, 150);

      elDom.style.removeProperty("--dynamic-font-size");
      elDom.style.removeProperty("--font-size-desktop");
      elDom.style.removeProperty("--font-size-tablet");
      elDom.style.removeProperty("--font-size-mobile");
      elDom.style.removeProperty("--text-font-size-desktop");
      elDom.style.removeProperty("--text-font-size-tablet");
      elDom.style.removeProperty("--text-font-size-mobile");
      elDom.style.removeProperty("--dynamic-button-font-size");
      elDom.style.removeProperty("--btn-font-desktop");
      elDom.style.removeProperty("--btn-font-tablet");
      elDom.style.removeProperty("--btn-font-mobile");
      elDom.style.removeProperty("--dynamic-svg-height");
      elDom.style.removeProperty("--dynamic-svg-width");
      elDom.style.removeProperty("--svg-h-desktop");
      elDom.style.removeProperty("--svg-h-tablet");
      elDom.style.removeProperty("--svg-h-mobile");
      elDom.style.removeProperty("--svg-w-desktop");
      elDom.style.removeProperty("--svg-w-tablet");
      elDom.style.removeProperty("--svg-w-mobile");

      onSelect("element", element.id);

      // Si se arrastró un manejador lateral ('e', 'w', 's'), guardar explícitamente W / H en el viewport activo
      if (isSideHandle) {
        const vpPatch = {};
        if (corner === "e" || corner === "w") {
          vpPatch.width = `${finalW}px`;
        }
        if (corner === "w") {
          vpPatch.x = finalOffX;
        }
        if (corner === "s") {
          vpPatch.height = `${finalH}px`;
        }
        const isolated = buildIsolatedElementUpdate(element, viewport, vpPatch);
        onUpdateElement(element.id, isolated);
        return;
      }

      if (isButton) {
        const vpPatch = {
          buttonFontSize: `${liveBtnFontSize}px`,
          fontSize: `${liveBtnFontSize}px`,
        };
        if (hadExplicitWidth) {
          vpPatch.width = `${finalW}px`;
        }
        if (corner !== "se") {
          vpPatch.x = finalOffX;
          vpPatch.y = finalOffY;
        }
        const isolated = buildIsolatedElementUpdate(element, viewport, vpPatch);
        onUpdateElement(element.id, isolated);
        return;
      }

      if (hasSvg) {
        const vpPatch = {
          x: corner !== "se" ? finalOffX : startOffX,
          y: corner !== "se" ? finalOffY : startOffY,
          width: `${finalW}px`,
          height: `${finalH}px`,
          svgWidth: `${finalW}px`,
          svgHeight: `${finalH}px`,
        };
        const isolated = buildIsolatedElementUpdate(element, viewport, vpPatch);
        onUpdateElement(element.id, isolated);
        return;
      }

      if (isTextElement) {
        const vpPatch = {
          x: corner !== "se" ? finalOffX : startOffX,
          y: corner !== "se" ? finalOffY : startOffY,
          fontSize: `${liveFontSize}px`,
        };
        if (hadExplicitWidth) {
          vpPatch.width = `${finalW}px`;
        }
        if (hadExplicitHeight) {
          vpPatch.height = `${finalH}px`;
        }
        const isolated = buildIsolatedElementUpdate(element, viewport, vpPatch);
        onUpdateElement(element.id, isolated);
        return;
      }

      const vpPatch = {
        x: corner !== "se" ? finalOffX : startOffX,
        y: corner !== "se" ? finalOffY : startOffY,
        width: `${finalW}px`,
        height: `${finalH}px`,
      };

      const isolated = buildIsolatedElementUpdate(element, viewport, vpPatch);
      if (type === "image") {
        isolated.style = {
          ...isolated.style,
          maxHeight: "max-h-none",
        };
      }
      onUpdateElement(element.id, isolated);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  // ================= 3. GEOMETRÍA DUAL DESACOPLADA (PC vs MÓVIL) CON PARIDAD 1:1 =================
  const currentX = localOffset.x || 0;
  const currentY = localOffset.y || 0;
  const isTransforming = isDraggingMove || activeResizeCorner !== null;

  const desktopX = Number(deskVp.x ?? 0) || 0;
  const desktopY = Number(deskVp.y ?? 0) || 0;
  const tabletX = Number(tabVp.x ?? 0) || 0;
  const tabletY = Number(tabVp.y ?? 0) || 0;
  const mobileX = Number(mobVp.x ?? 0) || 0;
  const mobileY = Number(mobVp.y ?? 0) || 0;

  const desktopZ = Number(deskVp.zIndex ?? 0) || 0;
  const tabletZ = Number(tabVp.zIndex ?? 0) || 0;
  const mobileZ = Number(mobVp.zIndex ?? 0) || 0;

  const desktopW = formatDim(hasSvg ? (deskVp.svgWidth || deskVp.width) : deskVp.width);
  const desktopH = formatDim(hasSvg ? (deskVp.svgHeight || deskVp.height) : deskVp.height);
  const tabletW = formatDim(hasSvg ? (tabVp.svgWidth || tabVp.width) : tabVp.width);
  const tabletH = formatDim(hasSvg ? (tabVp.svgHeight || tabVp.height) : tabVp.height);
  const mobileW = formatDim(hasSvg ? (mobVp.svgWidth || mobVp.width) : mobVp.width);
  const mobileH = formatDim(hasSvg ? (mobVp.svgHeight || mobVp.height) : mobVp.height);

  const activeDeviceX = isMobile ? mobileX : isTablet ? tabletX : desktopX;
  const activeDeviceY = isMobile ? mobileY : isTablet ? tabletY : desktopY;
  const activeX = (isEditMode && isTransforming) ? currentX : activeDeviceX;
  const activeY = (isEditMode && isTransforming) ? currentY : activeDeviceY;
  const activeW = (isEditMode && isTransforming) ? localSize.width : (isMobile ? mobileW : isTablet ? tabletW : desktopW);
  const activeH = (isEditMode && isTransforming) ? localSize.height : (isMobile ? mobileH : isTablet ? tabletH : desktopH);
  const activeZ = isMobile ? mobileZ : isTablet ? tabletZ : desktopZ;
  const currentDeviceLabel = isMobile ? "Móvil" : isTablet ? "Tablet" : "Ordenador";

  const hasOffset = activeX !== 0 || activeY !== 0;
  const hasCustomSize = Boolean(activeW || activeH);
  const hasAnyOffset = desktopX !== 0 || desktopY !== 0 || tabletX !== 0 || tabletY !== 0 || mobileX !== 0 || mobileY !== 0 || desktopZ !== 0 || tabletZ !== 0 || mobileZ !== 0;
  const hasAnyCustomSize = Boolean(desktopW || desktopH || tabletW || tabletH || mobileW || mobileH);

  // Auto-posicionar el menú de control (arriba o abajo) según proximidad al borde superior
  useEffect(() => {
    if (!isSelected || !isEditMode || !containerRef.current) return;
    const updatePlacement = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const section = el.closest("section") || el.closest("[data-simulator='true']") || el.parentElement;
      if (section) {
        const secRect = section.getBoundingClientRect();
        const topSpace = rect.top - secRect.top;
        setIsNearTopEdge(topSpace < 44 || rect.top < 65);
      }
    };
    updatePlacement();
    window.addEventListener("scroll", updatePlacement, true);
    window.addEventListener("resize", updatePlacement);
    return () => {
      window.removeEventListener("scroll", updatePlacement, true);
      window.removeEventListener("resize", updatePlacement);
    };
  }, [isSelected, isEditMode, activeX, activeY, localOffset]);

  const liveCustomVars = {
    ...alignVars,
    "--ft-x-mobile": `${mobileX}px`,
    "--ft-y-mobile": `${mobileY}px`,
    "--ft-x-tablet": `${tabletX}px`,
    "--ft-y-tablet": `${tabletY}px`,
    "--ft-x-desktop": `${desktopX}px`,
    "--ft-y-desktop": `${desktopY}px`,
    "--ft-z-mobile": mobileZ > 0 ? String(mobileZ) : (mobileX !== 0 || mobileY !== 0 ? "10" : "auto"),
    "--ft-z-tablet": tabletZ > 0 ? String(tabletZ) : (tabletX !== 0 || tabletY !== 0 ? "10" : "auto"),
    "--ft-z-desktop": desktopZ > 0 ? String(desktopZ) : (desktopX !== 0 || desktopY !== 0 ? "10" : "auto"),
    "--ft-w-mobile": mobileW || "auto",
    "--ft-w-tablet": tabletW || "auto",
    "--ft-w-desktop": desktopW || "auto",
    "--ft-h-mobile": mobileH || "auto",
    "--ft-h-tablet": tabletH || "auto",
    "--ft-h-desktop": desktopH || "auto",
  };

  const wrapperStyle = {
    ...liveCustomVars,
    transform: isEditMode
      ? (hasOffset ? `translate3d(${activeX}px, ${activeY}px, 0)` : undefined)
      : undefined,
    willChange: isDraggingMove ? "transform" : undefined,
    width: isEditMode ? (activeW || undefined) : undefined,
    height: isEditMode ? (activeH || undefined) : undefined,
    maxWidth: isMobile ? "100%" : (activeW ? "none" : "100%"),
    boxSizing: "border-box",
    zIndex: (isEditMode && (isDraggingMove || isSelected))
      ? 9999
      : activeZ > 0
      ? activeZ
      : hasOffset
      ? 10
      : undefined,
  };

  // Clase unificada 100% idéntica entre modo Live y modo Edición (garantiza paridad 1:1 de posición, tamaño y alineación)
  const isSearchElement = type === "search";
  const baseWrapperClass = `relative ${isSearchElement ? "z-30 pointer-events-auto" : ""} ${
    isTextElement || isButton || hasSvg || isImageElement
      ? (activeW ? "max-w-full inline-block" : "w-fit max-w-full inline-block")
      : (hasCustomSize && !isMobile)
      ? "inline-block"
      : "w-full"
  } ${alignFlexClass} ${responsiveClasses} ${isImageElement ? "shrink-0" : ""} ${
    !isEditMode && hasAnyOffset ? "ft-decoupled-transform" : ""
  } ${
    !isEditMode && hasAnyCustomSize ? "ft-responsive-size" : ""
  }`;

  // En modo Live (Tienda pública): renderizar limpio con el mismo árbol DOM, estilos y variables que el editor
  if (!isEditMode) {
    if (isCollectionGrid) {
      return children;
    }
    return (
      <div
        id={element.id}
        style={wrapperStyle}
        className={baseWrapperClass}
      >
        <div className="w-full">
          {children}
        </div>
      </div>
    );
  }

  // ================= EN MODO EDICIÓN (CANVAS DEL CMS) =================
  const isDirectlyDraggable = !isCollectionGrid;

  return (
    <div
      ref={containerRef}
      id={element.id}
      data-builder-element="true"
      data-element-type={type}
      style={isCollectionGrid ? undefined : wrapperStyle}
      onClick={(e) => {
        e.stopPropagation();
        onSelect("element", element.id);
      }}
      className={`${baseWrapperClass} transition-[box-shadow,outline] ${
        isSelected
          ? "ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-neutral-900 rounded-md"
          : "hover:outline-dashed hover:outline-1 hover:outline-blue-400/80 rounded"
      } ${isDraggingMove ? "cursor-grabbing opacity-90 shadow-2xl scale-[1.01]" : ""} ${
        element.visibility?.active === false || activeVp.hidden ? "opacity-40" : ""
      }`}
    >
      {/* Barra de control cuando el elemento está seleccionado (blindada al frente de todas las capas) */}
      {isSelected && (
        <div
          style={{ zIndex: 100000 }}
          className={`absolute ${
            isNearTopEdge
              ? "top-[calc(100%+8px)] left-0 rounded-b-lg border-t border-white/20"
              : "-top-10 left-0 rounded-t-lg border-b border-white/20"
          } z-[100000] flex items-center bg-blue-600 text-white px-1.5 py-1 shadow-2xl gap-1 pointer-events-auto select-none whitespace-nowrap ring-1 ring-white/30`}
        >
          {/* Manija de arrastre (Pinchar y mover) */}
          {!isCollectionGrid && (
            <button
              type="button"
              onPointerDown={handleStartMove}
              className="p-1.5 rounded hover:bg-blue-700 active:bg-blue-800 text-white cursor-grab active:cursor-grabbing transition-colors flex items-center justify-center shrink-0"
              title={`Mover elemento (${currentDeviceLabel})`}
            >
              <Move className="w-[18px] h-[18px] text-white shrink-0" />
            </button>
          )}

          {/* Botón para restablecer posición o tamaño si ha sido alterado en este viewport */}
          {(hasOffset || hasCustomSize || Boolean(activeVp.fontSize || activeVp.buttonFontSize)) && (
            <button
              type="button"
              onClick={handleResetTransform}
              title={`Restablecer posición y tamaño en ${currentDeviceLabel}`}
              className="p-1.5 rounded hover:bg-blue-700 active:bg-blue-800 text-amber-200 hover:text-amber-100 transition-colors flex items-center justify-center shrink-0"
            >
              <RotateCcw className="w-[18px] h-[18px] shrink-0" />
            </button>
          )}

          {!isCollectionGrid && <span className="text-blue-300/40 select-none text-xs">|</span>}

          {/* Duplicar */}
          <button
            type="button"
            title="Duplicar Elemento"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicateElement(element.id);
            }}
            className="p-1.5 rounded hover:bg-blue-700 active:bg-blue-800 text-white hover:text-blue-100 transition-colors flex items-center justify-center shrink-0"
          >
            <Copy className="w-[18px] h-[18px] shrink-0" />
          </button>

          {/* Eliminar */}
          <button
            type="button"
            title="Eliminar Elemento"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteElement(element.id);
            }}
            className="p-1.5 rounded hover:bg-red-600 active:bg-red-700 text-red-200 hover:text-white transition-colors flex items-center justify-center shrink-0"
          >
            <Trash2 className="w-[18px] h-[18px] shrink-0" />
          </button>
        </div>
      )}

      {/* Pill flotante indicativo durante el arrastre o redimensionado */}
      {isSelected && isTransforming && (
        <div className="absolute -bottom-7 left-1/2 -translate-x-1/2 z-40 bg-neutral-900/95 text-white font-mono text-[10px] px-2.5 py-0.5 rounded-full shadow-lg border border-white/20 whitespace-nowrap pointer-events-none flex items-center gap-2">
          {isDraggingMove && (
            <>
              <span>
                ✛ {currentDeviceLabel} X: {currentX > 0 ? `+${currentX}` : currentX}px, Y: {currentY > 0 ? `+${currentY}` : currentY}px
              </span>
              {(activeGuides.vertical || activeGuides.horizontal) && (
                <span className="text-cyan-400 font-bold flex items-center gap-1 border-l border-white/20 pl-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  {activeGuides.vertical?.label || activeGuides.horizontal?.label}
                </span>
              )}
            </>
          )}
          {activeResizeCorner && (
            <span>
              ↔ {currentDeviceLabel}: W={localSize.width || "auto"}{localSize.height ? ` × H=${localSize.height}` : ""} {isTextElement && liveResizeFontSize ? `• Fuente: ${liveResizeFontSize}px` : ""}
            </span>
          )}
        </div>
      )}

      {/* Manejadores interactivos de redimensionado estilo Canva (4 esquinas + laterales W/E + inferior S) */}
      {isSelected && !isCollectionGrid && (
        <>
          {/* Esquina superior izquierda (NW) */}
          <div
            onPointerDown={(e) => handleStartResize("nw", e)}
            className="absolute -top-2 -left-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-full cursor-nwse-resize z-40 shadow-sm hover:scale-125 transition-transform"
            title="Escalar desde esquina superior izquierda"
          />

          {/* Esquina superior derecha (NE) */}
          <div
            onPointerDown={(e) => handleStartResize("ne", e)}
            className="absolute -top-2 -right-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-full cursor-nesw-resize z-40 shadow-sm hover:scale-125 transition-transform"
            title="Escalar desde esquina superior derecha"
          />

          {/* Esquina inferior izquierda (SW) */}
          <div
            onPointerDown={(e) => handleStartResize("sw", e)}
            className="absolute -bottom-2 -left-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-full cursor-nesw-resize z-40 shadow-sm hover:scale-125 transition-transform"
            title="Escalar desde esquina inferior izquierda"
          />

          {/* Esquina inferior derecha (SE) */}
          <div
            onPointerDown={(e) => handleStartResize("se", e)}
            className="absolute -bottom-2 -right-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-full cursor-nwse-resize z-40 shadow-sm hover:scale-125 transition-transform"
            title="Escalar desde esquina inferior derecha"
          />

          {/* Lateral izquierdo (W - ajustar ancho de caja) */}
          <div
            onPointerDown={(e) => handleStartResize("w", e)}
            className="absolute top-1/2 -translate-y-1/2 -left-1.5 w-2 h-5 bg-white border border-blue-600 rounded-full cursor-ew-resize z-40 shadow-xs hover:scale-110 transition-transform"
            title="Ajustar ancho (W) desde el borde izquierdo"
          />

          {/* Lateral derecho (E - ajustar ancho de caja) */}
          <div
            onPointerDown={(e) => handleStartResize("e", e)}
            className="absolute top-1/2 -translate-y-1/2 -right-1.5 w-2 h-5 bg-white border border-blue-600 rounded-full cursor-ew-resize z-40 shadow-xs hover:scale-110 transition-transform"
            title="Ajustar ancho (W) desde el borde derecho"
          />

          {/* Borde inferior (S - ajustar alto de caja) */}
          {!hasSvg && (
            <div
              onPointerDown={(e) => handleStartResize("s", e)}
              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-2 bg-white border border-blue-600 rounded-full cursor-ns-resize z-40 shadow-xs hover:scale-110 transition-transform"
              title="Ajustar alto (H) desde el borde inferior"
            />
          )}
        </>
      )}

      {/* Contenido interno del elemento */}
      <div
        ref={contentRef}
        className={`${
          (isTextElement || isButton || hasSvg || isImageElement) && !activeW
            ? "w-fit max-w-full"
            : "w-full"
        } ${
          isDirectlyDraggable
            ? "cursor-grab active:cursor-grabbing"
            : ""
        }`}
        onPointerDown={isDirectlyDraggable ? handleStartMove : undefined}
      >
        {children}
      </div>

      {/* Guías visuales inteligentes de alineación y simetría proyectadas a nivel de sección */}
      {sectionElement && isDraggingMove && typeof document !== "undefined" && createPortal(
        <div
          className="pointer-events-none absolute inset-0 z-50 overflow-hidden"
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        >
          {/* Guía vertical (simetría X / alineación vertical) */}
          {activeGuides.vertical && (
            <div
              className="absolute top-0 bottom-0 pointer-events-none flex flex-col items-center"
              style={{
                left: `${activeGuides.vertical.x}px`,
                transform: "translateX(-50%)",
                width: "1px",
                height: "100%",
                zIndex: 9999,
              }}
            >
              <div className="w-[1.5px] h-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.95)]" />
              <div className="absolute top-2 px-2 py-0.5 text-[10px] font-mono font-bold bg-neutral-900/90 text-cyan-300 border border-cyan-400/60 rounded-full shadow-lg whitespace-nowrap flex items-center gap-1 backdrop-blur-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                <span>{activeGuides.vertical.label}</span>
              </div>
            </div>
          )}

          {/* Guía horizontal (simetría Y / alineación horizontal) */}
          {activeGuides.horizontal && (
            <div
              className="absolute left-0 right-0 pointer-events-none flex items-center justify-center"
              style={{
                top: `${activeGuides.horizontal.y}px`,
                transform: "translateY(-50%)",
                height: "1px",
                width: "100%",
                zIndex: 9999,
              }}
            >
              <div className="h-[1.5px] w-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.95)]" />
              <div className="absolute left-2 px-2 py-0.5 text-[10px] font-mono font-bold bg-neutral-900/90 text-cyan-300 border border-cyan-400/60 rounded-full shadow-lg whitespace-nowrap flex items-center gap-1 backdrop-blur-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                <span>{activeGuides.horizontal.label}</span>
              </div>
            </div>
          )}
        </div>,
        sectionElement
      )}
    </div>
  );
}
