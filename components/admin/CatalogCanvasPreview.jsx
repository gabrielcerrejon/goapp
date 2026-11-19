"use client";

import CategoryCarousel from "@/components/custom/category-carousel";

import { useState, useMemo, useEffect } from "react";
import ProductCard from "@/components/storefront/ProductCard";
import ProductCardSkeleton from "@/components/shared/ProductCardSkeleton";
import { Sparkles, SlidersHorizontal, Check, Search, RotateCcw, Tag, ChevronDown, X } from "lucide-react";
import { extractCategorizedSizes, isProductMatchingSizes } from "@/lib/utils/sizeCategories";
import { isCategoryMarqueeVisible } from "@/services/catalogSettings";

export default function CatalogCanvasPreview({
  catalogConfig,
  sharedData = {},
  viewport = "desktop",
  onSelectSection = () => {},
  selectedSection = "cards", // 'header' | 'banner' | 'layout' | 'cards' | 'filters'
  onUpdateCatalog = () => {},
}) {
  const isMobile = viewport === "mobile";
  const { products = [], categories = [], isLoadingProducts = false } = sharedData;

  // Filtros activos interactivos dentro del preview
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [activeSizeGroup, setActiveSizeGroup] = useState("generico");
  const [priceRange, setPriceRange] = useState("all"); // 'all' | 'under50' | '50to100' | 'over100'
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const layout = catalogConfig?.layout || {};
  const cards = catalogConfig?.cards || {};
  const banner = catalogConfig?.banner || {};

  // 1. Tallas reales extraídas y clasificadas por tipo (Genérico, Zapatos, Pantalones...)
  const categorizedSizes = useMemo(() => {
    return extractCategorizedSizes(products);
  }, [products]);

  // Si el grupo seleccionado no existe o no tiene tallas, auto-ajustar al primer grupo válido
  useEffect(() => {
    if (categorizedSizes.groups.length > 0) {
      const exists = categorizedSizes.groups.some((g) => g.id === activeSizeGroup) || activeSizeGroup === "all";
      if (!exists) {
        setActiveSizeGroup(categorizedSizes.groups[0].id);
      }
    }
  }, [categorizedSizes.groups, activeSizeGroup]);

  // Tallas mostradas según el grupo actualmente activo en el desplegable
  const currentSizes = useMemo(() => {
    if (activeSizeGroup === "all") return categorizedSizes.allSizes;
    return categorizedSizes.allMap[activeSizeGroup] || [];
  }, [categorizedSizes, activeSizeGroup]);

  // Extracción dinámica de etiquetas / características reales
  const availableBadges = useMemo(() => {
    const bSet = new Set();
    products.forEach((p) => {
      if (p.badge) bSet.add(p.badge);
    });
    return Array.from(bSet);
  }, [products]);

  const isSizeSelected = (size, group = activeSizeGroup) => {
    return selectedSizes.includes(`${group}:${size}`) || (group === "all" && selectedSizes.some((k) => k.endsWith(`:${size}`)));
  };

  const toggleSize = (size, group = activeSizeGroup) => {
    const key = `${group}:${size}`;
    setSelectedSizes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const removeSelectedSize = (key) => {
    setSelectedSizes((prev) => prev.filter((k) => k !== key));
  };

  const clearAllFilters = (e) => {
    if (e) e.stopPropagation();
    setSelectedCategory("all");
    setSelectedSizes([]);
    setPriceRange("all");
    setOnlyOffers(false);
    setSelectedBadge("all");
    setSearchQuery("");
  };

  const hasActiveFilters =
    selectedCategory !== "all" ||
    selectedSizes.length > 0 ||
    priceRange !== "all" ||
    onlyOffers ||
    selectedBadge !== "all" ||
    searchQuery.trim().length > 0;

  // Lógica de filtrado en tiempo real con productos reales
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // 1. Categoría
      if (selectedCategory !== "all") {
        const matchesCategory =
          p.categoryId === selectedCategory ||
          p.category === selectedCategory ||
          (p.category && p.category.toLowerCase() === selectedCategory.toLowerCase());
        if (!matchesCategory) return false;
      }

      // 2. Tallas reales
      if (selectedSizes.length > 0) {
        if (!isProductMatchingSizes(p, selectedSizes)) return false;
      }

      // 3. Rango de precio
      if (priceRange !== "all") {
        const priceEur = (p.price || 0) / 100;
        if (priceRange === "under50" && priceEur >= 50) return false;
        if (priceRange === "50to100" && (priceEur < 50 || priceEur > 100)) return false;
        if (priceRange === "over100" && priceEur <= 100) return false;
      }

      // 4. Ofertas
      if (onlyOffers) {
        const isOffer = p.badge?.toLowerCase() === "oferta" || (p.compareAtPrice && p.compareAtPrice > p.price);
        if (!isOffer) return false;
      }

      // 5. Etiqueta / Característica específica
      if (selectedBadge !== "all") {
        if (p.badge !== selectedBadge) return false;
      }

      // 6. Búsqueda por texto (nombre, descripción, marca, material)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = p.name?.toLowerCase().includes(q);
        const descMatch = p.description?.toLowerCase().includes(q);
        const brandMatch = p.brand?.toLowerCase().includes(q);
        const matMatch = p.characteristics?.material?.toLowerCase().includes(q);
        if (!nameMatch && !descMatch && !brandMatch && !matMatch) return false;
      }

      return true;
    });
  }, [products, selectedCategory, selectedSizes, priceRange, onlyOffers, selectedBadge, searchQuery]);

  // Cálculos de columnas
  const colsDesktop = layout.columnsDesktop || 4;
  const colsMobile = layout.columnsMobile || 2;

  let desktopColsClass = "md:grid-cols-3 lg:grid-cols-4";
  if (colsDesktop === 2) desktopColsClass = "sm:grid-cols-2";
  else if (colsDesktop === 3) desktopColsClass = "sm:grid-cols-2 lg:grid-cols-3";
  else if (colsDesktop === 4) desktopColsClass = "grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
  else if (colsDesktop === 5) desktopColsClass = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";

  const mobileColsClass = colsMobile === 1 ? "grid-cols-1" : "grid-cols-2";

  let gapClass = "gap-4 md:gap-5";
  if (layout.gap === "compact") gapClass = "gap-2.5 md:gap-3";
  else if (layout.gap === "relaxed") gapClass = "gap-5 md:gap-7";

  const catBtnActiveBg = catalogConfig?.filters?.buttonActiveBgColor;
  const catBtnActiveText = catalogConfig?.filters?.buttonActiveTextColor;
  const catBtnInactiveBg = catalogConfig?.filters?.buttonBgColor;
  const catBtnInactiveText = catalogConfig?.filters?.buttonTextColor;

  const getCatBtnStyle = (isActive) => {
    if (isActive) {
      if (!catBtnActiveBg && !catBtnActiveText) return undefined;
      return {
        ...(catBtnActiveBg ? { backgroundColor: catBtnActiveBg, borderColor: catBtnActiveBg } : {}),
        ...(catBtnActiveText ? { color: catBtnActiveText } : {}),
      };
    }
    if (!catBtnInactiveBg && !catBtnInactiveText) return undefined;
    return {
      ...(catBtnInactiveBg ? { backgroundColor: catBtnInactiveBg, borderColor: catBtnInactiveBg } : {}),
      ...(catBtnInactiveText ? { color: catBtnInactiveText } : {}),
    };
  };

  const isDark = sharedData?.isDarkTheme ?? (typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false);
  const catalogBg = isDark
    ? (catalogConfig?.backgroundColorDark || catalogConfig?.style?.backgroundColorDark || undefined)
    : (catalogConfig?.backgroundColorLight || catalogConfig?.style?.backgroundColorLight || catalogConfig?.backgroundColor || catalogConfig?.style?.backgroundColor || undefined);

  return (
    <div 
      className={`w-full min-h-screen ${isDark ? "bg-[#09090b] text-neutral-100" : "bg-slate-50/50 text-neutral-900"} pb-20 select-none transition-colors duration-200`}
      style={catalogBg ? { backgroundColor: catalogBg } : undefined}
    >
      
      {/* 1. BANNER PROMOCIONAL OPCIONAL */}
      {(banner.enabled !== false || selectedSection === "banner") && (
        <div 
          onClick={() => onSelectSection("banner")}
          style={{ backgroundColor: banner.bgColor || banner.backgroundColor || "#0f172a", color: banner.textColor || banner.color || "#ffffff" }}
          className={`w-full py-2.5 px-4 text-center text-xs font-medium cursor-pointer transition-all relative ${
            selectedSection === "banner" ? "ring-2 ring-blue-500 ring-offset-2" : "hover:opacity-95"
          } ${banner.enabled === false ? "opacity-75 border-b border-dashed border-amber-400" : ""}`}
        >
          {selectedSection === "banner" && (
            <span className="absolute -bottom-3 left-4 bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-md border border-slate-700 z-30 flex items-center gap-1.5">
              <span>SECCIÓN: BANNER</span>
              {banner.enabled === false && (
                <span className="text-amber-400 font-normal border-l border-slate-700 pl-1.5">(Oculto en web)</span>
              )}
            </span>
          )}
          <div className="container mx-auto flex items-center justify-center gap-2">
            <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" />
            <span
              onClick={(e) => {
                e.stopPropagation();
                onSelectSection("banner");
              }}
              title="Haz clic para editar el texto y colores del anuncio en el panel lateral"
              className="truncate cursor-pointer hover:underline rounded px-1.5 transition-all font-semibold"
            >
              {banner.text || ""}
            </span>
          </div>
        </div>
      )}

      {/* 2. CARRUSEL DE CATEGORÍAS (BLOQUE COMPLEJO INEDITABLE) */}
      {(() => {
        const isSelected = selectedSection === "category_marquee";
        const isEnabled = catalogConfig?.categoryMarquee?.enabled !== false;
        const isVisibleOnCurrentDevice = isCategoryMarqueeVisible(catalogConfig, viewport);
        const isDimmed = !isEnabled || !isVisibleOnCurrentDevice;

        return (
          <section
            aria-label="Carrusel Interactivo de Categorías"
            onClick={(e) => {
              e.stopPropagation();
              onSelectSection("category_marquee");
            }}
            className={`w-full relative transition-all cursor-pointer bg-black border-b border-neutral-200 dark:border-neutral-800 ${
              isSelected
                ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-900 z-30 shadow-xl"
                : "hover:ring-1 hover:ring-emerald-400/60"
            } ${isDimmed ? "opacity-45 grayscale" : ""}`}
          >
            {/* Badge de Selección de Bloque Complejo en el Canvas del Editor */}
            <div className="absolute top-2.5 left-4 z-30 flex flex-wrap items-center gap-2 pointer-events-none">
              <span className="bg-emerald-950/90 text-white text-[9px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded shadow-md border border-emerald-500/50 flex items-center gap-1.5 backdrop-blur-md">
                <span className="text-emerald-400">⚡ BLOQUE COMPLEJO:</span>
                <span>CARRUSEL CATEGORÍAS (1:1)</span>
                <span className="text-emerald-300 font-mono text-[8px] pl-1 border-l border-emerald-800">INEDITABLE</span>
              </span>

              {!isEnabled ? (
                <span className="bg-amber-950/90 text-amber-300 text-[9px] font-bold px-2 py-0.5 rounded border border-amber-500/40 shadow backdrop-blur-md">
                  DESACTIVADO EN TIENDA
                </span>
              ) : !isVisibleOnCurrentDevice ? (
                <span className="bg-amber-950/90 text-amber-300 text-[9px] font-bold px-2 py-0.5 rounded border border-amber-500/40 shadow backdrop-blur-md uppercase">
                  OCULTO EN {viewport === "mobile" ? "MÓVIL" : viewport === "tablet" ? "TABLET" : "ESCRITORIO"}
                </span>
              ) : null}
            </div>

            <CategoryCarousel
              categories={categories}
              isEditMode={true}
              isSelected={isSelected}
              onSelect={() => onSelectSection("category_marquee")}
            />
          </section>
        );
      })()}

      <div className="container mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        
        {/* 2. CABECERA DEL CATÁLOGO */}
        <div 
          onClick={() => onSelectSection("header")}
          className={`mb-6 p-4 rounded-2xl transition-all cursor-pointer relative ${
            selectedSection === "header" 
              ? "bg-blue-50/60 ring-2 ring-blue-500 border border-blue-200" 
              : "hover:bg-neutral-100/50"
          }`}
        >
          {selectedSection === "header" && (
            <span className="absolute -top-3 left-4 bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-md border border-slate-700 z-30">
              SECCIÓN: CABECERA Y TÍTULOS
            </span>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold tracking-widest text-neutral-400 bg-neutral-100 px-2 py-0.5 rounded">
                  Tienda Online
                </span>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Base de datos en tiempo real ({products.length} productos reales)
                </span>
              </div>
              <h1 
                contentEditable={true}
                suppressContentEditableWarning={true}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSection("header");
                }}
                onBlur={(e) => {
                  const text = e.currentTarget.innerText.trim();
                  const currentTitle = catalogConfig?.title || catalogConfig?.header?.title || "Catálogo de Productos";
                  if (text !== currentTitle) {
                    onUpdateCatalog?.({
                      ...catalogConfig,
                      title: text,
                      header: { ...(catalogConfig?.header || {}), title: text }
                    });
                  }
                }}
                title="Haz clic sobre el título para editarlo directamente"
                style={{ whiteSpace: "pre-line" }}
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900 mt-1 whitespace-pre-line cursor-text hover:outline-dashed hover:outline-1 hover:outline-blue-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-blue-500 focus:bg-blue-50/30 transition-all"
              >
                {catalogConfig?.title || catalogConfig?.header?.title || "Catálogo de Productos"}
              </h1>
              <p 
                contentEditable={true}
                suppressContentEditableWarning={true}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSection("header");
                }}
                onBlur={(e) => {
                  const text = e.currentTarget.innerText.trim();
                  const currentSubtitle = catalogConfig?.subtitle || catalogConfig?.header?.subtitle || `${filteredProducts.length} de ${products.length} artículos disponibles`;
                  if (text !== currentSubtitle) {
                    onUpdateCatalog?.({
                      ...catalogConfig,
                      subtitle: text,
                      header: { ...(catalogConfig?.header || {}), subtitle: text }
                    });
                  }
                }}
                title="Haz clic sobre el subtítulo para editarlo directamente"
                style={{ whiteSpace: "pre-line" }}
                className="text-xs sm:text-sm text-neutral-500 mt-1 max-w-xl font-light whitespace-pre-line cursor-text hover:outline-dashed hover:outline-1 hover:outline-blue-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-blue-500 focus:bg-blue-50/30 transition-all"
              >
                {catalogConfig?.subtitle || catalogConfig?.header?.subtitle || `${filteredProducts.length} de ${products.length} artículos disponibles`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-neutral-600 font-mono bg-white px-2.5 py-1 rounded-lg border border-neutral-200 shadow-2xs">
                {filteredProducts.length} {filteredProducts.length === 1 ? "artículo" : "artículos"}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-2.5 py-1 text-xs font-semibold text-neutral-700 hover:text-black bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 3. FILTROS HORIZONTALES (SI POSICIÓN ES 'TOP') */}
        {layout.filtersPosition === "top" && (
          <div 
            onClick={() => onSelectSection("filters")}
            className={`mb-6 p-3 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs transition-all cursor-pointer relative ${
              selectedSection === "filters" ? "ring-2 ring-blue-500 border-blue-300" : ""
            }`}
          >
            {selectedSection === "filters" && (
              <span className="absolute -top-3 left-4 bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-md border border-slate-700 z-30">
                SECCIÓN: FILTROS HORIZONTALES (INTERACTIVOS)
              </span>
            )}
            
            {/* Categorías reales en barra horizontal */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setSelectedCategory("all"); }}
                  style={getCatBtnStyle(selectedCategory === "all")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    selectedCategory === "all"
                      ? "bg-neutral-900 text-white shadow-xs"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  Todos los artículos ({products.length})
                </button>
                {categories.map((cat) => {
                  const countInCat = products.filter(p => p.categoryId === cat.id || p.category === cat.id || p.category === cat.name).length;
                  const isCatSelected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setSelectedCategory(cat.id); }}
                      style={getCatBtnStyle(isCatSelected)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                        isCatSelected
                          ? "bg-neutral-900 text-white shadow-xs"
                          : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                      }`}
                    >
                      {cat.name} {countInCat > 0 && `(${countInCat})`}
                    </button>
                  );
                })}
              </div>

              {/* Botón rápido de ofertas */}
              <label 
                onClick={(e) => e.stopPropagation()} 
                className="flex items-center gap-2 text-xs font-semibold text-neutral-800 shrink-0 cursor-pointer bg-neutral-50 px-3 py-1.5 rounded-xl border border-neutral-200 hover:bg-neutral-100"
              >
                <input
                  type="checkbox"
                  checked={onlyOffers}
                  onChange={(e) => setOnlyOffers(e.target.checked)}
                  className="rounded text-black cursor-pointer"
                />
                <span>Solo ofertas</span>
              </label>
            </div>

            {/* Pastillas secundarias de tallas y precios si hay filtros activos */}
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-neutral-100 overflow-x-auto scrollbar-none text-xs">
              <span className="text-[11px] font-bold text-neutral-500 shrink-0">Precios:</span>
              {[
                { id: "all", label: "Cualquiera" },
                { id: "under50", label: "< 50€" },
                { id: "50to100", label: "50€ - 100€" },
                { id: "over100", label: "> 100€" },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setPriceRange(r.id); }}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                    priceRange === r.id ? "bg-black text-white" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                  }`}
                >
                  {r.label}
                </button>
              ))}

              {categorizedSizes.groups.length > 0 && (
                <>
                  <span className="text-[11px] font-bold text-neutral-500 shrink-0 ml-2">Tallas:</span>
                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={activeSizeGroup}
                      onChange={(e) => setActiveSizeGroup(e.target.value)}
                      className="bg-white border border-neutral-300 hover:border-neutral-400 text-neutral-800 text-[11px] font-semibold rounded-md py-0.5 pl-2 pr-5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-black appearance-none shadow-2xs"
                    >
                      {categorizedSizes.groups.map((g) => (
                        <option key={g.id} value={g.id}>{g.shortLabel}</option>
                      ))}
                      <option value="all">Todas</option>
                    </select>
                    <ChevronDown className="w-3 h-3 text-neutral-500 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {currentSizes.map((s) => {
                    const active = isSizeSelected(s, activeSizeGroup);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleSize(s, activeSizeGroup); }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                          active ? "bg-black text-white font-bold" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* 4. LAYOUT PRINCIPAL: SIDEBAR + PRODUCT GRID O FULL WIDTH */}
        <div className="flex flex-col md:flex-row gap-6 items-start">
          
          {/* BARRA LATERAL IZQUIERDA (SI POSICIÓN ES 'SIDEBAR') */}
          {layout.filtersPosition === "sidebar" && (
            <aside 
              onClick={() => onSelectSection("filters")}
              className={`${isMobile ? "w-full mb-4" : "w-60 shrink-0"} bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-2xs space-y-5 cursor-pointer transition-all relative ${
                selectedSection === "filters" ? "ring-2 ring-blue-500 border-blue-300" : "hover:border-neutral-300"
              }`}
            >
              {selectedSection === "filters" && (
                <span className="absolute -top-3 left-4 bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-md border border-slate-700 z-30">
                  SECCIÓN: BARRA LATERAL (FILTROS REALES)
                </span>
              )}
              
              {/* Cabecera Filtros */}
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
                  Filtros del Catálogo
                </h3>
                {hasActiveFilters && (
                  <button 
                    onClick={clearAllFilters}
                    className="text-[10px] text-blue-600 font-semibold hover:underline"
                  >
                    Limpiar
                  </button>
                )}
              </div>

              {/* 1. Categorías Reales */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Categorías</p>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setSelectedCategory("all"); }}
                    style={getCatBtnStyle(selectedCategory === "all")}
                    className={`w-full flex items-center justify-between text-xs py-1.5 px-2 rounded-lg text-left transition-colors ${
                      selectedCategory === "all" ? "bg-neutral-900 text-white font-bold" : "text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    <span>Todas las categorías</span>
                    <span className="text-[10px] opacity-75">{products.length}</span>
                  </button>
                  {categories.map((cat) => {
                    const countInCat = products.filter(p => p.categoryId === cat.id || p.category === cat.id || p.category === cat.name).length;
                    const isCatSelected = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setSelectedCategory(cat.id); }}
                        style={getCatBtnStyle(isCatSelected)}
                        className={`w-full flex items-center justify-between text-xs py-1.5 px-2 rounded-lg text-left transition-colors ${
                          isCatSelected ? "bg-neutral-900 text-white font-bold" : "text-neutral-700 hover:bg-neutral-50"
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        <span className="text-[10px] opacity-75">{countInCat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Filtro de Precio Real */}
              <div className="space-y-2 pt-3 border-t border-neutral-100">
                <p className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Rango de Precio</p>
                <div className="space-y-1 text-xs">
                  {[
                    { id: "all", label: "Cualquier precio" },
                    { id: "under50", label: "Menos de 50 €" },
                    { id: "50to100", label: "De 50 € a 100 €" },
                    { id: "over100", label: "Más de 100 €" },
                  ].map((range) => (
                    <label 
                      key={range.id} 
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-between py-1 px-1 rounded cursor-pointer hover:bg-neutral-50"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="previewPriceRange"
                          checked={priceRange === range.id}
                          onChange={() => setPriceRange(range.id)}
                          className="h-3.5 w-3.5 text-black border-neutral-300 focus:ring-black cursor-pointer"
                        />
                        <span className={priceRange === range.id ? "font-bold text-neutral-900" : "text-neutral-600"}>
                          {range.label}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* 3. Tallas Reales con Desplegable por Tipo */}
              {categorizedSizes.groups.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t border-neutral-100">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Tallas Disponibles</p>
                    {selectedSizes.length > 0 && (
                      <span className="text-[10px] bg-neutral-900 text-white px-1.5 py-0.2 rounded-full font-bold">
                        {selectedSizes.length}
                      </span>
                    )}
                  </div>

                  {/* Desplegable de Tipo de Talla */}
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={activeSizeGroup}
                      onChange={(e) => setActiveSizeGroup(e.target.value)}
                      className="w-full bg-white border border-neutral-300 hover:border-neutral-400 text-neutral-800 text-xs font-semibold rounded-lg py-1.5 pl-2.5 pr-7 cursor-pointer focus:outline-none focus:ring-1 focus:ring-black appearance-none shadow-2xs"
                    >
                      {categorizedSizes.groups.map((g) => {
                        const selInGroup = g.sizes.filter((s) => isSizeSelected(s, g.id)).length;
                        return (
                          <option key={g.id} value={g.id}>
                            {g.label} ({g.sizes.length}) {selInGroup > 0 ? `• [${selInGroup} sel]` : ""}
                          </option>
                        );
                      })}
                      <option value="all">Ver todas ({categorizedSizes.allSizes.length})</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {/* Pastillas de tallas seleccionadas activas con botón para desmarcar */}
                  {selectedSizes.length > 0 && (
                    <div className="p-2 bg-neutral-50 rounded-lg border border-neutral-200/80 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Seleccionadas</span>
                        <button
                          type="button"
                          onClick={() => setSelectedSizes([])}
                          className="text-[10px] text-neutral-500 hover:text-black underline font-medium"
                        >
                          Quitar
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedSizes.map((item) => {
                          const [grp, sz] = item.includes(":") ? item.split(":") : ["all", item];
                          const grpLabel = categorizedSizes.groups.find((g) => g.id === grp)?.shortLabel || grp;
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => removeSelectedSize(item)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-black text-white font-medium hover:bg-neutral-800 transition-colors shadow-2xs group"
                              title="Clic para desmarcar"
                            >
                              <span className="text-[9px] text-neutral-300 font-semibold">{grpLabel}:</span>
                              <span>{sz}</span>
                              <X className="w-3 h-3 text-neutral-400 group-hover:text-white" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Cuadrícula de tallas */}
                  {activeSizeGroup === "all" ? (
                    <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                      {categorizedSizes.groups.map((group) => (
                        <div key={group.id} className="space-y-1">
                          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">{group.label}</p>
                          <div className="grid grid-cols-4 gap-1 text-[11px]">
                            {group.sizes.map((size) => {
                              const active = isSizeSelected(size, group.id);
                              return (
                                <button
                                  key={size}
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); toggleSize(size, group.id); }}
                                  className={`text-center py-1.5 rounded border transition-colors ${
                                    active
                                      ? "bg-neutral-900 text-white border-neutral-900 font-bold shadow-2xs"
                                      : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                                  }`}
                                >
                                  {size}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-1 text-[11px]">
                      {currentSizes.map((t) => {
                        const active = isSizeSelected(t, activeSizeGroup);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); toggleSize(t, activeSizeGroup); }}
                            className={`text-center py-1.5 rounded border transition-colors ${
                              active
                                ? "bg-neutral-900 text-white border-neutral-900 font-bold shadow-2xs"
                                : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 4. Características y Promociones */}
              <div className="space-y-2 pt-3 border-t border-neutral-100">
                <p className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">Promociones & Estado</p>
                <div className="space-y-1.5">
                  <label 
                    onClick={(e) => e.stopPropagation()} 
                    className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={onlyOffers}
                      onChange={(e) => setOnlyOffers(e.target.checked)}
                      className="rounded text-black cursor-pointer"
                    />
                    <span className={onlyOffers ? "font-bold text-neutral-900" : ""}>Solo productos en oferta</span>
                  </label>

                  {availableBadges.length > 0 && (
                    <div className="pt-2">
                      <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold mb-1">Por etiqueta:</p>
                      <div className="flex flex-wrap gap-1">
                        {availableBadges.map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBadge((prev) => (prev === b ? "all" : b));
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                              selectedBadge === b
                                ? "bg-neutral-900 text-white border-neutral-900"
                                : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100"
                            }`}
                          >
                            {b}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </aside>
          )}

          {/* CUADRÍCULA DE PRODUCTOS REALES */}
          <main 
            onClick={() => onSelectSection("cards")}
            className={`flex-1 w-full p-3 rounded-2xl transition-all cursor-pointer relative ${
              selectedSection === "cards" || selectedSection === "layout"
                ? "ring-2 ring-blue-500 bg-blue-50/20 border border-blue-200"
                : "border border-transparent hover:border-neutral-200"
            }`}
          >
            {(selectedSection === "cards" || selectedSection === "layout") && (
              <span className="absolute -top-3 left-4 bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-md border border-slate-700 z-30">
                SECCIÓN: TARJETAS & CUADRÍCULA
              </span>
            )}

            {isLoadingProducts ? (
              <div className={`grid ${isMobile ? mobileColsClass : `${mobileColsClass} ${desktopColsClass}`} ${gapClass}`}>
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-neutral-300 p-6">
                <p className="text-sm font-semibold text-neutral-800">No hay productos en la base de datos</p>
                <p className="text-xs text-neutral-500 mt-1">Crea productos desde el panel de administración o sembrador para visualizarlos en el catálogo.</p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-neutral-300 p-6">
                <p className="text-sm font-semibold text-neutral-800">Ningún producto coincide con los filtros aplicados</p>
                <p className="text-xs text-neutral-500 mt-1">Prueba a seleccionar otra categoría, talla o limpiar los filtros.</p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-4 px-4 py-2 bg-neutral-900 text-white text-xs font-bold rounded-xl hover:bg-black transition-colors"
                >
                  Restablecer filtros
                </button>
              </div>
            ) : (
              <div className={`grid ${isMobile ? mobileColsClass : `${mobileColsClass} ${desktopColsClass}`} ${gapClass}`}>
                {filteredProducts.map((prod) => (
                  <div key={prod.id || prod.slug} className="pointer-events-none">
                    <ProductCard
                      product={prod}
                      cardShape={cards.shape || "cuadrado_redondeado"}
                      cardStyle={cards.style || "double_bezel"}
                      showQuickAdd={cards.showQuickAdd !== false}
                      showRating={cards.showRating !== false}
                      showBadge={cards.showBadge !== false}
                      showCategoryPill={cards.showCategoryPill !== false}
                      buttonBgColor={cards.buttonBgColor}
                      buttonTextColor={cards.buttonTextColor}
                      buttonText={cards.buttonText}
                      isMobile={isMobile}
                    />
                  </div>
                ))}
              </div>
            )}
          </main>

        </div>

      </div>
    </div>
  );
}
