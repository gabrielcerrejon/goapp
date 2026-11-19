"use client";

import React, { useState } from "react";
import { Sparkles, Sliders, AlertTriangle, Smartphone, Monitor, RotateCcw } from "lucide-react";
import {
  DEFAULT_TEXT_GLOW,
  GLOW_COLOR_PRESETS,
  buildTextGlowShadow,
  getContrastRatio,
  isContrastSufficient,
  resolveFontClass,
  resolveFontOverrides,
} from "@/lib/editor/textStyle";
import { getElementViewport, buildIsolatedElementUpdate } from "@/lib/builder/viewport";

/**
 * TextGlowControls
 * Control de Resplandor de Texto (Text Glow / Halo Luminoso) para el Inspector.
 * - Multi-capa mediante `text-shadow` (ESTRICTAMENTE SIN `filter: blur`).
 * - Color, Intensidad (radio px) y Opacidad con presets rápidos y ajuste fino.
 * - Aislado e independiente por Viewport (PC vs Móvil).
 * - Aviso discreto de accesibilidad si el contraste con el fondo es bajo.
 */
export default function TextGlowControls({
  element = {},
  activeDevice = "desktop",
  onDeviceChange = null,
  onUpdate = () => {},
  backgroundColor = "#ffffff",
  textColor = "#09090b",
}) {
  const currentVp = getElementViewport(element, activeDevice);
  const glowConfig = currentVp.textGlow || element.style?.textGlow || DEFAULT_TEXT_GLOW;

  const isActive = Boolean(glowConfig.active);
  const glowColor = glowConfig.color || "#ffffff";
  const glowRadius = Number(glowConfig.radius ?? 12);
  const glowOpacity = Number(glowConfig.opacity ?? 0.8);

  // Comprobación de accesibilidad WCAG 2.1
  const isLarge = element.type === "heading" || parseInt(currentVp.fontSize || "24", 10) >= 24;
  const contrastRatio = getContrastRatio(textColor, backgroundColor);
  const hasGoodContrast = isContrastSufficient(textColor, backgroundColor, isLarge);

  const handleToggleActive = (e) => {
    const nextActive = e.target.checked;
    const nextGlow = {
      ...glowConfig,
      active: nextActive,
    };
    onUpdate(buildIsolatedElementUpdate(element, activeDevice, { textGlow: nextGlow }));
  };

  const handleUpdateProp = (patch) => {
    const nextGlow = {
      ...glowConfig,
      active: true,
      ...patch,
    };
    onUpdate(buildIsolatedElementUpdate(element, activeDevice, { textGlow: nextGlow }));
  };

  const handleResetGlow = () => {
    onUpdate(buildIsolatedElementUpdate(element, activeDevice, { textGlow: { ...DEFAULT_TEXT_GLOW, active: false } }));
  };

  const previewShadow = buildTextGlowShadow(isActive ? glowConfig : null);

  return (
    <div className="p-3.5 bg-white rounded-xl border border-gray-200/90 shadow-2xs space-y-3">
      {/* Cabecera del control con switch on/off y selector de dispositivo */}
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5 cursor-pointer">
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>Resplandor de Texto (Halo Luminoso)</span>
        </label>

        <div className="flex items-center gap-2">
          {/* Selector de dispositivo independiente */}
          {onDeviceChange && (
            <div className="flex items-center bg-gray-100 p-0.5 rounded-md border border-gray-200">
              <button
                type="button"
                onClick={() => onDeviceChange("desktop")}
                className={`px-1.5 py-0.5 text-[9px] font-semibold rounded transition-all cursor-pointer ${
                  activeDevice === "desktop"
                    ? "bg-white text-gray-900 shadow-2xs font-bold border border-gray-200"
                    : "text-gray-500 hover:text-gray-800"
                }`}
                title="Configurar resplandor para Ordenador (PC)"
              >
                🖥️ PC
              </button>
              <button
                type="button"
                onClick={() => onDeviceChange("mobile")}
                className={`px-1.5 py-0.5 text-[9px] font-semibold rounded transition-all cursor-pointer ${
                  activeDevice === "mobile"
                    ? "bg-white text-gray-900 shadow-2xs font-bold border border-gray-200"
                    : "text-gray-500 hover:text-gray-800"
                }`}
                title="Configurar resplandor para Móvil"
              >
                📱 Móvil
              </button>
            </div>
          )}

          {/* Toggle Activar / Desactivar */}
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={handleToggleActive}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-amber-500"></div>
          </label>
        </div>
      </div>

      {/* Controles expandidos cuando el resplandor está activo */}
      {isActive && (
        <div className="space-y-3 pt-1 border-t border-gray-100">
          {/* Paleta rápida de presets de color */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-semibold text-gray-600">Color del Resplandor</span>
              <span className="text-[10px] font-mono text-gray-500 uppercase">{glowColor}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 mb-2">
              {GLOW_COLOR_PRESETS.map((preset) => {
                const isSelected = glowColor.toLowerCase() === preset.color.toLowerCase();
                return (
                  <button
                    key={preset.color}
                    type="button"
                    onClick={() => handleUpdateProp({ color: preset.color })}
                    className={`flex items-center gap-1.5 p-1 rounded-md border text-left transition-all ${
                      isSelected
                        ? "border-amber-500 bg-amber-50/50 shadow-2xs font-semibold ring-1 ring-amber-400"
                        : "border-gray-200 bg-gray-50/50 hover:bg-gray-100 text-gray-700"
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-black/10 shadow-inner"
                      style={{ backgroundColor: preset.color, boxShadow: `0 0 6px ${preset.color}` }}
                    />
                    <span className="text-[9px] truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Selector de color libre y entrada hex */}
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={glowColor.startsWith("#") ? glowColor : "#ffffff"}
                onChange={(e) => handleUpdateProp({ color: e.target.value })}
                className="w-7 h-7 rounded border border-gray-300 cursor-pointer p-0.5 bg-white shrink-0"
                title="Elegir color personalizado"
              />
              <input
                type="text"
                value={glowColor}
                onChange={(e) => handleUpdateProp({ color: e.target.value })}
                placeholder="#ffffff"
                className="flex-1 text-[11px] font-mono border border-gray-200 rounded px-2 py-1 bg-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Slider: Intensidad / Radio de desenfoque (px) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-gray-700">Intensidad (Radio)</span>
              <span className="font-mono text-gray-600 font-bold bg-gray-100 px-1.5 py-0.5 rounded text-[9px]">
                {glowRadius}px
              </span>
            </div>
            <input
              type="range"
              min="2"
              max="40"
              step="1"
              value={glowRadius}
              onChange={(e) => handleUpdateProp({ radius: parseInt(e.target.value, 10) })}
              className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[8px] text-gray-400 font-mono">
              <span>2px (Sutil)</span>
              <span>12px (Estándar)</span>
              <span>40px (Máximo)</span>
            </div>
          </div>

          {/* Slider: Opacidad */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-gray-700">Opacidad del Halo</span>
              <span className="font-mono text-gray-600 font-bold bg-gray-100 px-1.5 py-0.5 rounded text-[9px]">
                {Math.round(glowOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={glowOpacity}
              onChange={(e) => handleUpdateProp({ opacity: parseFloat(e.target.value) })}
              className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[8px] text-gray-400 font-mono">
              <span>10% (Tenue)</span>
              <span>80% (Brillante)</span>
              <span>100% (Neón puro)</span>
            </div>
          </div>

          {/* Mini previsualización en vivo dentro del inspector */}
          <div className="rounded-lg p-3 bg-neutral-900 border border-neutral-800 text-center select-none overflow-visible">
            <p className="text-[9px] uppercase tracking-wider text-neutral-400 font-mono mb-1">
              Vista previa en {activeDevice === "mobile" ? "Móvil" : "PC"}:
            </p>
            <p
              className={`text-base font-bold tracking-tight inline-block ${resolveFontClass(element.style)}`}
              style={{
                color: textColor || "#ffffff",
                textShadow: previewShadow,
                ...resolveFontOverrides(element.style),
              }}
            >
              {element.content?.text || "Aa CoreReset Glow"}
            </p>
          </div>

          {/* Botón para restablecer */}
          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={handleResetGlow}
              className="text-[10px] text-gray-500 hover:text-red-600 flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Desactivar y restablecer</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. AVISO DISCRETO DE ACCESIBILIDAD (WCAG 2.1) */}
      {!hasGoodContrast && (
        <div className="flex items-start gap-2 p-2 bg-amber-50/80 border border-amber-200/80 rounded-lg text-amber-800 text-[10px] leading-tight">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-semibold">Contraste bajo ({contrastRatio.toFixed(1)}:1 con el fondo): </span>
            <span>
              {isActive
                ? "El resplandor configurado ayuda a perfilar el texto frente al fondo."
                : "Se aconseja activar un resplandor o ajustar el color para facilitar la lectura."}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
