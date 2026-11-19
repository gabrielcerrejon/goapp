"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Search,
  X,
  Star,
  Clock,
  Sparkles,
  Sliders,
  Check,
  ChevronRight,
  Eye,
  Type,
  Loader2,
} from "lucide-react";
import {
  FONT_REGISTRY,
  searchFonts,
  loadFont,
  isFontLoaded,
  getFont,
} from "@/src/fonts/registry";

const CATEGORIES = [
  { id: "all", label: "Todas" },
  { id: "premium", label: "✨ Premium" },
  { id: "sans-serif", label: "Sans-serif" },
  { id: "serif", label: "Serif" },
  { id: "display", label: "Display" },
  { id: "handwriting", label: "Handwriting" },
  { id: "monospace", label: "Monospace" },
  { id: "favorites", label: "★ Favoritas" },
];

/**
 * Fila individual con IntersectionObserver para Lazy-Loading de fuente
 */
function FontRow({
  font,
  isActive,
  isSelected,
  isFavorite,
  sampleText,
  onSelect,
  onHover,
  onLeave,
  onToggleFavorite,
}) {
  const rowRef = useRef(null);
  const [loaded, setLoaded] = useState(() => isFontLoaded(font.id));

  useEffect(() => {
    if (loaded) return;

    const el = rowRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      loadFont(font.id).then(() => setLoaded(true));
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          loadFont(font.id).then(() => setLoaded(true));
          observer.disconnect();
        }
      },
      { rootMargin: "200px" } // Precarga 200px antes de entrar en viewport
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [font.id, loaded]);

  return (
    <div
      ref={rowRef}
      id={`font-opt-${font.id}`}
      role="option"
      aria-selected={isSelected}
      onClick={() => onSelect(font.id)}
      onMouseEnter={() => onHover(font.id)}
      onMouseLeave={onLeave}
      className={`group relative p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
        isActive
          ? "border-black bg-neutral-50 ring-1 ring-black"
          : isSelected
          ? "border-emerald-500 bg-emerald-50/40"
          : "border-gray-200/80 bg-white hover:border-gray-300 hover:bg-gray-50/70"
      }`}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-sans text-xs font-bold text-gray-900 truncate">
            {font.name}
          </span>
          {font.alias && (
            <span className="text-[10px] font-mono text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
              subst. {font.alias}
            </span>
          )}
          {font.variable && (
            <span className="text-[9px] font-mono font-bold uppercase text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded">
              Variable
            </span>
          )}
          {font.category === "premium" && (
            <span className="text-[9px] font-mono font-bold uppercase text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.2 rounded flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5 text-purple-600" /> Premium
            </span>
          )}
        </div>

        {/* Texto de muestra renderizado EN su propia tipografía */}
        <div className="overflow-hidden min-h-[32px] flex items-center">
          {loaded ? (
            <p
              className="text-lg text-neutral-800 truncate leading-snug transition-opacity duration-300"
              style={{ fontFamily: `"${font.name}", ${font.fallback}` }}
            >
              {sampleText || font.name}
            </p>
          ) : (
            <div className="flex items-center gap-2 text-xs text-gray-400 font-sans">
              <Loader2 className="w-3 h-3 animate-spin text-gray-400" />
              <span className="text-[11px] font-mono text-gray-400 truncate">
                Cargando {font.name}...
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Controles de la fila: Estrella Favorita y Check */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(font.id);
          }}
          className={`p-1.5 rounded-lg transition-colors ${
            isFavorite
              ? "text-amber-500 hover:text-amber-600"
              : "text-gray-300 hover:text-gray-500"
          }`}
          title={isFavorite ? "Quitar de favoritas" : "Marcar como favorita"}
        >
          <Star className={`w-4 h-4 ${isFavorite ? "fill-amber-400" : ""}`} />
        </button>

        {isSelected && (
          <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center">
            <Check className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Modal Buscador de Fuentes Tipográficas
 */
export default function FontPickerModal({
  isOpen = false,
  currentFontId = "font-sans",
  currentText = "",
  onSelect = () => {},
  onClose = () => {},
  onPreviewHover = null, // Función para previsualización en el lienzo en tiempo real
}) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [variableOnly, setVariableOnly] = useState(false);
  const [sampleText, setSampleText] = useState(currentText || "PURO RESET 2026");
  const [activeIndex, setActiveIndex] = useState(0);

  // Favoritas y Recientes en localStorage
  const [favorites, setFavorites] = useState([]);
  const [recents, setRecents] = useState([]);

  const searchInputRef = useRef(null);
  const listRef = useRef(null);

  // Cargar favoritas y recientes
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const favs = JSON.parse(localStorage.getItem("pr_favorite_fonts") || "[]");
      const rec = JSON.parse(localStorage.getItem("pr_recent_fonts") || "[]");
      setFavorites(Array.isArray(favs) ? favs : []);
      setRecents(Array.isArray(rec) ? rec : []);
    } catch {}
  }, [isOpen]);

  // Sincronizar texto de muestra si cambia el texto del elemento editado
  useEffect(() => {
    if (currentText) {
      setSampleText(currentText);
    }
  }, [currentText]);

  // Debounce de búsqueda ~120ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setActiveIndex(0);
    }, 120);
    return () => clearTimeout(timer);
  }, [query]);

  // Autofoco al abrir
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      }, 50);
    }
  }, [isOpen]);

  // Alternar favorito
  const toggleFavorite = useCallback((fontId) => {
    setFavorites((prev) => {
      const next = prev.includes(fontId)
        ? prev.filter((id) => id !== fontId)
        : [...prev, fontId];
      try {
        localStorage.setItem("pr_favorite_fonts", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Registrar reciente
  const recordRecent = useCallback((fontId) => {
    setRecents((prev) => {
      const next = [fontId, ...prev.filter((id) => id !== fontId)].slice(0, 5);
      try {
        localStorage.setItem("pr_recent_fonts", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Lista filtrada
  const filteredFonts = useMemo(() => {
    return searchFonts(debouncedQuery, {
      category: selectedCategory,
      variableOnly,
      favorites,
    });
  }, [debouncedQuery, selectedCategory, variableOnly, favorites]);

  // Selección confirmada
  const handleConfirmSelect = useCallback((fontId) => {
    recordRecent(fontId);
    onSelect(fontId);
    if (onPreviewHover) onPreviewHover(null);
    onClose();
  }, [onSelect, onClose, recordRecent, onPreviewHover]);

  // Hover preview en el canvas
  const handleRowHover = useCallback((fontId) => {
    if (onPreviewHover) {
      onPreviewHover(fontId);
    }
  }, [onPreviewHover]);

  const handleRowLeave = useCallback(() => {
    if (onPreviewHover) {
      onPreviewHover(null);
    }
  }, [onPreviewHover]);

  // Navegación por teclado (Flecha Arriba, Abajo, Enter, Escape)
  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      if (onPreviewHover) onPreviewHover(null);
      onClose();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => {
        const next = prev < filteredFonts.length - 1 ? prev + 1 : prev;
        const targetEl = document.getElementById(`font-opt-${filteredFonts[next]?.id}`);
        if (targetEl) targetEl.scrollIntoView({ block: "nearest" });
        return next;
      });
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => {
        const next = prev > 0 ? prev - 1 : 0;
        const targetEl = document.getElementById(`font-opt-${filteredFonts[next]?.id}`);
        if (targetEl) targetEl.scrollIntoView({ block: "nearest" });
        return next;
      });
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const activeFont = filteredFonts[activeIndex];
      if (activeFont) {
        handleConfirmSelect(activeFont.id);
      }
    }
  };

  if (!isOpen) return null;

  const activeFontId = filteredFonts[activeIndex]?.id;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 text-xs font-sans animate-in fade-in duration-200"
      onClick={() => {
        if (onPreviewHover) onPreviewHover(null);
        onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[88vh] text-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CABECERA */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center font-black">
              <Type className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-gray-900 leading-tight">
                Biblioteca Tipográfica Oficial
              </h3>
              <p className="text-[11px] text-gray-500">
                {FONT_REGISTRY.length} familias autoalojadas listas para renderizar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onPreviewHover) onPreviewHover(null);
              onClose();
            }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* BARRA DE BÚSQUEDA Y MUESTRA */}
        <div className="p-4 border-b border-gray-100 space-y-3 bg-white">
          <div className="flex flex-col sm:flex-row gap-2">
            {/* Input de Búsqueda */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, sustituto (Didot, Futura...), etiqueta..."
                className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-black focus:border-black outline-none transition-all"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Input de Muestra Editable */}
            <div className="relative w-full sm:w-56">
              <input
                type="text"
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                placeholder="Texto de muestra..."
                title="Escribe cualquier frase para previsualizar todas las fuentes"
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-black outline-none font-medium"
              />
            </div>
          </div>

          {/* FILTROS POR CATEGORÍA + TOGGLE VARIABLES */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                    selectedCategory === cat.id
                      ? "bg-black text-white shadow-xs"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200/80"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={variableOnly}
                onChange={(e) => setVariableOnly(e.target.checked)}
                className="rounded border-gray-300 text-black focus:ring-black cursor-pointer"
              />
              <span>Solo Variables</span>
            </label>
          </div>

          {/* ACCESO RÁPIDO: RECIENTES */}
          {recents.length > 0 && !debouncedQuery && selectedCategory === "all" && (
            <div className="pt-2 border-t border-gray-100 flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
              <span className="text-gray-400 font-mono flex items-center gap-1 mr-1">
                <Clock className="w-3 h-3" /> Recientes:
              </span>
              {recents.map((rId) => {
                const f = getFont(rId);
                if (!f) return null;
                return (
                  <button
                    key={rId}
                    type="button"
                    onClick={() => handleConfirmSelect(f.id)}
                    className="px-2 py-0.5 rounded-md bg-gray-100 hover:bg-black hover:text-white text-gray-700 transition-colors shrink-0 font-medium"
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* LISTA DE RESULTADOS (ROLE LISTBOX) */}
        <div
          ref={listRef}
          role="listbox"
          aria-label="Resultados de tipografías"
          aria-activedescendant={activeFontId ? `font-opt-${activeFontId}` : undefined}
          className="p-3 overflow-y-auto flex-1 space-y-2 min-h-[300px] max-h-[50vh]"
        >
          {filteredFonts.length === 0 ? (
            <div className="py-16 text-center text-gray-400 space-y-2">
              <Type className="w-8 h-8 mx-auto text-gray-300 stroke-1" />
              <p className="text-xs font-semibold text-gray-600">
                No se encontraron fuentes con el criterio "{query}"
              </p>
              <p className="text-[11px] text-gray-400">
                Prueba a buscar por sustitutos como "Didot", "Futura" o categorías como "serif".
              </p>
            </div>
          ) : (
            filteredFonts.map((font, idx) => (
              <FontRow
                key={font.id}
                font={font}
                isActive={idx === activeIndex}
                isSelected={currentFontId === font.id}
                isFavorite={favorites.includes(font.id)}
                sampleText={sampleText}
                onSelect={handleConfirmSelect}
                onHover={handleRowHover}
                onLeave={handleRowLeave}
                onToggleFavorite={toggleFavorite}
              />
            ))
          )}
        </div>

        {/* PIE DEL MODAL */}
        <div className="p-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between text-[11px] text-gray-500">
          <div className="flex items-center gap-3">
            <span>
              Mostrando <strong>{filteredFonts.length}</strong> fuentes
            </span>
            <span className="hidden sm:inline text-gray-300">•</span>
            <span className="hidden sm:inline">
              Navega con <kbd className="px-1 py-0.5 bg-white border rounded font-mono text-[10px]">↑</kbd> <kbd className="px-1 py-0.5 bg-white border rounded font-mono text-[10px]">↓</kbd> y <kbd className="px-1 py-0.5 bg-white border rounded font-mono text-[10px]">Enter</kbd>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onPreviewHover) onPreviewHover(null);
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold hover:bg-gray-100"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
