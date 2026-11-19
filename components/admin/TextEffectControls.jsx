"use client";

import React from "react";
import { Sparkles, Play, Pause, Activity, Zap } from "lucide-react";

const EFFECTS = [
  { id: "none", label: "Ninguno", desc: "Estático estándar" },
  { id: "reveal", label: "Aparición 3D", desc: "Escalonado con perspectiva y blur" },
  { id: "wave", label: "Onda Fluida", desc: "Onda sinusoidal continua en Y/Z" },
  { id: "tilt", label: "Inclinación 3D", desc: "Orientado al cursor con lerp" },
  { id: "squash", label: "Aplastar al pulsar", desc: "Física de muelle y compresión táctil" },
  { id: "ring", label: "Anillo 3D", desc: "Toroide plano giratorio en profundidad" },
  { id: "variable-axes", label: "Ejes Variables", desc: "Morphing continuo de ejes tipográficos" },
];

export default function TextEffectControls({
  style = {},
  onChange = () => {},
}) {
  const currentEffect = style.textEffect || "none";
  const currentIntensity = style.textEffectIntensity ?? 1;
  const isAnimationPaused = Boolean(style.textEffectPaused);

  return (
    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-purple-600" />
          <span>Efecto de Texto Reactivo</span>
        </label>

        {currentEffect !== "none" && (
          <button
            type="button"
            onClick={() => onChange({ ...style, textEffectPaused: !isAnimationPaused })}
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 transition-colors ${
              isAnimationPaused
                ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
            }`}
            title={isAnimationPaused ? "Reanudar vista previa" : "Pausar vista previa en editor"}
          >
            {isAnimationPaused ? (
              <>
                <Pause className="w-2.5 h-2.5" /> Pausado
              </>
            ) : (
              <>
                <Play className="w-2.5 h-2.5" /> Activo
              </>
            )}
          </button>
        )}
      </div>

      {/* Selector de efecto */}
      <div className="grid grid-cols-2 gap-1.5">
        {EFFECTS.map((eff) => {
          const isSelected = currentEffect === eff.id;
          return (
            <button
              key={eff.id}
              type="button"
              onClick={() => onChange({ ...style, textEffect: eff.id })}
              className={`text-left p-2 rounded-lg border text-xs transition-all ${
                isSelected
                  ? "bg-black text-white border-black shadow-xs font-semibold"
                  : "bg-white text-gray-700 border-gray-200 hover:border-gray-300 hover:bg-gray-50/70"
              }`}
            >
              <div className="font-bold text-[11px] truncate">{eff.label}</div>
              <div className={`text-[9px] truncate mt-0.5 ${isSelected ? "text-neutral-300" : "text-gray-400"}`}>
                {eff.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Control de intensidad (si hay efecto activo y no es none) */}
      {currentEffect !== "none" && (
        <div className="pt-2 border-t border-gray-200/80 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-gray-700 flex items-center gap-1">
              <Activity className="w-3 h-3 text-purple-600" /> Intensidad del Efecto:
            </span>
            <span className="font-mono text-gray-500 font-bold">
              {currentIntensity < 0.8 ? "Sutil" : currentIntensity > 1.2 ? "Intenso" : "Normal"} ({Math.round(currentIntensity * 100)}%)
            </span>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min="0.5"
              max="1.5"
              step="0.1"
              value={currentIntensity}
              onChange={(e) => onChange({ ...style, textEffectIntensity: parseFloat(e.target.value) })}
              className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
