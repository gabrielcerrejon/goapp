"use client";

import React from "react";
import { SlidersHorizontal, ArrowLeftRight, Play, Eye, Check, ChevronRight, Sparkles } from "lucide-react";

/**
 * CarouselSettingsEditor
 * Panel de configuración interactiva para cualquier elemento o sección de tipo carrusel:
 * - Galería de Imágenes
 * - Bento Grid
 * - Colecciones / Categorías Destacadas
 * - Productos Destacados
 * 
 * Opciones controladas:
 * 1. "flechas": Flechas discretas en la barra inferior (sin botones flotantes superpuestos)
 * 2. "deslizar automatico": Auto-avance fluido con pausa al pasar el ratón (hover)
 * 3. "deslizar de 1 en 1": Sale 1 elemento, se detiene, y avanza al siguiente de forma individual
 */
export default function CarouselSettingsEditor({
  carouselConfig = {},
  onChange = () => {},
  title = "Opciones de Carrusel",
  subtitle = "Personaliza el deslizamiento y navegación táctil en la versión móvil.",
}) {
  const showArrows = carouselConfig.showArrows !== false;
  const autoPlay = Boolean(carouselConfig.autoPlay);
  const slideOneByOne = Boolean(carouselConfig.slideOneByOne);
  const autoPlayInterval = carouselConfig.autoPlayInterval || 3500;

  const updateSetting = (key, value) => {
    onChange({
      ...carouselConfig,
      enabled: true,
      [key]: value,
    });
  };

  return (
    <div className="p-3.5 bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/50 rounded-xl border border-indigo-200/80 shadow-xs space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
              <span>{title}</span>
              <span className="text-[9px] font-mono font-bold bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded-full border border-amber-300/50">
                Solo Móvil
              </span>
            </h4>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-gray-600 leading-snug">
        {subtitle} En ordenador los elementos se organizan siempre como bloques fijos colocados.
      </p>

      {/* Grid de las 3 Opciones Principales */}
      <div className="space-y-2.5">
        {/* ================= 1. FLECHAS ================= */}
        <div className="p-2.5 rounded-lg border bg-white transition-all shadow-2xs hover:border-indigo-300">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold transition-colors ${
                showArrows ? "bg-black text-white" : "bg-gray-100 text-gray-500"
              }`}>
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </span>
              <div>
                <span className="text-xs font-bold text-gray-900 block leading-tight">Flechas</span>
                <span className="text-[10px] text-gray-500 block leading-tight">
                  Botones táctiles en barra inferior (estilo Bento y Galería)
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => updateSetting("showArrows", !showArrows)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                showArrows ? "bg-black" : "bg-gray-200"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                  showArrows ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {/* ================= 2. DESLIZAR AUTOMÁTICO ================= */}
        <div className="p-2.5 rounded-lg border bg-white transition-all shadow-2xs hover:border-indigo-300">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold transition-colors ${
                autoPlay ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-500"
              }`}>
                <Play className="w-3.5 h-3.5 fill-current" />
              </span>
              <div>
                <span className="text-xs font-bold text-gray-900 block leading-tight">Deslizar automático</span>
                <span className="text-[10px] text-gray-500 block leading-tight">
                  Avanza automáticamente (se pausa al pasar el ratón)
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => updateSetting("autoPlay", !autoPlay)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                autoPlay ? "bg-emerald-600" : "bg-gray-200"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                  autoPlay ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Ajuste de velocidad cuando está activo el autoPlay */}
          {autoPlay && (
            <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between">
              <span className="text-[10px] font-semibold text-gray-600">Intervalo de cambio:</span>
              <div className="flex items-center gap-1">
                {[
                  { label: "2.5s", val: 2500 },
                  { label: "3.5s", val: 3500 },
                  { label: "5s", val: 5000 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateSetting("autoPlayInterval", preset.val)}
                    className={`px-2 py-0.5 text-[10px] rounded font-semibold transition-all ${
                      autoPlayInterval === preset.val
                        ? "bg-emerald-600 text-white font-bold shadow-2xs"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ================= 3. DESLIZAR DE 1 EN 1 ================= */}
        <div className="p-2.5 rounded-lg border bg-white transition-all shadow-2xs hover:border-indigo-300">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold transition-colors ${
                slideOneByOne ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-500"
              }`}>
                <span className="font-mono text-xs">1:1</span>
              </span>
              <div>
                <span className="text-xs font-bold text-gray-900 block leading-tight">Deslizar de 1 en 1</span>
                <span className="text-[10px] text-gray-500 block leading-tight">
                  Sale 1, se para, y avanza a la siguiente de 1 en 1
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => updateSetting("slideOneByOne", !slideOneByOne)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                slideOneByOne ? "bg-indigo-600" : "bg-gray-200"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                  slideOneByOne ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Resumen de Estado */}
      <div className="flex items-center justify-between text-[10px] font-mono bg-indigo-100/60 text-indigo-900 px-2.5 py-1.5 rounded-lg border border-indigo-200/50">
        <span className="font-semibold">Modo activo:</span>
        <span className="font-bold flex items-center gap-1.5">
          <span>{showArrows ? "Flechas ✓" : "Sin flechas"}</span>
          <span>•</span>
          <span>{autoPlay ? `Auto (${(autoPlayInterval / 1000).toFixed(1)}s)` : "Manual"}</span>
          <span>•</span>
          <span>{slideOneByOne ? "1 en 1" : "Flujo múltiple"}</span>
        </span>
      </div>
    </div>
  );
}
