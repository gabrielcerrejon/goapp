"use client";

import React, { useRef, useEffect } from "react";
import { BRANDS, isBrandInCategory } from "@/data/brands";
import { getBrandsRealtime } from "@/services/brands";
import BrandLogo from "@/components/brand/BrandLogos";
import NoxaLogo from "@/components/brand/NoxaLogo";
import { Flame, Sparkles, SlidersHorizontal, Search, ArrowRight, ShieldCheck, Tag } from "lucide-react";
import Link from "@/components/shared/LocalizedLink";
import useStoreConfig from "@/hooks/useStoreConfig";
import { isParentProjectFootprintActive } from "@/config/store.config";

const CATEGORY_FILTERS = [
  { id: 'all', label: 'Todas las Marcas' },
  { id: 'titans', label: 'Líderes Mundiales' },
  { id: 'retro', label: 'Retro & Casuals' },
  { id: 'performance', label: 'Rendimiento & Gym' },
  { id: 'sport-chic', label: 'Sport Chic' },
  { id: 'atelier', label: 'Atelier & Autor' },
];

export default function BrandsCanvasPreview({
  brandsConfig = {},
  viewport = "desktop",
  selectedSection = "header", // 'header' | 'marquee' | 'brand-[slug]' | 'filters'
  onSelectSection = () => {},
  onUpdateBrands = () => {},
}) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const defaultBadge = showFootprint
    ? "MARCAS GLOBALES // PURO RESET · BY NOXA"
    : "MARCAS GLOBALES // PURO RESET";
  const isMobile = viewport === "mobile";
  const {
    title = "MARCAS DEPORTIVAS Y STREETWEAR",
    subtitle = "Las firmas más reconocibles y codiciadas a nivel mundial, ideales para entrenar y para el día a día. Selecciona una firma para explorar sus prendas curadas y piezas de archivo en PURO RESET.",
    showMarquee = true,
    showSearch = true,
    showFilters = true,
  } = brandsConfig;
  const rawBadge = brandsConfig.badge ?? defaultBadge;
  const badge = !showFootprint && typeof rawBadge === "string"
    ? rawBadge.replace(/\s*·\s*BY\s*NOXA/gi, "").replace(/\s*\/\/\s*BY\s*NOXA/gi, "").replace(/\s*BY\s*NOXA/gi, "").trim()
    : rawBadge;

  const [activeFilter, setActiveFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [brandsList, setBrandsList] = React.useState([]);

  React.useEffect(() => {
    const unsubscribe = getBrandsRealtime((brands) => {
      if (Array.isArray(brands)) {
        setBrandsList([...brands].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      }
    });
    const handleBrandsUpdated = (e) => {
      if (e?.detail) {
        if (e.detail.reordered && Array.isArray(e.detail.brands)) {
          setBrandsList([...e.detail.brands].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
          return;
        }
        if (e.detail.deleted) {
          setBrandsList((prev) => prev.filter((b) => b.id !== e.detail.id && b.slug !== e.detail.id));
          return;
        }
        setBrandsList((prev) => {
          const idx = prev.findIndex((b) => b.id === e.detail.id || b.slug === e.detail.slug);
          let next;
          if (idx >= 0) {
            next = [...prev];
            next[idx] = { ...next[idx], ...e.detail };
          } else {
            next = [...prev, e.detail];
          }
          return next.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        });
      }
    };
    window.addEventListener('brands_updated', handleBrandsUpdated);
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
      window.removeEventListener('brands_updated', handleBrandsUpdated);
    };
  }, []);

  const filteredBrands = [...brandsList]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((brand) => {
      if (brand.active === false || brand.deleted || brand.isDeleted) return false;
      if (!isBrandInCategory(brand, activeFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = (brand.name || '').toLowerCase().includes(q);
        const matchOrigin = (brand.origin || '').toLowerCase().includes(q);
        const matchCategory = (brand.category || '').toLowerCase().includes(q);
        const matchTags = Array.isArray(brand.tags) && brand.tags.some((t) => String(t).toLowerCase().includes(q));
        if (!matchName && !matchOrigin && !matchCategory && !matchTags) return false;
      }
      return true;
    });

  return (
    <div className="w-full min-h-screen bg-neutral-50 dark:bg-[#060A14] text-neutral-900 dark:text-white transition-colors duration-300 pb-24 select-none">
      {/* Cabecera y Filtros de la Página de Marcas */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        <div
          onClick={(e) => {
            e.stopPropagation();
            onSelectSection("header");
          }}
          className={`p-4 sm:p-6 rounded-2xl transition-all cursor-pointer ${
            selectedSection === "header"
              ? "ring-2 ring-[#FF5E00] bg-[#FF5E00]/5 shadow-lg"
              : "hover:bg-neutral-100/50 dark:hover:bg-white/[0.02]"
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div 
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSection("header");
                }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF5E00]/10 border border-[#FF5E00]/30 text-[#FF5E00] text-xs font-mono font-bold uppercase tracking-wider"
              >
                <Flame className="w-3.5 h-3.5" />
                <span
                  contentEditable={true}
                  suppressContentEditableWarning={true}
                  onBlur={(e) => onUpdateBrands({ ...brandsConfig, badge: e.currentTarget.innerText.trim() })}
                  className="outline-none cursor-text hover:underline"
                >
                  {badge}
                </span>
              </div>

              <h1
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSection("header");
                }}
                contentEditable={true}
                suppressContentEditableWarning={true}
                onBlur={(e) => onUpdateBrands({ ...brandsConfig, title: e.currentTarget.innerText.trim() })}
                className="text-3xl sm:text-4xl lg:text-5xl font-heading italic font-extrabold tracking-tight text-neutral-900 dark:text-white uppercase transition-colors outline-none cursor-text hover:outline-dashed hover:outline-1 hover:outline-[#FF5E00] rounded p-1 -m-1"
              >
                {title}
              </h1>

              <p
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSection("header");
                }}
                contentEditable={true}
                suppressContentEditableWarning={true}
                onBlur={(e) => onUpdateBrands({ ...brandsConfig, subtitle: e.currentTarget.innerText.trim() })}
                className="text-sm sm:text-base text-neutral-600 dark:text-gray-400 font-sans leading-relaxed outline-none cursor-text hover:outline-dashed hover:outline-1 hover:outline-[#FF5E00] rounded p-1 -m-1"
              >
                {subtitle}
              </p>
            </div>

            {/* Búsqueda rápida */}
            {showSearch && (
              <div className="w-full md:w-72">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Buscar marca o disciplina..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#FF5E00]/50"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Filtros por Categoría */}
          {showFilters && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2 mt-6 no-scrollbar">
              <SlidersHorizontal className="w-3.5 h-3.5 text-gray-400 shrink-0 mr-1" />
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveFilter(cat.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                    activeFilter === cat.id
                      ? "bg-[#FF5E00] text-black font-bold shadow-sm"
                      : "bg-white dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 text-neutral-700 dark:text-gray-300 border border-neutral-200 dark:border-white/10"
                  }`}
                >
                  {cat.id === 'all' ? `${cat.label} (${brandsList.length})` : cat.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Rejilla de Marcas sincronizada con /admin/brands */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
          {filteredBrands.map((brand) => {
            const isNoxa = brand.slug === 'noxa';
            const effectiveBg = brand.heroImage;
            const isBrandSelected = selectedSection === `brand-${brand.slug}`;

            return (
              <div
                key={brand.id || brand.slug}
                data-origin={brand.origin}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSection(`brand-${brand.slug}`);
                }}
                className={`group relative rounded-2xl overflow-hidden border transition-all duration-300 cursor-pointer ${
                  isBrandSelected
                    ? "ring-2 ring-[#FF5E00] shadow-2xl scale-[1.01] border-[#FF5E00]"
                    : isNoxa
                    ? "border-amber-400/40 bg-gradient-to-b from-amber-500/10 via-neutral-900 to-black hover:border-amber-400"
                    : "border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900/60 hover:border-neutral-400 dark:hover:border-white/20 hover:shadow-xl"
                }`}
              >
                {/* Imagen de fondo editorial */}
                <div className="relative w-full h-52 sm:h-60 overflow-hidden">
                  <img
                    src={effectiveBg}
                    alt={brand.name}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 filter brightness-90 group-hover:brightness-100"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

                  {/* Logo sobre la imagen */}
                  <div className="absolute top-4 left-4 z-10 flex items-center gap-2">
                    <div className="bg-black/60 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 flex items-center justify-center">
                      <BrandLogo 
                        slug={brand.slug} 
                        name={brand.name} 
                        logoCarrusel={brand.logoCarrusel}
                        colorMode="white"
                        className="h-5 w-auto max-w-[110px] text-white" 
                      />
                    </div>
                  </div>

                  {/* Insignia de fundación */}
                  {brand.founded && (
                    <div className="absolute top-4 right-4 z-10">
                      <span className="text-[10px] font-mono px-2 py-1 rounded-full bg-black/60 backdrop-blur-md text-gray-300 border border-white/10">
                        EST. {brand.founded}
                      </span>
                    </div>
                  )}

                  {/* Resumen inferior sobre la imagen */}
                  <div className="absolute bottom-4 left-4 right-4 z-10">
                    <p className="text-xs text-gray-300 line-clamp-2 mb-2 font-sans">
                      {brand.description}
                    </p>
                    <div className="flex items-center justify-between text-xs font-bold text-white pt-2 border-t border-white/10">
                      <span className="text-[11px] text-[#FF5E00] uppercase font-mono tracking-wider">
                        {brand.category}
                      </span>
                      <span className="flex items-center gap-1 text-gray-200 group-hover:text-white transition-colors">
                        <span>Ver Colección</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#FF5E00] transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
