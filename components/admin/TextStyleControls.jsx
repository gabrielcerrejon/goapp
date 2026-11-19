"use client";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import {
  PROJECT_FONTS,
  getProjectFont,
  isBoldActive,
  isItalicActive,
  toggleBold,
  toggleItalic,
} from "@/lib/editor/textStyle";
import { getFont } from "@/src/fonts/registry";
import FontPickerModal from "@/components/admin/FontPickerModal";

/**
 * Selector de fuente + Negrita (B) + Cursiva (I) para cualquier texto editable.
 * - basicFonts: las 3 fuentes básicas del editor (definidas en el Inspector, intactas).
 * - Fuentes "Del proyecto": generadas desde design.md (config/fonts.generated.json).
 * - Buscador modal completo: biblioteca oficial de 77 fuentes autoalojadas con búsqueda y filtros.
 */
export default function TextStyleControls({
  style = {},
  type = "text",
  basicFonts = [],
  onChange,
  currentText = "",
  onPreviewHover = null,
}) {
  const [open, setOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const currentValue = style.fontFamily || "font-sans";
  const registryFont = getFont(currentValue);
  const projectFont = getProjectFont(currentValue);
  const basic = basicFonts.find((f) => f.val === currentValue);
  const currentLabel = registryFont?.name || projectFont?.label || basic?.label || basicFonts[0]?.label || "Moderna";

  const bold = isBoldActive(style, type);
  const italic = isItalicActive(style, type);

  // Capacidades reales de la fuente activa (las básicas del sistema las tienen).
  const hasRealBold = projectFont ? projectFont.hasBold : true;
  const hasRealItalic = projectFont ? projectFont.hasItalic : true;
  const warnings = [];
  if (bold && !hasRealBold) warnings.push("negrita");
  if (italic && !hasRealItalic) warnings.push("cursiva");

  const pick = (val) => {
    onChange({ ...style, fontFamily: val });
    setOpen(false);
  };

  const toggleBtn = (active, label, title, onClick, extra) => (
    <button
      type="button"
      aria-pressed={active}
      aria-label={title}
      title={title}
      onClick={onClick}
      className={`h-8 w-8 shrink-0 border rounded-md text-sm transition-colors ${
        active ? "bg-black text-white border-black" : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
      } ${extra}`}
    >
      {label}
    </button>
  );

  const renderOption = (f, fontStyleCss) => {
    const active = currentValue === f.val;
    return (
      <li key={f.val} role="option" aria-selected={active}>
        <button
          type="button"
          onClick={() => pick(f.val)}
          className={`w-full text-left px-2.5 py-1.5 text-[13px] flex items-center justify-between gap-2 ${
            active ? "bg-gray-100 font-semibold" : "hover:bg-gray-50"
          }`}
        >
          <span style={fontStyleCss}>{f.label}</span>
          {f.desc ? <span className="text-[9px] text-gray-400">{f.desc}</span> : null}
        </button>
      </li>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[11px] font-semibold text-gray-700">Fuente de Texto</label>
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          className="text-[10px] font-bold text-gray-700 hover:text-black flex items-center gap-1 hover:underline cursor-pointer"
        >
          <Search className="w-3 h-3" />
          <span>Biblioteca Completa...</span>
        </button>
      </div>
      <div className="flex items-center gap-1.5" ref={rootRef}>
        <div className="relative flex-1 min-w-0">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="w-full h-8 px-2.5 border border-gray-200 rounded-md bg-white text-left text-[12px] text-gray-800 flex items-center justify-between gap-2 hover:bg-gray-50"
          >
            <span className="truncate">{currentLabel}</span>
            <span aria-hidden="true" className="text-[9px] text-gray-400">▾</span>
          </button>
          {open && (
            <ul
              role="listbox"
              aria-label="Fuente de texto"
              className="absolute z-50 mt-1 w-full max-h-64 overflow-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1"
            >
              <li role="presentation" className="px-2.5 pt-1 pb-0.5 text-[9px] font-bold uppercase tracking-wider text-gray-400">
                Básicas
              </li>
              {basicFonts.map((f) => renderOption(f, undefined))}
              {PROJECT_FONTS.length > 0 && (
                <>
                  <li role="presentation" className="px-2.5 pt-2 pb-0.5 text-[9px] font-bold uppercase tracking-wider text-gray-400 border-t border-gray-100 mt-1">
                    Del proyecto
                  </li>
                  {PROJECT_FONTS.map((f) => renderOption({ val: f.id, label: f.label, desc: "" }, { fontFamily: f.css }))}
                </>
              )}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          title="Buscar fuente en la biblioteca oficial de 77 familias"
          className="h-8 px-2 border border-gray-200 rounded-md bg-gray-50 text-gray-700 hover:bg-black hover:text-white transition-colors flex items-center justify-center shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
        {toggleBtn(bold, "B", "Negrita (Ctrl/Cmd+B)", () => onChange(toggleBold(style, type)), "font-bold")}
        {toggleBtn(italic, "I", "Cursiva (Ctrl/Cmd+I)", () => onChange(toggleItalic(style, type)), "italic")}
      </div>
      <FontPickerModal
        isOpen={isPickerOpen}
        currentFontId={currentValue}
        currentText={currentText}
        onSelect={(fontId) => onChange({ ...style, fontFamily: fontId })}
        onClose={() => setIsPickerOpen(false)}
        onPreviewHover={onPreviewHover}
      />
      {warnings.length > 0 && (
        <p className="mt-1 text-[10px] text-amber-700">
          {currentLabel} no incluye {warnings.join(" ni ")} real: el navegador la simulará.
        </p>
      )}
    </div>
  );
}
