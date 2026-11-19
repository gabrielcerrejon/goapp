"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { RotateCcw, Crosshair, Crop, Check } from "lucide-react";
import ImageCropperModal from "./ImageCropperModal";

/**
 * Parsea cualquier valor de CSS background-position u object-position
 * a coordenadas numéricas en porcentaje { x: number, y: number } (0 a 100).
 */
export function parsePosition(posStr) {
  if (!posStr || typeof posStr !== "string") {
    return { x: 50, y: 50 };
  }
  const clean = posStr.trim().toLowerCase();
  if (clean === "center" || clean === "center center") return { x: 50, y: 50 };
  if (clean === "top" || clean === "center top" || clean === "top center") return { x: 50, y: 0 };
  if (clean === "bottom" || clean === "center bottom" || clean === "bottom center") return { x: 50, y: 100 };
  if (clean === "left" || clean === "left center" || clean === "center left") return { x: 0, y: 50 };
  if (clean === "right" || clean === "right center" || clean === "center right") return { x: 100, y: 50 };
  if (clean === "top left" || clean === "left top") return { x: 0, y: 0 };
  if (clean === "top right" || clean === "right top") return { x: 100, y: 0 };
  if (clean === "bottom left" || clean === "left bottom") return { x: 0, y: 100 };
  if (clean === "bottom right" || clean === "right bottom") return { x: 100, y: 100 };

  const matches = clean.match(/(-?\d+(?:\.\d+)?)(?:%|px)?\s+(-?\d+(?:\.\d+)?)(?:%|px)?/);
  if (matches) {
    const x = parseFloat(matches[1]);
    const y = parseFloat(matches[2]);
    return {
      x: isNaN(x) ? 50 : Math.max(0, Math.min(100, Math.round(x))),
      y: isNaN(y) ? 50 : Math.max(0, Math.min(100, Math.round(y))),
    };
  }

  return { x: 50, y: 50 };
}

export function formatPosition(x, y) {
  const safeX = Math.max(0, Math.min(100, Math.round(x)));
  const safeY = Math.max(0, Math.min(100, Math.round(y)));
  return `${safeX}% ${safeY}%`;
}

/**
 * Calcula el ratio de aspecto actual (ancho / alto) del área de la sección o elemento.
 * Prioriza la dimensión real del DOM para adaptarse exactamente a cualquier ajuste
 * de altura realizado por el usuario (mediante el agarrador de frontera o el inspector),
 * evitando que la imagen recortada se achate o distorsione.
 */
export function getSectionAspectRatio({ sectionId, viewport = "desktop", style = {}, viewports = {} } = {}) {
  const activeDevice = viewport === "mobile" ? "mobile" : "desktop";

  if (typeof window !== "undefined" && sectionId) {
    const el = document.getElementById(sectionId) || document.querySelector(`[data-section-id="${sectionId}"]`);
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect && rect.width > 20 && rect.height > 20) {
        return +(rect.width / rect.height).toFixed(4);
      }
    }
  }

  // Fallback seguro si no está en el DOM (SSR, tests)
  const isMobile = activeDevice === "mobile";
  const vpObj = isMobile ? viewports?.mobile : viewports?.desktop;
  const explicitH = vpObj?.minHeight || vpObj?.frameHeight || (isMobile ? style?.minHeightMobile : style?.minHeightDesktop) || style?.minHeight;
  const numH = typeof explicitH === "number" ? explicitH : parseFloat(explicitH);

  if (numH && numH > 20) {
    const approxW = isMobile ? 390 : 1280;
    return +(approxW / numH).toFixed(4);
  }

  return isMobile ? +(390 / 580).toFixed(4) : +(1536 / 860).toFixed(4);
}

/**
 * BackgroundImagePositioner
 * Puntero interactivo esencial en la barra lateral (Inspector) para ajustar
 * y encuadrar la imagen de fondo tanto en Ordenador como en Móvil.
 * 
 * DESINCRONIZACIÓN TOTAL:
 * La posición y encuadre para Móvil y para PC son 100% independientes.
 * Mover el puntero en Móvil jamás altera PC, y moverlo en PC jamás altera Móvil.
 */
export default function BackgroundImagePositioner({
  style = {},
  viewports = {},
  viewport = "desktop",
  onViewportChange = null,
  sectionId = null,
  imageUrl = null,
  title = null,
  onUpdate = () => {},
}) {
  const activeDevice = viewport === "mobile" ? "mobile" : "desktop";
  const [isDragging, setIsDragging] = useState(false);
  const [dragPos, setDragPos] = useState(null);
  const padRef = useRef(null);

  // Coordenadas completamente desincronizadas:
  // PC lee exclusivamente propiedades de escritorio
  const desktopRaw =
    viewports?.desktop?.backgroundPosition ||
    viewports?.desktop?.objectPosition ||
    style.backgroundPositionDesktop ||
    style.objectPositionDesktop ||
    style.backgroundPosition ||
    style.objectPosition ||
    "50% 50%";

  // Móvil lee exclusivamente propiedades de móvil (SIN heredar de escritorio si no ha sido configurado)
  const mobileRaw =
    viewports?.mobile?.backgroundPosition ||
    viewports?.mobile?.objectPosition ||
    style.backgroundPositionMobile ||
    style.objectPositionMobile ||
    "50% 50%";

  const desktopPos = parsePosition(desktopRaw);
  const mobilePos = parsePosition(mobileRaw);

  const currentPos = activeDevice === "mobile" ? mobilePos : desktopPos;
  const effectivePos = isDragging && dragPos ? dragPos : currentPos;

  // Referencia mutable a los valores más recientes para evitar cierres obsoletos en eventos continuos
  const latestRef = useRef({ style, viewports, activeDevice, onUpdate });
  useEffect(() => {
    latestRef.current = { style, viewports, activeDevice, onUpdate };
  });

  const [isCropperOpen, setIsCropperOpen] = useState(false);
  const [cropAspectRatio, setCropAspectRatio] = useState(null);

  const handleOpenCropper = () => {
    const ratio = getSectionAspectRatio({ sectionId, viewport: activeDevice, style, viewports });
    setCropAspectRatio(ratio);
    setIsCropperOpen(true);
  };

  // Recorte no destructivo por viewport
  const desktopCrop = viewports?.desktop?.crop || style.cropDesktop || null;
  const mobileCrop = viewports?.mobile?.crop || style.cropMobile || null;
  const activeCrop = activeDevice === "mobile" ? mobileCrop : desktopCrop;
  const hasActiveCrop = Boolean(activeCrop && activeCrop.percentCrop);

  const handleApplyCrop = (cropData) => {
    const {
      style: latestStyle,
      viewports: latestViewports,
      activeDevice: currentDevice,
      onUpdate: dispatchUpdate,
    } = latestRef.current;

    if (currentDevice === "mobile") {
      dispatchUpdate({
        style: {
          ...latestStyle,
          cropMobile: cropData,
        },
        viewports: {
          ...(latestViewports || {}),
          mobile: {
            ...((latestViewports && latestViewports.mobile) || {}),
            crop: cropData,
          },
        },
      });
    } else {
      dispatchUpdate({
        style: {
          ...latestStyle,
          cropDesktop: cropData,
        },
        viewports: {
          ...(latestViewports || {}),
          desktop: {
            ...((latestViewports && latestViewports.desktop) || {}),
            crop: cropData,
          },
        },
      });
    }
    setIsCropperOpen(false);
  };

  const handleRestoreCrop = () => {
    const {
      style: latestStyle,
      viewports: latestViewports,
      activeDevice: currentDevice,
      onUpdate: dispatchUpdate,
    } = latestRef.current;

    if (currentDevice === "mobile") {
      dispatchUpdate({
        style: {
          ...latestStyle,
          cropMobile: null,
        },
        viewports: {
          ...(latestViewports || {}),
          mobile: {
            ...((latestViewports && latestViewports.mobile) || {}),
            crop: null,
          },
        },
      });
    } else {
      dispatchUpdate({
        style: {
          ...latestStyle,
          cropDesktop: null,
        },
        viewports: {
          ...(latestViewports || {}),
          desktop: {
            ...((latestViewports && latestViewports.desktop) || {}),
            crop: null,
          },
        },
      });
    }
    setIsCropperOpen(false);
  };

  // Actualizar coordenadas en style y viewports con aislamiento absoluto
  const handleUpdateCoordinates = useCallback((newX, newY) => {
    const formatted = formatPosition(newX, newY);
    const {
      style: latestStyle,
      viewports: latestViewports,
      activeDevice: currentDevice,
      onUpdate: dispatchUpdate,
    } = latestRef.current;

    if (currentDevice === "mobile") {
      dispatchUpdate({
        style: {
          ...latestStyle,
          backgroundPositionMobile: formatted,
          objectPositionMobile: formatted,
        },
        viewports: {
          ...(latestViewports || {}),
          mobile: {
            ...((latestViewports && latestViewports.mobile) || {}),
            backgroundPosition: formatted,
            objectPosition: formatted,
          },
        },
      });
    } else {
      dispatchUpdate({
        style: {
          ...latestStyle,
          backgroundPositionDesktop: formatted,
          objectPositionDesktop: formatted,
          backgroundPosition: formatted,
          objectPosition: formatted,
        },
        viewports: {
          ...(latestViewports || {}),
          desktop: {
            ...((latestViewports && latestViewports.desktop) || {}),
            backgroundPosition: formatted,
            objectPosition: formatted,
          },
        },
      });
    }
  }, []);

  // Restablecer al centro (50% 50%) únicamente del dispositivo activo
  const handleResetToCenter = useCallback(() => {
    setDragPos({ x: 50, y: 50 });
    handleUpdateCoordinates(50, 50);
  }, [handleUpdateCoordinates]);

  // Arrastre interactivo continuo sobre el puntero 2D de la barra lateral
  const handlePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const pad = padRef.current;
    if (!pad) return;

    if (typeof pad.setPointerCapture === "function" && e.pointerId !== undefined) {
      try {
        pad.setPointerCapture(e.pointerId);
      } catch {
        // Fallback si no admite captura
      }
    }

    setIsDragging(true);

    const updateFromCoords = (clientX, clientY) => {
      const currentPad = padRef.current;
      if (!currentPad) return;
      const rect = currentPad.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const rawX = Math.round(((clientX - rect.left) / rect.width) * 100);
      const rawY = Math.round(((clientY - rect.top) / rect.height) * 100);
      const xPercent = Math.max(0, Math.min(100, rawX));
      const yPercent = Math.max(0, Math.min(100, rawY));

      setDragPos({ x: xPercent, y: yPercent });
      handleUpdateCoordinates(xPercent, yPercent);
    };

    updateFromCoords(e.clientX, e.clientY);

    const onPointerMove = (moveEvt) => {
      moveEvt.preventDefault();
      updateFromCoords(moveEvt.clientX, moveEvt.clientY);
    };

    const onPointerUp = (upEvt) => {
      setIsDragging(false);
      setDragPos(null);

      if (pad && typeof pad.releasePointerCapture === "function" && upEvt?.pointerId !== undefined) {
        try {
          pad.releasePointerCapture(upEvt.pointerId);
        } catch {
          // Fallback
        }
      }

      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const bgImageUrl = imageUrl || style.backgroundImage || style.image || style.src;

  return (
    <div className="space-y-2.5 pt-2 border-t border-gray-200">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5">
          <Crosshair className="w-3.5 h-3.5 text-amber-500" />
          <span>{title || "Posición del Fondo (Puntero Interactivo)"}</span>
        </label>

        {/* Selector de Dispositivo Desincronizado (PC vs Móvil) */}
        <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200">
          <button
            type="button"
            onClick={() => onViewportChange && onViewportChange("desktop")}
            className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-all cursor-pointer ${
              activeDevice === "desktop"
                ? "bg-white text-gray-900 shadow-xs border border-gray-200 font-bold"
                : "text-gray-500 hover:text-gray-800"
            }`}
            title="Ajustar encuadre independiente para Ordenador (PC)"
          >
            🖥️ PC
          </button>
          <button
            type="button"
            onClick={() => onViewportChange && onViewportChange("mobile")}
            className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-all cursor-pointer ${
              activeDevice === "mobile"
                ? "bg-white text-gray-900 shadow-xs border border-gray-200 font-bold"
                : "text-gray-500 hover:text-gray-800"
            }`}
            title="Ajustar encuadre independiente para Móvil"
          >
            📱 Móvil
          </button>
        </div>
      </div>

      {/* Puntero Interactivo 2D en la barra lateral con formato adaptado al dispositivo */}
      <div className="space-y-1.5">
        <div
          ref={padRef}
          onPointerDown={handlePointerDown}
          className={`relative w-full ${
            activeDevice === "mobile" ? "h-36 max-w-[200px] mx-auto" : "h-32"
          } rounded-xl overflow-hidden border-2 border-gray-300 shadow-inner cursor-crosshair select-none bg-neutral-900 transition-all hover:border-amber-400 group`}
          title={`Haz clic o arrastra el puntero para encuadrar en ${activeDevice === "mobile" ? "Móvil" : "PC"}`}
        >
          {/* Miniatura de la imagen de fondo con previsualización en vivo */}
          {bgImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={bgImageUrl}
              alt=""
              className="w-full h-full pointer-events-none select-none opacity-85 transition-all duration-75"
              style={{
                objectFit: style.backgroundFit || style.objectFit || "cover",
                objectPosition: `${effectivePos.x}% ${effectivePos.y}%`,
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs font-mono">
              Sin imagen de fondo
            </div>
          )}

          {/* Cuadrícula de guía sutil de regla de tercios */}
          <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 border border-white/10">
            <div className="border-r border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div className="border-r border-b border-white/10" />
            <div />
          </div>

          {/* Puntero interactivo / Retícula del objetivo */}
          <div
            className={`absolute w-7 h-7 -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-75 ${
              isDragging ? "scale-110" : ""
            }`}
            style={{ left: `${effectivePos.x}%`, top: `${effectivePos.y}%` }}
          >
            <div className="w-full h-full rounded-full border-2 border-amber-400 bg-amber-400/30 shadow-[0_0_10px_rgba(251,191,36,0.9)] flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-black" />
            </div>
            <div className="absolute top-1/2 left-0 right-0 h-px bg-amber-400/80 -z-10" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-amber-400/80 -z-10" />
          </div>

          {/* Etiqueta de ayuda */}
          <div className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-gray-300 pointer-events-none backdrop-blur-xs font-medium">
            {activeDevice === "mobile" ? "Encuadre Móvil" : "Encuadre PC"}
          </div>
        </div>

        {/* Coordenadas numéricas + Indicador Desincronizado + Botón Centrar */}
        <div className="flex items-center justify-between text-[11px] text-gray-500 px-1 pt-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] text-gray-500">
              {activeDevice === "mobile" ? "📱 Móvil: " : "🖥️ PC: "}
              <strong className="text-gray-800">{effectivePos.x}%, {effectivePos.y}%</strong>
            </span>
            <span className="text-[9px] text-gray-400 font-sans">(Independiente)</span>
          </div>
          <button
            type="button"
            onClick={handleResetToCenter}
            className="hover:text-black font-semibold flex items-center gap-1 text-[11px] text-gray-600 hover:text-gray-900 cursor-pointer transition-colors"
            title={`Centrar fondo de ${activeDevice === "mobile" ? "móvil" : "PC"} al 50% 50%`}
          >
            <RotateCcw className="w-3 h-3 text-gray-400" />
            <span>Centrar</span>
          </button>
        </div>

        {/* Fila de Recorte No Destructivo (react-easy-crop) */}
        {bgImageUrl && (
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handleOpenCropper}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                hasActiveCrop
                  ? "bg-blue-50 text-blue-700 border border-blue-300 hover:bg-blue-100 shadow-2xs font-bold"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200"
              }`}
              title={`Recortar imagen en ${activeDevice === "mobile" ? "Móvil" : "PC"}`}
            >
              <Crop className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {hasActiveCrop
                  ? `Recorte activo (${activeDevice === "mobile" ? "Móvil" : "PC"})`
                  : `Recortar imagen (${activeDevice === "mobile" ? "Móvil" : "PC"})`}
              </span>
            </button>

            {hasActiveCrop && (
              <button
                type="button"
                onClick={handleRestoreCrop}
                className="py-1.5 px-2 rounded-lg text-[11px] font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center gap-1 shrink-0"
                title="Elimina el recorte y devuelve la imagen a su estado actual sin recorte (conservando su posición de encuadre)"
              >
                <RotateCcw className="w-3 h-3 text-amber-600" />
                <span>Restaurar</span>
              </button>
            )}
          </div>
        )}

        {/* Modal de Recorte No Destructivo */}
        {isCropperOpen && bgImageUrl && (
          <ImageCropperModal
            isOpen={isCropperOpen}
            imageUrl={bgImageUrl}
            initialCrop={activeCrop}
            aspectRatio={cropAspectRatio || getSectionAspectRatio({ sectionId, viewport: activeDevice, style, viewports })}
            viewport={activeDevice}
            title={title || "Recortar imagen"}
            onApply={handleApplyCrop}
            onCancel={() => {
              setIsCropperOpen(false);
              setCropAspectRatio(null);
            }}
            onRestore={handleRestoreCrop}
          />
        )}
      </div>
    </div>
  );
}
