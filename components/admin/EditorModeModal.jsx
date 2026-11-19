"use client";

import { useState } from "react";
import { Sparkles, Zap, Check, ArrowRight, ShieldCheck, HeartHandshake, HelpCircle } from "lucide-react";

export default function EditorModeModal({
  isOpen,
  currentMode,
  onSelectMode,
  onClose,
}) {
  const [selected, setSelected] = useState(currentMode || "easy");
  const [remember, setRemember] = useState(true);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onSelectMode(selected, remember);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden">
        
        {/* Header con gradiente amigable */}
        <div className="p-6 sm:p-8 pb-4 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold mb-3 border border-emerald-200">
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Elige tu experiencia de trabajo</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
            ¿Cómo prefieres editar tu web hoy?
          </h2>
          <p className="text-sm text-gray-500 mt-2 max-w-lg mx-auto">
            Hemos preparado dos formas de trabajar. Puedes cambiar de una a otra en cualquier momento con un solo clic.
          </p>
        </div>

        {/* Las dos opciones */}
        <div className="p-6 sm:p-8 pt-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* 1. MODO FÁCIL */}
          <div
            onClick={() => setSelected("easy")}
            className={`group relative p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
              selected === "easy"
                ? "border-emerald-600 bg-emerald-50/40 shadow-md ring-2 ring-emerald-500/20"
                : "border-gray-200 hover:border-gray-300 bg-white"
            }`}
          >
            {/* Badge de recomendación */}
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                <Sparkles className="w-3 h-3 text-emerald-600" />
                Recomendado
              </span>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
                selected === "easy"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-gray-300"
              }`}>
                {selected === "easy" && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>

            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <span>Modo Fácil</span>
                <span className="text-xs font-normal text-gray-500">(Sin líos)</span>
              </h3>
              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                Diseñado para quienes <strong>no quieren complicarse con la tecnología</strong>. Cambia textos, fotos y ofertas en minutos como rellenando una ficha sencilla.
              </p>

              <div className="mt-4 pt-3 border-t border-gray-100 space-y-2 text-[11px] text-gray-600">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Edición de textos y fotos directa</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Interruptores gigantes de Mostrar / Ocultar</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Cero términos técnicos ni menús raros</span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3">
              <span className={`text-xs font-bold block text-center py-2 rounded-xl transition-all ${
                selected === "easy"
                  ? "bg-emerald-600 text-white"
                  : "bg-gray-100 text-gray-700 group-hover:bg-gray-200"
              }`}>
                Elegir Modo Fácil
              </span>
            </div>
          </div>

          {/* 2. MODO PRO / AVANZADO */}
          <div
            onClick={() => setSelected("pro")}
            className={`group relative p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
              selected === "pro"
                ? "border-neutral-900 bg-neutral-50 shadow-md ring-2 ring-neutral-900/10"
                : "border-gray-200 hover:border-gray-300 bg-white"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-neutral-200 text-neutral-800 font-mono">
                <Zap className="w-3 h-3 text-neutral-800" />
                Control Total
              </span>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
                selected === "pro"
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-gray-300"
              }`}>
                {selected === "pro" && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>

            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <span>Modo Pro</span>
                <span className="text-xs font-normal text-gray-500">(Avanzado)</span>
              </h3>
              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                Para administradores y diseñadores con control total. Simulador interactivo en tiempo real, árbol de capas DOM y componentes complejos.
              </p>

              <div className="mt-4 pt-3 border-t border-gray-100 space-y-2 text-[11px] text-gray-600">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 shrink-0" />
                  <span>Simulador de portátil y móvil en vivo</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 shrink-0" />
                  <span>Árbol de capas y contenedores DOM</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 shrink-0" />
                  <span>Edición de componentes interactivos</span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3">
              <span className={`text-xs font-bold block text-center py-2 rounded-xl transition-all ${
                selected === "pro"
                  ? "bg-neutral-900 text-white"
                  : "bg-gray-100 text-gray-700 group-hover:bg-gray-200"
              }`}>
                Elegir Modo Pro
              </span>
            </div>
          </div>

        </div>

        {/* Footer con checkbox de recordar y botón de entrada */}
        <div className="p-6 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-gray-300"
            />
            <span>Recordar mi elección (podrás cambiar de modo siempre que quieras)</span>
          </label>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-white transition-colors"
              >
                Cancelar
              </button>
            )}
            <button
              type="button"
              onClick={handleConfirm}
              className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-all shadow-md flex items-center justify-center gap-2"
            >
              <span>Entrar al Editor</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
