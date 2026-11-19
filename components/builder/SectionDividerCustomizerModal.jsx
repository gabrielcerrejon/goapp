"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { 
  X, 
  Sparkles, 
  Minus, 
  Waves, 
  Activity, 
  Check, 
  Sliders, 
  Palette, 
  RotateCcw,
  ArrowRight,
  Maximize2
} from "lucide-react";
import SectionDividerVisual, { SHAPE_DIVIDERS, getSectionBgColor } from "./SectionDividerVisual";
import { isDarkColor } from "@/lib/utils/colorContrast";

/**
 * SectionDividerCustomizerModal
 * Diálogo modal de personalización del separador entre dos secciones.
 * Permite alternar entre:
 * 1. Ninguno (Corte plano)
 * 2. Difuminado (Fade suave con desenfoque / gradiente)
 * 3. Línea sólida (Semi gruesa de 2-6px con estilos y colores)
 * 4. Gráfico (Olas, Zigzag, Curva, Inclinado, Triángulo)
 */
export default function SectionDividerCustomizerModal({
  isOpen,
  onClose,
  section,
  nextSection = null,
  onUpdateSection = () => {},
  sharedData = {},
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Leer la configuración actual de la sección o inicializar con valores por defecto elegantes
  const initialDivider = section?.divider || section?.style?.divider || {
    type: "none",
    blurHeight: 56,
    blurIntensity: "harmonic",
    lineThickness: 3,
    lineWidth: "full",
    linePaddingY: 12,
    graphicHeight: 48,
    flip: false,
  };

  const [currentConfig, setCurrentConfig] = useState(initialDivider);

  useEffect(() => {
    const divider = section?.divider || section?.style?.divider || { type: "none" };
    setCurrentConfig({
      type: divider.type || "none",
      blurHeight: divider.blurHeight || 56,
      blurIntensity: divider.blurIntensity || "harmonic",
      lineThickness: divider.lineThickness || 3,
      lineWidth: divider.lineWidth || "full",
      lineColor: divider.lineColor || "",
      linePaddingY: divider.linePaddingY ?? 12,
      graphicHeight: divider.graphicHeight || 48,
      flip: Boolean(divider.flip),
    });
  }, [section]);

  if (!isOpen || !mounted) return null;

  const isDarkTheme = Boolean(sharedData?.isDarkTheme || sharedData?.previewTheme === "dark");
  const upperBgColor = getSectionBgColor(section, isDarkTheme);
  const lowerBgColor = getSectionBgColor(nextSection, isDarkTheme);

  const upperName = section?.name || section?.type || "Sección superior";
  const lowerName = nextSection?.name || nextSection?.type || "Sección inferior";

  // Despachar cambio en tiempo real al canvas y almacenar en la sección
  const handleUpdateConfig = (newUpdates) => {
    const updated = {
      ...currentConfig,
      ...newUpdates,
    };
    // Eliminar colores manuales que pudieran haber actuado como máscaras ajenas
    delete updated.graphicColor;
    delete updated.blurUpperColor;
    delete updated.blurLowerColor;

    setCurrentConfig(updated);

    onUpdateSection(section.id, {
      divider: updated,
      style: {
        ...(section.style || {}),
        divider: updated,
      },
    });
  };

  const handleSelectType = (type) => {
    handleUpdateConfig({ type });
  };

  const handleResetToNone = () => {
    const noneConfig = { type: "none" };
    setCurrentConfig(noneConfig);
    onUpdateSection(section.id, {
      divider: noneConfig,
      style: {
        ...(section.style || {}),
        divider: noneConfig,
      },
    });
  };

  // Determinar la categoría principal activa
  const isGraphic = ["waves", "zigzag", "curve", "slant", "triangle"].includes(currentConfig.type);
  const activeTab = currentConfig.type === "none"
    ? "none"
    : currentConfig.type === "blur"
    ? "blur"
    : currentConfig.type === "line"
    ? "line"
    : isGraphic
    ? "graphic"
    : "none";

  const modalContent = (
    <div
      className="fixed inset-0 z-99999 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
      >
        {/* Cabecera del modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-neutral-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Personalizar Separador entre Secciones
              </h3>
              <p className="text-[11px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                <span className="font-semibold text-neutral-700">{upperName}</span>
                <ArrowRight className="w-3 h-3 text-neutral-400" />
                <span className="font-semibold text-neutral-700">{lowerName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo con scroll */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Previsualización en Vivo de la Unión */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-neutral-800">Previsualización del Separador</span>
              <span className="text-[10px] text-neutral-500 font-mono">
                {currentConfig.type === "none"
                  ? "Corte estándar sin separador"
                  : currentConfig.type === "blur"
                  ? `Difuminado (${currentConfig.blurHeight || 56}px)`
                  : currentConfig.type === "line"
                  ? `Línea sólida (${currentConfig.lineThickness || 3}px)`
                  : `Gráfico ${SHAPE_DIVIDERS[currentConfig.type]?.name || "Olas"}`}
              </span>
            </div>

            <div className="w-full rounded-xl border border-neutral-300 overflow-hidden shadow-inner flex flex-col relative">
              {/* Sección superior simulada */}
              <div
                className="w-full h-20 px-4 pt-3 flex items-start justify-between text-[11px] font-mono font-semibold relative z-0"
                style={{ backgroundColor: upperBgColor, color: isDarkColor(upperBgColor) ? "#ffffff" : "#09090b" }}
              >
                <span>{upperName}</span>
                <span className="text-[9px] opacity-60">Sección Superior</span>
              </div>

              {/* Separador Visual Intermedio */}
              <SectionDividerVisual
                section={section}
                nextSection={nextSection}
                divider={currentConfig}
                mode="live"
                sharedData={sharedData}
              />

              {/* Sección inferior simulada */}
              <div
                className="w-full h-20 px-4 pb-3 flex items-end justify-between text-[11px] font-mono font-semibold relative z-0"
                style={{ backgroundColor: lowerBgColor, color: isDarkColor(lowerBgColor) ? "#ffffff" : "#09090b" }}
              >
                <span>{lowerName}</span>
                <span className="text-[9px] opacity-60">Sección Siguiente</span>
              </div>
            </div>
          </div>

          {/* Selector de los 4 tipos de separador */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-800">
              Estilo de Apariencia del Separador
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* 1. Ninguno */}
              <button
                type="button"
                onClick={() => handleSelectType("none")}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  activeTab === "none"
                    ? "border-neutral-900 bg-neutral-900 text-white shadow-md ring-1 ring-neutral-900"
                    : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-base">❌</span>
                  {activeTab === "none" && <Check className="w-4 h-4 text-emerald-400" />}
                </div>
                <div>
                  <p className="text-xs font-bold">Ninguno</p>
                  <p className="text-[10px] opacity-75">Corte plano clásico</p>
                </div>
              </button>

              {/* 2. Difuminado */}
              <button
                type="button"
                onClick={() => handleSelectType("blur")}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  activeTab === "blur"
                    ? "border-neutral-900 bg-neutral-900 text-white shadow-md ring-1 ring-neutral-900"
                    : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Sparkles className={`w-4 h-4 ${activeTab === "blur" ? "text-amber-300" : "text-neutral-500"}`} />
                  {activeTab === "blur" && <Check className="w-4 h-4 text-emerald-400" />}
                </div>
                <div>
                  <p className="text-xs font-bold">Difuminado</p>
                  <p className="text-[10px] opacity-75">Fade suave con gradiente</p>
                </div>
              </button>

              {/* 3. Línea sólida (semi gruesa) */}
              <button
                type="button"
                onClick={() => handleSelectType("line")}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  activeTab === "line"
                    ? "border-neutral-900 bg-neutral-900 text-white shadow-md ring-1 ring-neutral-900"
                    : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Minus className={`w-4 h-4 ${activeTab === "line" ? "text-blue-300" : "text-neutral-500"}`} />
                  {activeTab === "line" && <Check className="w-4 h-4 text-emerald-400" />}
                </div>
                <div>
                  <p className="text-xs font-bold">Línea Sólida</p>
                  <p className="text-[10px] opacity-75">Semi gruesa definida</p>
                </div>
              </button>

              {/* 4. Gráfico (tipo zigzag, olas, etc.) */}
              <button
                type="button"
                onClick={() => handleSelectType(isGraphic ? currentConfig.type : "waves")}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  activeTab === "graphic"
                    ? "border-neutral-900 bg-neutral-900 text-white shadow-md ring-1 ring-neutral-900"
                    : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Waves className={`w-4 h-4 ${activeTab === "graphic" ? "text-cyan-300" : "text-neutral-500"}`} />
                  {activeTab === "graphic" && <Check className="w-4 h-4 text-emerald-400" />}
                </div>
                <div>
                  <p className="text-xs font-bold">Gráfico</p>
                  <p className="text-[10px] opacity-75">Olas, zigzag, etc.</p>
                </div>
              </button>
            </div>
          </div>

          {/* ================= OPCIONES ESPECÍFICAS SEGÚN TIPO ================= */}

          {/* CASO A: DIFUMINADO */}
          {activeTab === "blur" && (
            <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-neutral-800">
                  Altura del Difuminado
                </label>
                <span className="font-mono text-xs font-bold text-neutral-900 bg-white px-2 py-0.5 rounded border border-neutral-200">
                  {currentConfig.blurHeight || 56}px
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { val: 36, label: "Compacto (36px)" },
                  { val: 56, label: "Estándar (56px)" },
                  { val: 80, label: "Amplio (80px)" },
                  { val: 110, label: "Profundo (110px)" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => handleUpdateConfig({ blurHeight: opt.val })}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-lg border text-center transition-all ${
                      (currentConfig.blurHeight || 56) === opt.val
                        ? "bg-black text-white border-black"
                        : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Intensidad de Desenfoque */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                <label className="text-xs font-bold text-neutral-800">
                  Intensidad y Transición
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "soft", label: "Suave", desc: "Gradiente lineal" },
                    { id: "harmonic", label: "Armónico", desc: "Curva natural" },
                    { id: "strong", label: "Desenfoque", desc: "Con blur óptico" },
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => handleUpdateConfig({ blurIntensity: lvl.id })}
                      className={`py-2 px-2.5 rounded-lg border text-left transition-all ${
                        (currentConfig.blurIntensity || "harmonic") === lvl.id
                          ? "bg-black text-white border-black"
                          : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                      }`}
                    >
                      <p className="text-xs font-bold">{lvl.label}</p>
                      <p className="text-[10px] opacity-75">{lvl.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Información de fusión directa de colores */}
              <div className="p-3 bg-white rounded-xl border border-neutral-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-neutral-800">
                  <span>Difuminado directo entre fondos</span>
                  <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Sin máscaras
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2 p-2 bg-neutral-50 rounded-lg border border-neutral-100">
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: upperBgColor }}
                    />
                    <div className="truncate">
                      <p className="text-[10px] text-neutral-400 font-semibold uppercase">De (Superior)</p>
                      <p className="font-mono text-[11px] font-bold text-neutral-800 truncate">{upperBgColor}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-neutral-50 rounded-lg border border-neutral-100">
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: lowerBgColor }}
                    />
                    <div className="truncate">
                      <p className="text-[10px] text-neutral-400 font-semibold uppercase">A (Inferior)</p>
                      <p className="font-mono text-[11px] font-bold text-neutral-800 truncate">{lowerBgColor}</p>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  El degradado interpola directamente entre los dos fondos sin capas grises ni filtros borrosos artificiales.
                </p>
              </div>
            </div>
          )}

          {/* CASO B: LÍNEA SÓLIDA (SEMI GRUESA) */}
          {activeTab === "line" && (
            <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-4">
              {/* Grosor de la línea */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-neutral-800">
                    Grosor de la Línea (Semi gruesa)
                  </label>
                  <span className="font-mono text-xs font-bold text-neutral-900 bg-white px-2 py-0.5 rounded border border-neutral-200">
                    {currentConfig.lineThickness || 3}px
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { val: 2, label: "2px", desc: "Fina" },
                    { val: 3, label: "3px", desc: "Semi gruesa" },
                    { val: 4, label: "4px", desc: "Gruesa" },
                    { val: 6, label: "6px", desc: "Muy gruesa" },
                  ].map((t) => (
                    <button
                      key={t.val}
                      type="button"
                      onClick={() => handleUpdateConfig({ lineThickness: t.val })}
                      className={`py-2 px-2 text-center rounded-lg border transition-all ${
                        (currentConfig.lineThickness || 3) === t.val
                          ? "bg-black text-white border-black font-bold"
                          : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                      }`}
                    >
                      <p className="text-xs font-bold">{t.label}</p>
                      <p className="text-[10px] opacity-75">{t.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Anchura y estilo de terminación */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                <label className="text-xs font-bold text-neutral-800">
                  Extensión de la Línea
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "full", label: "Completa", desc: "100% borde a borde" },
                    { id: "contained", label: "Contenida", desc: "Centrada suave" },
                    { id: "fade_edges", label: "Difuminada", desc: "Fade en extremos" },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleUpdateConfig({ lineWidth: w.id })}
                      className={`py-2 px-2.5 rounded-lg border text-left transition-all ${
                        (currentConfig.lineWidth || "full") === w.id
                          ? "bg-black text-white border-black"
                          : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                      }`}
                    >
                      <p className="text-xs font-bold">{w.label}</p>
                      <p className="text-[10px] opacity-75">{w.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color de la línea */}
              <div className="space-y-2 pt-2 border-t border-neutral-200">
                <label className="text-xs font-bold text-neutral-800 flex items-center justify-between">
                  <span>Color de la Línea</span>
                  <span className="text-[10px] font-normal text-neutral-500">
                    {currentConfig.lineColor || "Automático (Contraste)"}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: "Auto", color: "" },
                    { label: "Blanco", color: "#ffffff" },
                    { label: "Negro", color: "#09090b" },
                    { label: "Gris", color: "#cbd5e1" },
                    { label: "Slate", color: "#475569" },
                    { label: "Azul", color: "#2563eb" },
                    { label: "Ámbar", color: "#f59e0b" },
                  ].map((c) => {
                    const isSelected = (currentConfig.lineColor || "") === c.color;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => handleUpdateConfig({ lineColor: c.color })}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                          isSelected
                            ? "bg-black text-white border-black shadow-xs ring-1 ring-black"
                            : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                        }`}
                      >
                        {c.color && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20"
                            style={{ backgroundColor: c.color }}
                          />
                        )}
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                  {/* Selector Hex libre */}
                  <div className="flex items-center gap-1.5 ml-auto">
                    <input
                      type="color"
                      value={currentConfig.lineColor || "#cbd5e1"}
                      onChange={(e) => handleUpdateConfig({ lineColor: e.target.value })}
                      className="w-6 h-6 rounded cursor-pointer border border-neutral-300"
                      title="Elegir color personalizado"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CASO C: GRÁFICO (OLAS, ZIGZAG, CURVAS, ETC.) */}
          {activeTab === "graphic" && (
            <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-4">
              {/* Formas gráficas */}
              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-2">
                  Forma Vectorial del Separador
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.values(SHAPE_DIVIDERS).map((sh) => {
                    const isSelected = currentConfig.type === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => handleUpdateConfig({ type: sh.id })}
                        className={`p-2.5 rounded-xl border flex flex-col items-center justify-between gap-2 transition-all cursor-pointer ${
                          isSelected
                            ? "bg-neutral-900 text-white border-neutral-900 shadow-sm ring-1 ring-neutral-900"
                            : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                        }`}
                      >
                        <div className="w-full h-8 flex items-center justify-center overflow-hidden">
                          <svg
                            viewBox="0 0 1200 120"
                            preserveAspectRatio="none"
                            className="w-full h-7 block"
                            style={{ color: isSelected ? "#38bdf8" : "#0284c7" }}
                          >
                            <path d={sh.path} fill="currentColor" />
                          </svg>
                        </div>
                        <div className="text-center">
                          <p className="text-xs font-bold">{sh.name}</p>
                          <p className="text-[9px] opacity-70">{sh.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Altura del gráfico */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-800">
                    Altura del Gráfico
                  </label>
                  <span className="font-mono text-xs font-bold text-neutral-900 bg-white px-2 py-0.5 rounded border border-neutral-200">
                    {currentConfig.graphicHeight || 48}px
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { val: 28, label: "Bajo (28px)" },
                    { val: 48, label: "Medio (48px)" },
                    { val: 72, label: "Alto (72px)" },
                    { val: 96, label: "Pronunciado (96px)" },
                  ].map((gh) => (
                    <button
                      key={gh.val}
                      type="button"
                      onClick={() => handleUpdateConfig({ graphicHeight: gh.val })}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg border text-center transition-all ${
                        (currentConfig.graphicHeight || 48) === gh.val
                          ? "bg-black text-white border-black"
                          : "bg-white text-neutral-700 hover:bg-neutral-100 border-neutral-200"
                      }`}
                    >
                      {gh.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Información de fusión directa de colores & Invertir orientación */}
              <div className="space-y-3 pt-2 border-t border-neutral-200">
                <div className="p-3 bg-white rounded-xl border border-neutral-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-neutral-800">
                    <span>Recorte directo entre secciones</span>
                    <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Sin máscaras
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-2 p-2 bg-neutral-50 rounded-lg border border-neutral-100">
                      <span
                        className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: upperBgColor }}
                      />
                      <div className="truncate">
                        <p className="text-[10px] text-neutral-400 font-semibold uppercase">Superior</p>
                        <p className="font-mono text-[11px] font-bold text-neutral-800 truncate">{upperBgColor}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 p-2 bg-neutral-50 rounded-lg border border-neutral-100">
                      <span
                        className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: lowerBgColor }}
                      />
                      <div className="truncate">
                        <p className="text-[10px] text-neutral-400 font-semibold uppercase">Inferior</p>
                        <p className="font-mono text-[11px] font-bold text-neutral-800 truncate">{lowerBgColor}</p>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    La silueta vectorial recorta exactamente el fondo de una sección sobre el de la otra, sin tintes ni máscaras intermedias.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                    Orientación del Recorte
                  </label>
                  <button
                    type="button"
                    onClick={() => handleUpdateConfig({ flip: !currentConfig.flip })}
                    className={`w-full py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-between transition-all ${
                      currentConfig.flip
                        ? "bg-indigo-50 border-indigo-300 text-indigo-700 font-bold"
                        : "bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-100"
                    }`}
                  >
                    <span>{currentConfig.flip ? "Corte desde la sección superior" : "Corte desde la sección inferior"}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border">
                      {currentConfig.flip ? "Invertido" : "Normal"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pie del modal con acciones */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-neutral-200 bg-neutral-50/80">
          <button
            type="button"
            onClick={handleResetToNone}
            className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Quitar separador</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold shadow-md transition-all cursor-pointer active:scale-95"
          >
            Listo y Guardar
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
}
