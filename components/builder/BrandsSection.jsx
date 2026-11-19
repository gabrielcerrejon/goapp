"use client";

import React, { useState, useEffect } from 'react';
import Link from '@/components/shared/LocalizedLink';
import { BRANDS, isBrandInCategory, BRAND_CATEGORY_LIST, getLiveBrandsCache } from '@/data/brands';
import { getBrandsRealtime } from '@/services/brands';
import BrandLogo from '@/components/brand/BrandLogos';
import NoxaLogo from '@/components/brand/NoxaLogo';
import { ArrowRight, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import { getCachedBrandBackgrounds } from '@/services/brandBackgrounds';
import { useI18n } from '@/hooks/useI18n';
import useStoreConfig from '@/hooks/useStoreConfig';
import { isParentProjectFootprintActive } from '@/config/store.config';

const CATEGORY_FILTERS = [
  { id: 'all', label: 'Todas las Marcas' },
  ...BRAND_CATEGORY_LIST.map((c) => ({ id: c.id, label: c.name })),
];

export default function BrandsSection({
  section = {},
  mode = 'live',
  viewport = 'desktop',
  isSelected = false,
  onSelect = () => {},
}) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const { t, translate } = useI18n('Brands');
  const isEditMode = mode === 'edit';
  const style = section.style || {};

  const title = style.title || section.title || 'MARCAS DE CULTO';
  const subtitle =
    style.subtitle ||
    section.subtitle ||
    'Las marcas deportivas y de streetwear más influyentes del mundo. Iconos del rendimiento, la herencia clásica y la moda urbana contemporánea.';
  const rawBadge = style.badge || section.badge || 'COLECCIONES GLOBALES // PURO RESET';
  const badge = !showFootprint && typeof rawBadge === 'string'
    ? rawBadge.replace(/\s*·\s*BY\s*NOXA/gi, '').replace(/\s*\/\/\s*BY\s*NOXA/gi, '').replace(/\s*BY\s*NOXA/gi, '').trim()
    : rawBadge;
  const brandBackgrounds = style.brandBackgrounds || {};

  const [brandsList, setBrandsList] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsubscribe = getBrandsRealtime((brands) => {
      if (Array.isArray(brands)) {
        setBrandsList([...brands].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      }
    });

    const handleStorageChange = (e) => {
      if (e.key === "puro_reset_live_brands" || e.key === "puro_reset_brands_last_update") {
        try {
          const stored = localStorage.getItem("puro_reset_live_brands");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
              setBrandsList([...parsed].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
            }
          }
        } catch (err) {}
      }
    };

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
          const matchSlug = e.detail.slug || e.detail.id;
          const matchId = e.detail.id || e.detail.slug;
          const idx = prev.findIndex((b) => 
            b.id === matchId || 
            b.slug === matchSlug || 
            b.slug === matchId || 
            b.id === matchSlug
          );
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
    window.addEventListener('storage', handleStorageChange);
    return () => {
      unsubscribe();
      window.removeEventListener('brands_updated', handleBrandsUpdated);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const filteredBrands = [...brandsList]
    .filter((brand) => brand && brand.active !== false && !brand.deleted && !brand.isDeleted)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((brand) => {
      // Categoría
      if (!isBrandInCategory(brand, activeFilter)) return false;
      // Búsqueda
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

  const maxWidthRaw = section?.style?.maxWidth || "max-w-[1780px]";
  const isCustomWidth = maxWidthRaw && !maxWidthRaw.startsWith("max-w-");
  const maxWidthClass = isCustomWidth ? "" : maxWidthRaw;
  const maxWidthStyle = isCustomWidth ? { maxWidth: maxWidthRaw } : {};

  return (
    <section
      onClick={(e) => {
        if (isEditMode) {
          e.stopPropagation();
          onSelect('section', section.id);
        }
      }}
      className={`relative w-full m-0 py-12 sm:py-16 bg-neutral-50 dark:bg-[#060A14] text-neutral-900 dark:text-white overflow-hidden transition-colors duration-300 select-none ${
        isEditMode
          ? `cursor-pointer ${
              isSelected
                ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-900 shadow-2xl'
                : 'hover:ring-1 hover:ring-emerald-400/50'
            }`
          : ''
      }`}
      style={{
        paddingTop: style.paddingTop ? `${style.paddingTop}px` : undefined,
        paddingBottom: style.paddingBottom ? `${style.paddingBottom}px` : undefined,
      }}
    >
      {/* Luces de fondo sutiles */}
      <div
        className="absolute top-0 left-1/4 w-96 h-96 bg-[#FF5E00]/5 rounded-full blur-3xl pointer-events-none -z-0 opacity-50 dark:opacity-100"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl pointer-events-none -z-0 opacity-50 dark:opacity-100"
        aria-hidden="true"
      />

      <div className={`w-full mx-auto px-4 sm:px-6 lg:px-8 relative z-10 ${maxWidthClass}`} style={maxWidthStyle}>
        {/* Header de la sección */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-sans font-semibold tracking-widest text-[#FF5E00] uppercase">
              <Flame className="w-3.5 h-3.5" />
              <span>{isEditMode ? badge : translate(badge)}</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-heading italic font-extrabold tracking-tight text-neutral-900 dark:text-white uppercase transition-colors">
              {isEditMode ? title : translate(title)}
            </h2>

            <p className="text-sm sm:text-base text-neutral-600 dark:text-gray-400 font-sans leading-relaxed transition-colors">
              {isEditMode ? subtitle : translate(subtitle)}
            </p>
          </div>

          {/* Buscador */}
          <div className="w-full md:w-72 shrink-0">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={translate('Buscar marca o estilo...')}
                className="w-full px-4 py-2.5 pl-10 rounded-xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-gray-500 text-xs font-sans focus:outline-none focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] shadow-xs dark:shadow-none transition-all"
              />
              <span className="absolute left-3.5 top-3 text-neutral-400 dark:text-gray-500 text-xs pointer-events-none">
                🔍
              </span>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-2.5 text-neutral-400 hover:text-neutral-900 dark:text-gray-500 dark:hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Chips de filtro por categoría */}
        <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 scrollbar-none">
          {CATEGORY_FILTERS.map((cat) => {
            const isActive = activeFilter === cat.id;
            const displayLabel = cat.id === 'all' 
              ? `${t('all', translate(cat.label))} (${brandsList.length})` 
              : translate(cat.label);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveFilter(cat.id)}
                className={`px-4 py-2 rounded-lg text-xs font-sans font-semibold uppercase tracking-wider whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                    : 'bg-white dark:bg-white/5 hover:bg-neutral-100 dark:hover:bg-white/10 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-white/10 hover:border-neutral-300 dark:hover:border-white/20'
                }`}
              >
                {displayLabel}
              </button>
            );
          })}
        </div>

        {/* Cuadrícula de marcas */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-6 sm:gap-8">
          {filteredBrands.map((brand) => {
            const isNoxa = brand.slug === 'noxa';
            const effectiveBg = brand.heroImage;

            const cardContent = (
              <div
                data-origin={brand.origin}
                className={`group relative rounded-2xl overflow-hidden border transition-all duration-300 block ${
                  isNoxa
                    ? "border-amber-400/40 bg-gradient-to-b from-amber-500/10 via-neutral-900 to-black hover:border-amber-400"
                    : "border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900/60 hover:border-neutral-400 dark:hover:border-white/20 hover:shadow-xl"
                }`}
              >
                {/* Imagen de fondo editorial */}
                <div className="relative w-full h-56 sm:h-64 lg:h-72 overflow-hidden">
                  {effectiveBg && (
                    <img
                      src={effectiveBg}
                      alt={brand.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 filter brightness-90 group-hover:brightness-100"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

                  {/* Logo sobre la imagen (sin texto duplicado, solo logo oficial de /admin/brands) */}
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
                    <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
                      <span className="text-[10px] font-mono px-2 py-1 rounded-full bg-black/60 backdrop-blur-md text-gray-300 border border-white/10">
                        EST. {brand.founded}
                      </span>
                    </div>
                  )}

                  {/* Resumen inferior sobre la imagen */}
                  <div className="absolute bottom-4 left-4 right-4 z-10">
                    <p className="text-xs text-gray-300 line-clamp-2 mb-2 font-sans">
                      {translate(brand.description)}
                    </p>
                    <div className="flex items-center justify-between text-xs font-bold text-white pt-2 border-t border-white/10">
                      <span className="text-[11px] text-[#FF5E00] uppercase font-mono tracking-wider">
                        {translate(brand.category)}
                      </span>
                      <span className="flex items-center gap-1 text-gray-200 group-hover:text-white transition-colors">
                        <span>{t('view_collection', translate('Ver Colección'))}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#FF5E00] transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );

            if (isEditMode) {
              return (
                <div 
                  key={brand.id || brand.slug} 
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect('section', section.id);
                  }} 
                  className="cursor-pointer"
                >
                  {cardContent}
                </div>
              );
            }

            return (
              <Link key={brand.id || brand.slug} href={`/marcas/${brand.slug}`}>
                {cardContent}
              </Link>
            );
          })}
        </div>

        {/* Empty State */}
        {filteredBrands.length === 0 && (
          <div className="py-16 text-center rounded-2xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 p-8 shadow-xs dark:shadow-none">
            <p className="text-base text-neutral-600 dark:text-gray-400 mb-4">
              {t('no_brands_found', translate('No se han encontrado marcas que coincidan con'))} &quot;{searchQuery}&quot;.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveFilter('all');
                setSearchQuery('');
              }}
              className="px-5 py-2 rounded-xl bg-[#FF5E00] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#FF5E00]/90 transition-colors"
            >
              {t('reset_filters', translate('Restablecer filtros'))}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
