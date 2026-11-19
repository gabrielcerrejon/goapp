"use client";

import React, { useRef, useState } from "react";
import { Upload, Code, Type, Sparkles, X, Eye, FileCode2, Check } from "lucide-react";
import InlineSvg from "@/components/shared/InlineSvg";
import InlineTranslator from "@/components/admin/InlineTranslator";

/**
 * SvgFieldEditor
 * Provides a clean dual-mode (Texto / SVG) field for any editorial text in the builder.
 */
export default function SvgFieldEditor({
  id = "",
  label = "Texto",
  text = "",
  svg = "",
  svgHeight = "36px",
  svgColorMode = "original",
  isMultiline = false,
  placeholder = "Escribe el texto aquí...",
  onChangeText = () => {},
  onChangeSvg = () => {},
  onChangeSvgHeight = () => {},
  onChangeSvgColorMode = () => {},
  showTranslator = true,
  className = "",
}) {
  const fileInputRef = useRef(null);
  const [activeTab, setActiveTab] = useState(() => (svg && svg.trim().length > 0 ? "svg" : "text"));
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [rawSvgInput, setRawSvgInput] = useState(svg || "");

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
      alert("Por favor selecciona un archivo con extensión .svg");
      return;
    }

    setIsReadingFile(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === "string") {
        setRawSvgInput(content);
        onChangeSvg(content);
        setActiveTab("svg");
      }
      setIsReadingFile(false);
    };
    reader.onerror = () => {
      alert("Error al leer el archivo SVG");
      setIsReadingFile(false);
    };
    reader.readAsText(file);

    // Reset input
    e.target.value = "";
  };

  const handleSvgTextChange = (val) => {
    setRawSvgInput(val);
    onChangeSvg(val);
  };

  const handleClearSvg = () => {
    setRawSvgInput("");
    onChangeSvg("");
    setActiveTab("text");
  };

  const SIZE_PRESETS = [
    { id: "sm", label: "Pequeño", desc: "64px", value: "64px" },
    { id: "md", label: "Mediano", desc: "140px", value: "140px" },
    { id: "lg", label: "Grande", desc: "280px", value: "280px" },
    { id: "xl", label: "Enorme", desc: "480px", value: "480px" },
  ];

  const HEIGHT_PRESETS = [
    { label: "36px", value: "36px" },
    { label: "64px", value: "64px" },
    { label: "110px", value: "110px" },
    { label: "180px", value: "180px" },
    { label: "280px", value: "280px" },
    { label: "420px", value: "420px" },
    { label: "600px", value: "600px" },
    { label: "900px", value: "900px" },
  ];

  const hasSvg = Boolean(svg && svg.trim().length > 0);

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Cabecera con selector Texto / SVG */}
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
          {activeTab === "svg" ? (
            <Code className="w-3.5 h-3.5 text-orange-500" />
          ) : (
            <Type className="w-3.5 h-3.5 text-gray-600" />
          )}
          <span>{label}</span>
          {hasSvg && (
            <span className="text-[9px] bg-orange-100 text-orange-700 font-extrabold px-1.5 py-0.2 rounded-full uppercase tracking-wider">
              SVG Activo
            </span>
          )}
        </label>

        {/* Interruptor modo Texto / modo SVG */}
        <div className="flex items-center bg-gray-200/90 p-0.5 rounded-lg text-[10px] font-bold border border-gray-300/60 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("text")}
            className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === "text"
                ? "bg-white text-black font-extrabold shadow-2xs"
                : "text-gray-500 hover:text-black"
            }`}
          >
            <Type className="w-3 h-3" />
            <span>Texto</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("svg")}
            className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === "svg"
                ? "bg-neutral-900 text-white font-extrabold shadow-2xs"
                : "text-gray-500 hover:text-black"
            }`}
          >
            <Code className="w-3 h-3 text-orange-400" />
            <span>SVG</span>
          </button>
        </div>
      </div>

      {/* ─── VISTA 1: MODO TEXTO ESTÁNDAR ─── */}
      {activeTab === "text" && (
        <div className="space-y-1.5">
          {isMultiline ? (
            <textarea
              id={id || undefined}
              rows={3}
              value={text || ""}
              onChange={(e) => onChangeText(e.target.value)}
              className="w-full border rounded-lg p-2.5 text-xs focus:ring-1 focus:ring-black bg-white"
              placeholder={placeholder}
            />
          ) : (
            <input
              id={id || undefined}
              type="text"
              value={text || ""}
              onChange={(e) => onChangeText(e.target.value)}
              className="w-full border rounded-lg p-2 text-xs focus:ring-1 focus:ring-black bg-white"
              placeholder={placeholder}
            />
          )}

          {showTranslator && <InlineTranslator text={text} />}

          {hasSvg && (
            <div className="p-2 bg-orange-50 border border-orange-200 rounded-lg flex items-center justify-between text-[11px] text-orange-900">
              <span className="flex items-center gap-1.5 font-medium">
                <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                <span>Hay un gráfico SVG configurado que se muestra en lugar de este texto.</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("svg")}
                className="underline font-bold text-orange-700 hover:text-orange-900 cursor-pointer text-[10px]"
              >
                Ver SVG
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── VISTA 2: MODO SVG ─── */}
      {activeTab === "svg" && (
        <div className="p-3 bg-white rounded-xl border border-gray-200 space-y-3 shadow-2xs">
          {/* Input oculto para subir SVG */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Botones de acción principales: Subir archivo o pegar */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isReadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5 text-orange-400" />
              <span>{isReadingFile ? "Cargando..." : "Subir archivo .svg"}</span>
            </button>

            {hasSvg && (
              <button
                type="button"
                onClick={handleClearSvg}
                title="Eliminar SVG y volver a modo texto"
                className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Previsualización en Vivo del SVG */}
          <div className="p-3 rounded-lg border border-dashed border-gray-300 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:12px_12px] min-h-[70px] flex flex-col items-center justify-center relative overflow-hidden">
            {hasSvg ? (
              <div className="flex flex-col items-center gap-1.5 p-1">
                <InlineSvg
                  svg={svg}
                  height={svgHeight || "36px"}
                  colorMode={svgColorMode || "original"}
                  alt={text || "SVG"}
                />
                <span className="text-[9px] font-mono text-gray-500 font-semibold mt-1">
                  Alto actual: {svgHeight || "36px"}
                </span>
              </div>
            ) : (
              <div className="text-center p-2 text-gray-400 text-xs">
                <FileCode2 className="w-6 h-6 mx-auto mb-1 text-gray-300" />
                <p className="font-semibold text-[11px] text-gray-600">Ningún SVG cargado</p>
                <p className="text-[10px]">Sube un archivo .svg o pega código/URL abajo</p>
              </div>
            )}
          </div>

          {/* Área de texto para pegar código SVG o URL */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1 flex items-center justify-between">
              <span>Código SVG o URL</span>
              <span className="text-[9px] text-gray-400 font-normal font-mono">&lt;svg&gt; o /logos/..</span>
            </label>
            <textarea
              rows={2}
              value={rawSvgInput}
              onChange={(e) => handleSvgTextChange(e.target.value)}
              placeholder="Pega aquí el código <svg ...>...</svg> o una URL"
              className="w-full border rounded-lg p-2 text-[11px] font-mono bg-gray-50 focus:bg-white focus:ring-1 focus:ring-black text-gray-800"
            />
          </div>

          {/* Selector de Tamaño del SVG con Presets Rápidos */}
          <div className="space-y-2 bg-gray-50/80 p-2.5 rounded-xl border border-gray-200">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-gray-800">Tamaño del SVG</label>
              <span className="text-[10px] text-gray-500 font-mono">
                {SIZE_PRESETS.find((sz) => sz.value === svgHeight)?.label || "Mediano"}
              </span>
            </div>

            {/* 4 Botones Principales de Tamaño SVG */}
            <div className="grid grid-cols-4 gap-1.5">
              {SIZE_PRESETS.map((sz) => {
                const isSelected = (svgHeight || "64px") === sz.value;
                return (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => onChangeSvgHeight(sz.value)}
                    className={`py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer ${
                      isSelected
                        ? "bg-black text-white border-black font-bold shadow-2xs ring-1 ring-black"
                        : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                    }`}
                  >
                    <p className="text-[10px] font-bold leading-tight">{sz.label}</p>
                    <p className={`text-[8px] font-mono ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{sz.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Texto de Accesibilidad y SEO */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Texto Alternativo (Accesibilidad & SEO)
            </label>
            <input
              type="text"
              value={text || ""}
              onChange={(e) => onChangeText(e.target.value)}
              placeholder="Texto equivalente para buscadores..."
              className="w-full border rounded-lg p-1.5 text-xs bg-gray-50 focus:bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
