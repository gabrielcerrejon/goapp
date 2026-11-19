"use client";

import React from "react";
import { 
  Flame, 
  Image as ImageIcon, 
  ExternalLink,
  Type,
  Zap
} from "lucide-react";
import useStoreConfig from "@/hooks/useStoreConfig";
import { isParentProjectFootprintActive } from "@/config/store.config";

export default function BrandsInspector({
  brandsConfig = {},
  selectedSection = "header", // 'header' | 'marquee' | 'brand-[slug]' | 'filters' | 'backgrounds'
  onSelectSection = () => {},
  onChange = () => {},
}) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const defaultBadge = showFootprint
    ? "MARCAS GLOBALES // PURO RESET · BY NOXA"
    : "MARCAS GLOBALES // PURO RESET";
  const {
    title = "MARCAS DEPORTIVAS Y STREETWEAR",
    subtitle = "Las firmas más reconocibles y codiciadas a nivel mundial, ideales para entrenar y para el día a día. Selecciona una firma para explorar sus prendas curadas y piezas de archivo en PURO RESET.",
    badge = defaultBadge,
    showSearch = true,
    showFilters = true,
  } = brandsConfig;

  const activeBrandSlug = selectedSection.startsWith("brand-")
    ? selectedSection.replace("brand-", "")
    : null;

  const handleUpdate = (updates) => {
    onChange({
      ...brandsConfig,
      ...updates,
    });
  };

  return (
    <div className="flex flex-col h-full bg-white select-none">
      {/* Cabecera del Inspector */}
      <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#FF5E00]/10 text-[#FF5E00] flex items-center justify-center">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
              Inspector de Marcas
            </h2>
            <p className="text-[10px] text-gray-500 font-mono">
              Sincronizado con /admin/brands
            </p>
          </div>
        </div>
        <a
          href="/admin/brands"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5E00] hover:underline"
          title="Abrir gestión de marcas"
        >
          <span>/admin/brands</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Selector de subsección rápida */}
      <div className="p-2 border-b bg-white flex gap-1 overflow-x-auto no-scrollbar text-xs">
        <button
          type="button"
          onClick={() => onSelectSection("header")}
          className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            selectedSection === "header"
              ? "bg-[#FF5E00] text-black shadow-xs font-bold"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          <span>Cabecera</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectSection("backgrounds")}
          className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            selectedSection === "backgrounds" || activeBrandSlug || selectedSection === "marquee"
              ? "bg-[#FF5E00] text-black shadow-xs font-bold"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Gestión de Marcas</span>
        </button>
      </div>

      {/* Contenido del Inspector */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* SUBSECCIÓN: Cabecera y Textos */}
        {(selectedSection === "header" || (!activeBrandSlug && selectedSection !== "marquee" && selectedSection !== "backgrounds")) && (
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                Insignia / Badge
              </label>
              <input
                type="text"
                value={badge}
                onChange={(e) => handleUpdate({ badge: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#FF5E00]/50"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                Título Principal
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => handleUpdate({ title: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#FF5E00]/50 font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                Subtítulo Descriptivo
              </label>
              <textarea
                rows={3}
                value={subtitle}
                onChange={(e) => handleUpdate({ subtitle: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#FF5E00]/50"
              />
            </div>

            <div className="pt-3 border-t space-y-3">
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                Elementos Complementarios
              </h3>

              <label className="flex items-center justify-between p-2.5 rounded-xl border bg-gray-50/60 cursor-pointer hover:bg-gray-50">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-gray-800">Barra de Búsqueda</span>
                  <p className="text-[10px] text-gray-500">Permite buscar marcas y disciplinas deportivas</p>
                </div>
                <input
                  type="checkbox"
                  checked={showSearch}
                  onChange={(e) => handleUpdate({ showSearch: e.target.checked })}
                  className="rounded text-[#FF5E00] focus:ring-[#FF5E00] h-4 w-4"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl border bg-gray-50/60 cursor-pointer hover:bg-gray-50">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-gray-800">Filtros de Categoría</span>
                  <p className="text-[10px] text-gray-500">Píldoras de filtro (Líderes, Retro, Gym, etc.)</p>
                </div>
                <input
                  type="checkbox"
                  checked={showFilters}
                  onChange={(e) => handleUpdate({ showFilters: e.target.checked })}
                  className="rounded text-[#FF5E00] focus:ring-[#FF5E00] h-4 w-4"
                />
              </label>
            </div>
          </div>
        )}

        {/* Aviso de gestión centralizada en /admin/brands */}
        <div className="p-4 rounded-xl bg-orange-50/80 border border-orange-200 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-900 uppercase tracking-wider">
            <Zap className="w-4 h-4 text-[#FF5E00] shrink-0" />
            <span>Fuente Única: /admin/brands</span>
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed">
            El orden de las marcas, las fotografías de fondo editorial, los logotipos del carrusel, los colores de destello neón y las descripciones se gestionan exclusivamente desde la sección <strong>Marcas</strong> del panel de administración.
          </p>
          <a
            href="/admin/brands"
            className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-colors"
          >
            <span>Ir a /admin/brands</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
