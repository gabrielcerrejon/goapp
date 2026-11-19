"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Cropper from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";
import { Crop, ZoomIn, ZoomOut, RotateCcw, X, Check, Monitor, Smartphone } from "lucide-react";

export default function ImageCropperModal({
  isOpen = false,
  imageUrl = "",
  initialCrop = null,
  aspectRatio = null,
  viewport = "desktop",
  title = "Recortar Imagen",
  onApply = () => {},
  onCancel = () => {},
  onRestore = () => {},
}) {
  const isMobileViewport = viewport === "mobile";
  const defaultAspect = aspectRatio || (isMobileViewport ? 390 / 580 : 1536 / 860);

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState(defaultAspect);
  const [croppedAreaPercentages, setCroppedAreaPercentages] = useState(null);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  // Inicializar estado cuando se abre el modal: el área de recorte toma siempre el área actual de la sección
  useEffect(() => {
    if (isOpen) {
      setAspect(defaultAspect);
      if (initialCrop && initialCrop.crop) {
        setCrop(initialCrop.crop);
        setZoom(initialCrop.zoom || 1);
      } else {
        setCrop({ x: 0, y: 0 });
        setZoom(1);
      }
    }
  }, [isOpen, defaultAspect]);

  const onCropCompleteCallback = useCallback((croppedAreaPercentagesArg, croppedAreaPixelsArg) => {
    // Validar cuál argumento contiene los porcentajes (0..100) y cuál los píxeles
    let percentObj = croppedAreaPercentagesArg;
    let pixelObj = croppedAreaPixelsArg;

    // Salvaguarda: si por alguna razón vinieran invertidos
    if (
      percentObj &&
      (percentObj.width > 100 || percentObj.height > 100) &&
      pixelObj &&
      pixelObj.width <= 100 &&
      pixelObj.height <= 100
    ) {
      percentObj = croppedAreaPixelsArg;
      pixelObj = croppedAreaPercentagesArg;
    }

    setCroppedAreaPercentages(percentObj);
    setCroppedAreaPixels(pixelObj);
  }, []);

  const handleApply = useCallback(() => {
    let finalPercentCrop = croppedAreaPercentages || initialCrop?.percentCrop;
    if (!finalPercentCrop) {
      onCancel();
      return;
    }

    // Normalización de seguridad: si las dimensiones están en píxeles (> 100), usar pixelObj si fuera porcentaje
    if (finalPercentCrop.width > 100 || finalPercentCrop.height > 100) {
      if (croppedAreaPixels && croppedAreaPixels.width <= 100 && croppedAreaPixels.height <= 100) {
        finalPercentCrop = croppedAreaPixels;
      }
    }

    onApply({
      percentCrop: finalPercentCrop,
      pixelCrop: croppedAreaPixels,
      crop,
      zoom,
      aspect,
    });
  }, [croppedAreaPercentages, croppedAreaPixels, initialCrop, crop, zoom, aspect, onApply, onCancel]);

  // Manejador de teclado: Enter aplica, Escape cancela
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleApply();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleApply, onCancel]);

  if (!isOpen || !imageUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modal de recorte no destructivo"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-4xl bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-neutral-100 max-h-[92vh]">
        
        {/* Cabecera */}
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight text-white">{title}</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700">
                  {isMobileViewport ? (
                    <>
                      <Smartphone className="w-3 h-3 text-emerald-400" />
                      Vista Móvil
                    </>
                  ) : (
                    <>
                      <Monitor className="w-3 h-3 text-blue-400" />
                      Vista Ordenador
                    </>
                  )}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Ajusta el encuadre. Se guarda por dispositivo sin alterar la imagen original.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar recorte"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Área del Cropper */}
        <div className="relative w-full h-[52vh] sm:h-[58vh] bg-neutral-950">
          <Cropper
            image={imageUrl}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropCompleteCallback}
            showGrid={true}
            cropShape="rect"
            style={{
              containerStyle: { background: "#0a0a0c" },
              cropAreaStyle: {
                border: "2px solid #3b82f6",
                boxShadow: "0 0 0 9999em rgba(0, 0, 0, 0.75)",
              },
            }}
          />
        </div>

        {/* Barra de Controles: Zoom & Aspectos */}
        <div className="px-5 py-3 border-t border-neutral-800/80 bg-neutral-950/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          
          {/* Control de Zoom */}
          <div className="flex items-center gap-2.5">
            <span className="text-neutral-400 font-medium text-[11px] flex items-center gap-1.5">
              <ZoomOut className="w-3.5 h-3.5" />
              Zoom
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.1).toFixed(2)))}
              className="w-7 h-7 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center font-bold text-sm"
              title="Reducir zoom"
            >
              -
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-28 sm:w-36 accent-blue-500 cursor-pointer"
              aria-label="Nivel de zoom"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))}
              className="w-7 h-7 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center font-bold text-sm"
              title="Aumentar zoom"
            >
              +
            </button>
            <span className="font-mono text-neutral-400 text-[11px] w-10">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* Selector de Proporción / Aspect Ratio */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-neutral-400 font-medium text-[11px] mr-1">Proporción:</span>
            {[
              { label: "Sección actual", val: defaultAspect },
              { label: "16:9", val: 16 / 9 },
              { label: "4:3", val: 4 / 3 },
              { label: "1:1", val: 1 },
              { label: "Libre", val: undefined },
            ].map((opt, i) => {
              const isActive = (aspect === opt.val) || (opt.val && aspect && Math.abs(aspect - opt.val) < 0.01);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setAspect(opt.val)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-all ${
                    isActive
                      ? "bg-blue-600 text-white font-bold shadow-xs"
                      : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Botonera de Acción */}
        <div className="px-5 py-3 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between gap-3">
          {/* Botón Restaurar original */}
          <button
            type="button"
            onClick={onRestore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 border border-amber-500/20 transition-colors"
            title="Elimina el recorte y recupera la imagen completa conservando la posición de encuadre"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar original
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
            >
              Cancelar (Esc)
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-md transition-all"
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar recorte (Enter)
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
