"use client";

import React, { useState, useEffect, useCallback } from "react";
import Cropper from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";
import { Crop, ZoomIn, ZoomOut, Check, X, Sparkles, Loader2, RefreshCw } from "lucide-react";

/**
 * Recorta la imagen en un Canvas HTML5 a partir de las coordenadas en píxeles
 * generadas por react-easy-crop y devuelve un Blob listo para compresión y subida.
 */
export async function getCroppedImageBlob(imageSrc, cropPixels) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const cropW = Math.max(1, Math.round(cropPixels.width));
        const cropH = Math.max(1, Math.round(cropPixels.height));

        const canvas = document.createElement("canvas");
        canvas.width = cropW;
        canvas.height = cropH;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return reject(new Error("No se pudo inicializar el contexto de imagen."));
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        ctx.drawImage(
          image,
          Math.round(cropPixels.x),
          Math.round(cropPixels.y),
          cropW,
          cropH,
          0,
          0,
          cropW,
          cropH
        );

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              return reject(new Error("Error al exportar el recorte de la imagen."));
            }
            resolve(blob);
          },
          "image/jpeg",
          0.92
        );
      } catch (err) {
        reject(err);
      }
    };
    image.onerror = (err) => reject(new Error("No se pudo cargar la imagen para recortar."));
    image.src = imageSrc;
  });
}

const ASPECT_RATIO_PRESETS = [
  { label: "1:1 (Catálogo)", value: 1, desc: "Cuadrado estándar" },
  { label: "4:5 (Vertical)", value: 4 / 5, desc: "Lookbook / Moda" },
  { label: "3:4 (Prenda)", value: 3 / 4, desc: "Ficha de ropa" },
  { label: "4:3 (Horizontal)", value: 4 / 3, desc: "Panorámico medio" },
  { label: "16:9", value: 16 / 9, desc: "Apaisado ancho" },
  { label: "Libre", value: undefined, desc: "Sin proporción fija" },
];

export default function ProductImageCropperModal({
  isOpen = false,
  item = null,
  queueIndex = 0,
  queueTotal = 1,
  isProcessing = false,
  onApply = () => {},
  onSkip = () => {},
  onCancel = () => {},
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState(1); // 1:1 Cuadrado por defecto para productos
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  // Reiniciar estado cuando cambia la imagen o se abre el modal
  useEffect(() => {
    if (isOpen && item) {
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setAspect(1);
      setCroppedAreaPixels(null);
    }
  }, [isOpen, item]);

  const onCropCompleteCallback = useCallback((croppedAreaPercent, croppedPixels) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!croppedAreaPixels || isProcessing) return;
    await onApply(croppedAreaPixels);
  }, [croppedAreaPixels, isProcessing, onApply]);

  // Teclado: Enter confirma, Esc cancela
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      } else if (e.key === "Enter" && !e.shiftKey && !isProcessing) {
        e.preventDefault();
        handleConfirm();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isProcessing, handleConfirm, onCancel]);

  if (!isOpen || !item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modal de recorte de fotos de producto"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-3xl bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-neutral-100 max-h-[94vh]">
        
        {/* Cabecera del modal */}
        <div className="px-4 sm:px-5 py-3 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Crop className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight text-white truncate">
                  {item.isReplacement ? "Cambiar y recortar foto del producto" : "Recortar foto del producto"}
                </h3>
                {queueTotal > 1 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 shrink-0">
                    Foto {queueIndex + 1} de {queueTotal}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                {item.name || "Ajusta el encuadre de la prenda antes de subirla"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            aria-label="Cerrar modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Aviso de buenas prácticas y compresión */}
        <div className="px-4 sm:px-5 py-2 bg-neutral-950/40 border-b border-neutral-800/60 flex items-center justify-between text-[11px] text-neutral-400 gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              Recomendado: <strong>1:1 Cuadrado</strong> para catálogo uniforme en tienda.
            </span>
          </div>
          <span className="text-[10px] text-neutral-500 shrink-0 hidden sm:inline">
            Compresión WebP automática tras recortar
          </span>
        </div>

        {/* Área del Cropper */}
        <div className="relative w-full h-[45vh] sm:h-[52vh] bg-neutral-950 select-none">
          <Cropper
            image={item.objectUrl}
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

          {isProcessing && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-20">
              <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
              <p className="text-xs font-semibold text-white">Comprimiendo y procesando imagen en WebP...</p>
            </div>
          )}
        </div>

        {/* Controles de Zoom & Selección de Proporciones */}
        <div className="px-4 sm:px-5 py-3 border-t border-neutral-800/80 bg-neutral-950/60 flex flex-wrap items-center justify-between gap-3 text-xs">
          
          {/* Zoom */}
          <div className="flex items-center gap-2">
            <span className="text-neutral-400 font-medium text-[11px] flex items-center gap-1">
              <ZoomOut className="w-3 h-3" />
              <span>Zoom</span>
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.1).toFixed(2)))}
              disabled={isProcessing}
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
              disabled={isProcessing}
              className="w-24 sm:w-32 accent-blue-500 cursor-pointer"
              aria-label="Nivel de zoom"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))}
              disabled={isProcessing}
              className="w-7 h-7 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center font-bold text-sm"
              title="Aumentar zoom"
            >
              +
            </button>
            <span className="font-mono text-neutral-400 text-[11px] w-9">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* Proporciones de catálogo */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-neutral-400 font-medium text-[11px] mr-1">Proporción:</span>
            {ASPECT_RATIO_PRESETS.map((preset, idx) => {
              const isActive = aspect === preset.value || (preset.value && aspect && Math.abs(aspect - preset.value) < 0.01);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setAspect(preset.value)}
                  disabled={isProcessing}
                  title={preset.desc}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-all ${
                    isActive
                      ? "bg-blue-600 text-white font-bold shadow-xs"
                      : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Nota fija informativa */}
        <div className="px-4 sm:px-5 py-2 bg-neutral-950/90 border-t border-neutral-800 text-[11px] text-neutral-400 flex items-center justify-between">
          <p className="text-[10px] sm:text-[11px] text-neutral-400">
            🔒 Una vez recortada y subida, no se puede reeditar para proteger la compresión, pero siempre podrás sustituirla o eliminarla.
          </p>
        </div>

        {/* Botonera de Acción */}
        <div className="px-4 sm:px-5 py-3 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSkip}
              disabled={isProcessing}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-700 transition-colors disabled:opacity-50"
              title="Sube la foto completa tal como está sin aplicar recorte"
            >
              Subir sin recortar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Procesando...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {queueTotal > 1 && queueIndex < queueTotal - 1
                      ? "Confirmar y siguiente"
                      : item.isReplacement
                      ? "Confirmar y sustituir"
                      : "Confirmar y subir"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
