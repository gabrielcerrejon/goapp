"use client";

import CategoryCarousel from "@/components/custom/category-carousel";

import { useEffect, useState, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { getProductsRealtime } from '@/services/products';
import { getCategoriesRealtime } from '@/services/categories';
import Link from '@/components/shared/LocalizedLink';
import { useCurrency } from "@/contexts/CurrencyContext";
import { useI18n } from "@/hooks/useI18n";
import useTheme from "@/hooks/useTheme";
import ProductCard from '@/components/storefront/ProductCard';
import ProductCardSkeleton from '@/components/shared/ProductCardSkeleton';
import useCatalogSettings from '@/hooks/useCatalogSettings';
import { getCatalogBackgroundColor, getCategoryMarqueeVisibilityClasses } from '@/services/catalogSettings';
import { Sparkles, SlidersHorizontal, Check, ArrowUpDown, X, Tag, ShieldCheck, ShoppingBag, ArrowLeft, ChevronDown } from 'lucide-react';
import { extractCategorizedSizes, isProductMatchingSizes } from '@/lib/utils/sizeCategories';
import CatalogSearch from '@/components/storefront/CatalogSearch';
import { extractAllKnownBrands, isProductMatchingCatalogSearch } from '@/lib/utils/catalogSearch';

function isProductInCategory(product, cat) {
  if (!product || product.active === false) return false;
  if (product.categoryId && product.categoryId === cat.id) return true;
  if (product.category && product.category === cat.id) return true;
  if (product.category && cat.name && product.category.toLowerCase() === cat.name.toLowerCase()) return true;
  if (product.category && cat.slug && product.category.toLowerCase() === cat.slug.toLowerCase()) return true;
  if (product.categorySlug && cat.slug && product.categorySlug.toLowerCase() === cat.slug.toLowerCase()) return true;
  return false;
}

function CatalogContent() {
  const { formatCurrency, convertAmount } = useCurrency();
  const { t, translate } = useI18n('Catalog');
  const { catalogConfig } = useCatalogSettings('published');
  const searchParams = useSearchParams();
  const categoryParam = searchParams?.get('category');
  const initialQuery = searchParams?.get('q') || searchParams?.get('search') || '';
  
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Filtros activos
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [activeSizeGroup, setActiveSizeGroup] = useState('generico');
  const [priceRange, setPriceRange] = useState('all'); // 'all', 'under50', '50to100', 'over100'
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState('all');
  const [sortBy, setSortBy] = useState('featured'); // 'featured', 'price-asc', 'price-desc', 'rating'
  const [filtersOpen, setFiltersOpen] = useState(false); // Oculto por defecto en todos los dispositivos
  const [visibleCount, setVisibleCount] = useState(16);

  useEffect(() => {
    setVisibleCount(16);
  }, [searchQuery, selectedBrand, selectedCategories, selectedSizes, priceRange, onlyOffers, inStockOnly, selectedBadge, sortBy]);

  const layout = catalogConfig?.layout || {};
  const cards = catalogConfig?.cards || {};
  const banner = catalogConfig?.banner || {};

  useEffect(() => {
    const unsubProducts = getProductsRealtime(null, (data) => {
      setProducts(data || []);
      setIsLoading(false);
    }, (err) => {
      console.error(err);
      setIsLoading(false);
    });

    const unsubCategories = getCategoriesRealtime((data) => {
      setCategories(data || []);
    }, console.error);

    return () => {
      unsubProducts();
      unsubCategories();
    };
  }, []);

  useEffect(() => {
    if (categoryParam && categories.length > 0) {
      const paramLower = categoryParam.toLowerCase();
      const matched = categories.find(c => 
        (c.slug && c.slug.toLowerCase() === paramLower) ||
        (c.id && c.id.toLowerCase() === paramLower) ||
        (c.name && c.name.toLowerCase() === paramLower)
      );
      if (matched && !selectedCategories.includes(matched.id)) {
        setSelectedCategories([matched.id]);
      }
    }
  }, [categoryParam, categories]);

  // Marcas conocidas (las 7 oficiales de Puro Reset + marcas añadidas a productos)
  const allKnownBrands = useMemo(() => {
    return extractAllKnownBrands(products);
  }, [products]);

  // Sincronización de parámetros de búsqueda y marca desde la URL
  useEffect(() => {
    const qFromUrl = searchParams?.get('q') || searchParams?.get('search') || '';
    if (qFromUrl !== searchQuery) {
      setSearchQuery(qFromUrl);
    }
    const brandFromUrl = searchParams?.get('brand');
    if (brandFromUrl && allKnownBrands.length > 0) {
      const matchBrand = allKnownBrands.find(b => b.slug.toLowerCase() === brandFromUrl.toLowerCase());
      if (matchBrand && (!selectedBrand || selectedBrand.slug !== matchBrand.slug)) {
        setSelectedBrand(matchBrand);
      }
    }
  }, [searchParams, allKnownBrands]);

  // 1. Tallas reales extraídas y clasificadas por tipo (Genérico, Zapatos, Pantalones...)
  const categorizedSizes = useMemo(() => {
    return extractCategorizedSizes(products);
  }, [products]);

  // Si el grupo seleccionado no existe o no tiene tallas, auto-ajustar al primer grupo válido
  useEffect(() => {
    if (categorizedSizes.groups.length > 0) {
      const exists = categorizedSizes.groups.some(g => g.id === activeSizeGroup) || activeSizeGroup === 'all';
      if (!exists) {
        setActiveSizeGroup(categorizedSizes.groups[0].id);
      }
    }
  }, [categorizedSizes.groups, activeSizeGroup]);

  // Tallas mostradas según el grupo actualmente activo en el desplegable
  const currentSizes = useMemo(() => {
    if (activeSizeGroup === 'all') return categorizedSizes.allSizes;
    return categorizedSizes.allMap[activeSizeGroup] || [];
  }, [categorizedSizes, activeSizeGroup]);

  // 2. Etiquetas y características reales presentes en los productos
  const availableBadges = useMemo(() => {
    const bSet = new Set();
    products.forEach((p) => {
      if (p.badge) bSet.add(p.badge);
    });
    return Array.from(bSet);
  }, [products]);

  const toggleCategory = (categoryId) => {
    setSelectedCategories(prev => 
      prev.includes(categoryId) 
        ? prev.filter(id => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const isSizeSelected = (size, group = activeSizeGroup) => {
    return selectedSizes.includes(`${group}:${size}`) || (group === 'all' && selectedSizes.some(k => k.endsWith(`:${size}`)));
  };

  const toggleSize = (size, group = activeSizeGroup) => {
    const key = `${group}:${size}`;
    setSelectedSizes(prev => 
      prev.includes(key) 
        ? prev.filter(s => s !== key)
        : [...prev, key]
    );
  };

  const removeSelectedSize = (key) => {
    setSelectedSizes(prev => prev.filter(s => s !== key));
  };

  const handleSearchChange = (query) => {
    setSearchQuery(query);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (query && query.trim()) {
        url.searchParams.set('q', query.trim());
      } else {
        url.searchParams.delete('q');
        url.searchParams.delete('search');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleSelectBrand = (brand) => {
    setSelectedBrand(brand);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('brand', brand.slug);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      url.searchParams.delete('search');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleClearBrand = () => {
    setSelectedBrand(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('brand');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedBrand(null);
    setSelectedCategories([]);
    setSelectedSizes([]);
    setPriceRange('all');
    setOnlyOffers(false);
    setInStockOnly(false);
    setSelectedBadge('all');

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      url.searchParams.delete('search');
      url.searchParams.delete('brand');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const activeFiltersCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedBrand ? 1 : 0) +
    selectedCategories.length +
    selectedSizes.length +
    (priceRange !== 'all' ? 1 : 0) +
    (onlyOffers ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (selectedBadge !== 'all' ? 1 : 0);

  // Lógica de Filtrado y Ordenación de Productos Reales
  const filteredProducts = useMemo(() => {
    let result = products.filter(product => {
      // 0. Filtro de Búsqueda y Marca en Catálogo
      if (!isProductMatchingCatalogSearch(product, searchQuery, selectedBrand, allKnownBrands)) {
        return false;
      }

      // 1. Filtro de Categoría / Sección
      if (selectedCategories.length > 0) {
        const matchesCategory = selectedCategories.some(catId => {
          const cat = categories.find(c => c.id === catId);
          if (cat) return isProductInCategory(product, cat);
          return product.categoryId === catId || product.category === catId;
        });
        if (!matchesCategory) return false;
      }
      
      // 2. Filtro de Tallas reales agrupadas por tipo
      if (selectedSizes.length > 0) {
        if (!isProductMatchingSizes(product, selectedSizes)) return false;
      }

      // 3. Filtro de Precio
      if (priceRange !== 'all') {
        const productPriceInCurrency = convertAmount(product.price || 0) / 100;
        const threshold50 = convertAmount(5000) / 100;
        const threshold100 = convertAmount(10000) / 100;
        if (priceRange === 'under50' && productPriceInCurrency >= threshold50) return false;
        if (priceRange === '50to100' && (productPriceInCurrency < threshold50 || productPriceInCurrency > threshold100)) return false;
        if (priceRange === 'over100' && productPriceInCurrency <= threshold100) return false;
      }

      // 4. Filtro de Ofertas reales
      if (onlyOffers) {
        const hasOffer = (product.compareAtPrice && product.compareAtPrice > product.price) || product.badge?.toLowerCase() === 'oferta';
        if (!hasOffer) return false;
      }

      // 5. Filtro de Stock
      if (inStockOnly) {
        if (product.stock !== undefined && product.stock <= 0) return false;
      }

      // 6. Filtro por Etiqueta / Característica específica
      if (selectedBadge !== 'all') {
        if (product.badge !== selectedBadge) return false;
      }

      return true;
    });

    // Ordenación
    if (sortBy === 'price-asc') {
      result.sort((a, b) => (a.price || 0) - (b.price || 0));
    } else if (sortBy === 'price-desc') {
      result.sort((a, b) => (b.price || 0) - (a.price || 0));
    } else if (sortBy === 'rating') {
      result.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else {
      // 'featured' por defecto
      result.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    return result;
  }, [products, searchQuery, selectedBrand, allKnownBrands, selectedCategories, selectedSizes, priceRange, onlyOffers, inStockOnly, selectedBadge, sortBy]);

  // Clases dinámicas de columnas
  const colsDesktop = layout.columnsDesktop || 4;
  let desktopColsClass = "md:grid-cols-3 lg:grid-cols-4";
  if (colsDesktop === 2) desktopColsClass = "sm:grid-cols-2";
  else if (colsDesktop === 3) desktopColsClass = "sm:grid-cols-2 lg:grid-cols-3";
  else if (colsDesktop === 4) desktopColsClass = "grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
  else if (colsDesktop === 5) desktopColsClass = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";

  const colsMobile = layout.columnsMobile || 2;
  const mobileColsClass = colsMobile === 1 ? "grid-cols-1" : "grid-cols-2";

  let gapClass = "gap-4 md:gap-6";
  if (layout.gap === "compact") gapClass = "gap-2.5 md:gap-3.5";
  else if (layout.gap === "relaxed") gapClass = "gap-6 md:gap-8";

  const isTopFilters = layout.filtersPosition === "top";

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const catalogBg = getCatalogBackgroundColor(catalogConfig, isDark);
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

  return (
    <div 
      className="w-full min-h-screen bg-white dark:bg-[#09090b] text-neutral-900 dark:text-neutral-100 transition-colors duration-300"
      style={catalogBg ? { backgroundColor: catalogBg } : undefined}
    >
      {/* Banner promocional exclusivo si se activa y configura en Firestore / Editor */}
      {banner?.enabled === true && Boolean(banner?.text?.trim()) && (
        <div 
          style={{ backgroundColor: banner.bgColor || banner.backgroundColor || "#0f172a", color: banner.textColor || banner.color || "#ffffff" }}
          className="w-full py-2.5 px-4 text-center text-xs font-medium"
        >
          <div className="w-full max-w-7xl mx-auto flex items-center justify-center gap-2">
            <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" />
            <span className="truncate">{translate(banner.text)}</span>
          </div>
        </div>
      )}

      {/* Carrusel Interactivo Complejo de Categorías (1:1 Autodeslizable de izquierda a derecha) */}
      {catalogConfig?.categoryMarquee?.enabled !== false && (
        <section aria-label="Carrusel de Categorías" className={`w-full relative overflow-hidden bg-black border-b border-neutral-200 dark:border-neutral-800 ${getCategoryMarqueeVisibilityClasses(catalogConfig)}`}>
          <CategoryCarousel categories={categories} />
        </section>
      )}

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Cabecera / Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-gray-200 dark:border-neutral-800">
          <div>
            <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-neutral-400 mb-1">
              <Link href="/" className="hover:text-black dark:hover:text-white transition-colors">{t('breadcrumb_home', 'Inicio')}</Link>
              <span>/</span>
              <span className="text-black dark:text-white font-semibold">{t('breadcrumb_catalog', 'Catálogo')}</span>
            </div>
            <h1 
              style={{ whiteSpace: "pre-line" }}
              className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-neutral-100 whitespace-pre-line"
            >
              {catalogConfig?.title ? translate(catalogConfig.title) : t('title', 'Catálogo de Productos')}
            </h1>
            <p 
              style={{ whiteSpace: "pre-line" }}
              className="text-sm text-gray-500 dark:text-neutral-400 mt-1 max-w-2xl font-light whitespace-pre-line"
            >
              {catalogConfig?.subtitle 
                ? translate(catalogConfig.subtitle) 
                : `${filteredProducts.length} ${t('items_available', 'artículos disponibles')}`}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto flex-wrap">
            {/* Botón Filtros (Toggle para escritorio y móvil) */}
            <button
              type="button"
              onClick={() => setFiltersOpen(!filtersOpen)}
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all shadow-2xs cursor-pointer ${
                filtersOpen
                  ? "bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-neutral-900 dark:border-white shadow-xs font-bold"
                  : "bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700"
              }`}
              title={filtersOpen ? t('hide_filters', 'Ocultar Filtros') : t('show_filters', 'Mostrar Filtros')}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{filtersOpen ? t('hide_filters', 'Ocultar Filtros') : t('show_filters', 'Mostrar Filtros')}</span>
              {activeFiltersCount > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                  filtersOpen ? "bg-white/20 text-white dark:bg-neutral-900/20 dark:text-neutral-900" : "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                }`}>
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {/* Selector de ordenación */}
            <div className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-900 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-2xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent font-semibold text-neutral-900 dark:text-neutral-100 focus:outline-none cursor-pointer [&>option]:bg-white dark:[&>option]:bg-neutral-900 dark:[&>option]:text-neutral-100"
              >
                <option value="featured">{t('sort_featured', 'Destacados')}</option>
                <option value="price-asc">{t('sort_price_asc', 'Precio: Menor a Mayor')}</option>
                <option value="price-desc">{t('sort_price_desc', 'Precio: Mayor a Menor')}</option>
                <option value="rating">{t('sort_rating', 'Mejor Valorados')}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Barra de Búsqueda Interactiva del Catálogo con Sugerencias en Tiempo Real */}
        <div className="mb-6">
          <CatalogSearch
            products={products}
            categories={categories}
            allKnownBrands={allKnownBrands}
            searchQuery={searchQuery}
            selectedBrand={selectedBrand}
            onSearchChange={handleSearchChange}
            onSelectBrand={handleSelectBrand}
            onSelectCategory={(cat) => toggleCategory(cat.id)}
            onClearAllSearch={() => {
              handleClearSearch();
              handleClearBrand();
            }}
            totalResultsCount={filteredProducts.length}
          />

          {/* Pastillas de Búsqueda y Marca Activas */}
          {(searchQuery || selectedBrand) && (
            <div className="mt-3 flex items-center gap-2 flex-wrap text-xs animate-in fade-in duration-150">
              <span className="text-neutral-500 dark:text-neutral-400 font-semibold text-[11px] uppercase tracking-wider">
                Filtros activos:
              </span>

              {searchQuery && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 font-semibold text-xs shadow-2xs">
                  <span>Búsqueda: "{searchQuery}"</span>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="hover:opacity-75 p-0.5 rounded-full cursor-pointer"
                    title="Eliminar término de búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {selectedBrand && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FF5E00]/15 text-[#FF5E00] border border-[#FF5E00]/30 font-bold text-xs shadow-2xs">
                  <span className="text-[10px] uppercase tracking-wide opacity-80">Marca:</span>
                  <span>{selectedBrand.name}</span>
                  <button
                    type="button"
                    onClick={handleClearBrand}
                    className="hover:opacity-75 p-0.5 rounded-full cursor-pointer"
                    title="Eliminar filtro de marca"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  handleClearSearch();
                  handleClearBrand();
                }}
                className="text-xs text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white underline font-medium ml-1 cursor-pointer"
              >
                Limpiar búsqueda
              </button>
            </div>
          )}
        </div>

        {/* Botón de apertura de filtros en móvil (cuando están cerrados) */}
        {!filtersOpen && (
          <div className="md:hidden mb-4">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="w-full py-2.5 px-4 bg-gray-100 dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 rounded-xl text-xs font-bold text-gray-800 dark:text-neutral-200 flex items-center justify-between shadow-2xs"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t('show_filters', 'Mostrar Filtros')}</span>
              </span>
              <span className="bg-black dark:bg-white text-white dark:text-neutral-900 text-[10px] px-2 py-0.5 rounded-full font-bold">
                {activeFiltersCount}
              </span>
            </button>
          </div>
        )}

        {/* FILTROS SUPERIORES HORIZONTALES (SI ESTÁ CONFIGURADO COMO 'TOP') */}
        {isTopFilters && filtersOpen && (
          <div className="mb-8 p-3 rounded-2xl bg-neutral-50/80 dark:bg-neutral-900/80 border border-neutral-200/80 dark:border-neutral-800 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-3 overflow-x-auto md:overflow-visible md:flex-wrap pb-1 scrollbar-none">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedCategories([])}
                  style={getCatBtnStyle(selectedCategories.length === 0)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    selectedCategories.length === 0
                      ? "bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs font-bold"
                      : "bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700"
                  }`}
                >
                  {t('all_categories_count', 'Todas las categorías')} ({products.length})
                </button>
                {categories.map((cat) => {
                  const countInCat = products.filter(p => isProductInCategory(p, cat)).length;
                  const isCatSelected = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      style={getCatBtnStyle(isCatSelected)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                        isCatSelected
                          ? "bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs font-bold"
                          : "bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700"
                      }`}
                    >
                      {translate(cat.name)} {countInCat > 0 && `(${countInCat})`}
                    </button>
                  );
                })}
              </div>

              {/* Botón rápido de ofertas */}
              <label className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 shrink-0 cursor-pointer bg-white dark:bg-neutral-800 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-700/60">
                <input
                  type="checkbox"
                  checked={onlyOffers}
                  onChange={(e) => setOnlyOffers(e.target.checked)}
                  className="rounded text-black dark:text-white cursor-pointer"
                />
                <span>{t('only_offers', 'Solo ofertas')}</span>
              </label>
            </div>

            {/* Sub-barra de precios y tallas horizontales */}
            <div className="flex items-center gap-2 pt-2 border-t border-neutral-200/60 dark:border-neutral-800 overflow-x-auto md:overflow-visible md:flex-wrap pb-1 scrollbar-none text-xs">
              <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 shrink-0">{t('prices', 'Precios:')}</span>
              {[
                { id: 'all', label: t('price_all', 'Cualquiera') },
                { id: 'under50', label: `< ${formatCurrency(5000)}` },
                { id: '50to100', label: `${formatCurrency(5000)} - ${formatCurrency(10000)}` },
                { id: 'over100', label: `> ${formatCurrency(10000)}` }
              ].map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setPriceRange(r.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                    priceRange === r.id ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold' : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                  }`}
                >
                  {r.label}
                </button>
              ))}

              {categorizedSizes.groups.length > 0 && (
                <>
                  <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 shrink-0 ml-3">{t('sizes', 'Tallas:')}</span>
                  <div className="relative shrink-0">
                    <select
                      value={activeSizeGroup}
                      onChange={(e) => setActiveSizeGroup(e.target.value)}
                      className="bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-400 dark:hover:border-neutral-600 text-neutral-800 dark:text-neutral-200 text-xs font-semibold rounded-lg py-1 pl-2.5 pr-6 cursor-pointer focus:outline-none focus:ring-1 focus:ring-black dark:focus:ring-white appearance-none shadow-2xs [&>option]:bg-white dark:[&>option]:bg-neutral-800"
                    >
                      {categorizedSizes.groups.map(g => (
                        <option key={g.id} value={g.id}>{g.shortLabel}</option>
                      ))}
                      <option value="all">Todas</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {currentSizes.map(s => {
                    const active = isSizeSelected(s, activeSizeGroup);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSize(s, activeSizeGroup)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                          active ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold' : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </>
              )}

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="ml-auto text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0"
                >
                  {t('clear_filters', 'Limpiar filtros')}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-8 items-start">
          
          {/* PANEL LATERAL DE FILTROS (SI ES 'SIDEBAR' O EN MÓVIL) */}
          {!isTopFilters && filtersOpen && (
            <aside className={`w-full md:w-64 flex-shrink-0 animate-in fade-in duration-200 ${layout.stickyFilters !== false ? 'md:sticky md:top-24' : ''}`}>
              <div className="bg-gray-50/70 dark:bg-neutral-900/80 p-5 rounded-2xl border border-gray-200/80 dark:border-neutral-800 space-y-6">
                
                {/* Cabecera Filtros */}
                <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-neutral-800">
                  <h2 className="text-sm font-bold text-gray-900 dark:text-neutral-100 uppercase tracking-wider flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
                    {t('filters', 'Filtros')}
                  </h2>
                  <div className="flex items-center gap-2">
                    {activeFiltersCount > 0 && (
                      <button 
                        onClick={clearAllFilters}
                        className="text-xs text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white underline font-medium"
                      >
                        {t('clear_filters', 'Limpiar')} ({activeFiltersCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors"
                      title={t('hide_filters', 'Ocultar Filtros')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Filtro: Categorías Reales */}
                <div>
                  <h3 className="text-xs font-bold text-gray-900 dark:text-neutral-100 uppercase tracking-wider mb-3">{t('all_categories', 'Categorías')}</h3>
                  <div className="space-y-2">
                    {categories.map(cat => {
                      const countInCat = products.filter(p => isProductInCategory(p, cat)).length;
                      return (
                        <label key={cat.id} className="flex items-center justify-between cursor-pointer group">
                          <div className="flex items-center space-x-2.5">
                            <input 
                              type="checkbox" 
                              checked={selectedCategories.includes(cat.id)}
                              onChange={() => toggleCategory(cat.id)}
                              className="h-4 w-4 rounded border-gray-300 dark:border-neutral-700 dark:bg-neutral-800 text-black dark:text-white focus:ring-black dark:focus:ring-white cursor-pointer"
                            />
                            <span className={`text-sm ${selectedCategories.includes(cat.id) ? 'text-black dark:text-white font-semibold' : 'text-gray-600 dark:text-neutral-400 group-hover:text-black dark:group-hover:text-white'}`}>
                              {translate(cat.name)}
                            </span>
                          </div>
                          <span className="text-xs text-neutral-400 dark:text-neutral-500 font-mono">
                            {countInCat}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Filtro: Tallas Reales con Desplegable por Tipo */}
                {categorizedSizes.groups.length > 0 && (
                  <div className="border-t border-gray-200 dark:border-neutral-800 pt-5">
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="text-xs font-bold text-gray-900 dark:text-neutral-100 uppercase tracking-wider">{t('available_sizes', 'Tallas Disponibles')}</h3>
                      {selectedSizes.length > 0 && (
                        <span className="text-[10px] bg-black dark:bg-white text-white dark:text-neutral-900 px-2 py-0.5 rounded-full font-bold">
                          {selectedSizes.length}
                        </span>
                      )}
                    </div>

                    {/* Desplegable de Tipo de Talla */}
                    <div className="mb-3">
                      <label htmlFor="category-size-type-select" className="sr-only">Tipo de Talla</label>
                      <div className="relative">
                        <select
                          id="category-size-type-select"
                          value={activeSizeGroup}
                          onChange={(e) => setActiveSizeGroup(e.target.value)}
                          className="w-full bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 hover:border-gray-400 dark:hover:border-neutral-600 text-gray-800 dark:text-neutral-200 text-xs font-semibold rounded-xl py-2 pl-3 pr-8 shadow-2xs focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white focus:border-black dark:focus:border-white transition-all appearance-none cursor-pointer"
                        >
                          {categorizedSizes.groups.map(g => {
                            const selectedInGroup = g.sizes.filter(s => isSizeSelected(s, g.id)).length;
                            return (
                              <option key={g.id} value={g.id}>
                                {g.label} ({g.sizes.length}) {selectedInGroup > 0 ? `• [${selectedInGroup} sel]` : ''}
                              </option>
                            );
                          })}
                          <option value="all">Ver todas ({categorizedSizes.allSizes.length})</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-gray-500 dark:text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Pastillas de tallas seleccionadas con opción para desmarcar */}
                    {selectedSizes.length > 0 && (
                      <div className="mb-3 p-2 bg-neutral-100/80 dark:bg-neutral-800/80 rounded-xl border border-neutral-200/80 dark:border-neutral-700/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 uppercase tracking-wider">Seleccionadas</span>
                          <button
                            type="button"
                            onClick={() => setSelectedSizes([])}
                            className="text-[10px] text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white underline font-medium"
                          >
                            Quitar todas
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {selectedSizes.map(item => {
                            const [grp, sz] = item.includes(':') ? item.split(':') : ['all', item];
                            const grpLabel = categorizedSizes.groups.find(g => g.id === grp)?.shortLabel || grp;
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => removeSelectedSize(item)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs bg-black dark:bg-white text-white dark:text-neutral-900 font-medium hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors shadow-2xs group"
                                title="Clic para desmarcar"
                              >
                                <span className="text-[9px] text-neutral-300 dark:text-neutral-600 uppercase font-semibold">{grpLabel}:</span>
                                <span>{sz}</span>
                                <X className="w-3 h-3 text-neutral-400 dark:text-neutral-600 group-hover:text-white dark:group-hover:text-black" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Vista de cuadrícula de tallas según el grupo desplegado */}
                    {activeSizeGroup === 'all' ? (
                      <div className="space-y-3.5 max-h-72 overflow-y-auto pr-1">
                        {categorizedSizes.groups.map(group => (
                          <div key={group.id} className="space-y-1.5">
                            <p className="text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">{group.label}</p>
                            <div className="grid grid-cols-4 gap-1.5">
                              {group.sizes.map(size => {
                                const active = isSizeSelected(size, group.id);
                                return (
                                  <button
                                    key={size}
                                    type="button"
                                    onClick={() => toggleSize(size, group.id)}
                                    className={`py-1.5 text-xs font-medium rounded-lg border text-center transition-all ${
                                      active
                                        ? 'bg-black dark:bg-white text-white dark:text-neutral-900 border-black dark:border-white font-bold shadow-2xs scale-[1.02]'
                                        : 'bg-white dark:bg-neutral-800 text-gray-700 dark:text-neutral-300 border-gray-300 dark:border-neutral-700 hover:border-gray-400 dark:hover:border-neutral-600'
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
                      <div className="grid grid-cols-4 gap-1.5">
                        {currentSizes.map(size => {
                          const active = isSizeSelected(size, activeSizeGroup);
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() => toggleSize(size, activeSizeGroup)}
                              className={`py-1.5 text-xs font-medium rounded-lg border text-center transition-all ${
                                active
                                  ? 'bg-black dark:bg-white text-white dark:text-neutral-900 border-black dark:border-white font-bold shadow-2xs scale-[1.02]'
                                  : 'bg-white dark:bg-neutral-800 text-gray-700 dark:text-neutral-300 border-gray-300 dark:border-neutral-700 hover:border-gray-400 dark:hover:border-neutral-600'
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Filtro: Rango de Precio */}
                <div className="border-t border-gray-200 dark:border-neutral-800 pt-5">
                  <h3 className="text-xs font-bold text-gray-900 dark:text-neutral-100 uppercase tracking-wider mb-3">{t('price_range', 'Rango de Precio')}</h3>
                  <div className="space-y-2">
                    {[
                      { id: 'all', label: t('any_price', 'Cualquier precio') },
                      { id: 'under50', label: `${t('less_than', 'Menos de')} ${formatCurrency(5000)}` },
                      { id: '50to100', label: `${formatCurrency(5000)} - ${formatCurrency(10000)}` },
                      { id: 'over100', label: `${t('more_than', 'Más de')} ${formatCurrency(10000)}` }
                    ].map(range => (
                      <label key={range.id} className="flex items-center space-x-2.5 cursor-pointer">
                        <input 
                          type="radio" 
                          name="priceRange"
                          checked={priceRange === range.id} 
                          onChange={() => setPriceRange(range.id)}
                          className="h-4 w-4 border-gray-300 dark:border-neutral-700 dark:bg-neutral-800 text-black dark:text-white focus:ring-black dark:focus:ring-white cursor-pointer"
                        />
                        <span className={`text-sm ${priceRange === range.id ? 'text-black dark:text-white font-semibold' : 'text-gray-600 dark:text-neutral-400'}`}>
                          {range.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Filtro: Características & Promociones */}
                <div className="border-t border-gray-200 dark:border-neutral-800 pt-5 space-y-3">
                  <h3 className="text-xs font-bold text-gray-900 dark:text-neutral-100 uppercase tracking-wider mb-2">{t('promotions_and_stock', 'Promociones & Stock')}</h3>
                  
                  <label className="flex items-center space-x-2.5 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={onlyOffers} 
                      onChange={(e) => setOnlyOffers(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 dark:border-neutral-700 dark:bg-neutral-800 text-black dark:text-white focus:ring-black dark:focus:ring-white cursor-pointer"
                    />
                    <span className={`text-sm ${onlyOffers ? 'text-black dark:text-white font-semibold' : 'text-gray-600 dark:text-neutral-400'}`}>{t('only_offers_checkbox', 'Solo productos en oferta')}</span>
                  </label>

                  <label className="flex items-center space-x-2.5 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={inStockOnly} 
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 dark:border-neutral-700 dark:bg-neutral-800 text-black dark:text-white focus:ring-black dark:focus:ring-white cursor-pointer"
                    />
                    <span className={`text-sm ${inStockOnly ? 'text-black dark:text-white font-semibold' : 'text-gray-600 dark:text-neutral-400'}`}>{t('in_stock_immediate', 'En stock inmediato')}</span>
                  </label>

                  {availableBadges.length > 0 && (
                    <div className="pt-2">
                      <p className="text-[10px] text-gray-500 dark:text-neutral-400 uppercase tracking-wider font-semibold mb-1.5">{t('featured_badge', 'Etiqueta destacada:')}</p>
                      <div className="flex flex-wrap gap-1">
                        {availableBadges.map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setSelectedBadge(prev => prev === b ? 'all' : b)}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                              selectedBadge === b
                                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-neutral-900 dark:border-white font-bold'
                                : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                            }`}
                          >
                            {translate(b)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

              </div>
            </aside>
          )}

          {/* Panel Principal (Grid de Productos Reales) */}
          <main className="flex-1 w-full">
            {isLoading ? (
              <div className={`grid ${mobileColsClass} ${desktopColsClass} ${gapClass}`}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <ProductCardSkeleton key={n} />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="py-20 text-center bg-gray-50 dark:bg-neutral-900/60 rounded-2xl border border-dashed border-gray-300 dark:border-neutral-800 p-8">
                <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto mb-4 text-neutral-400 dark:text-neutral-500">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-neutral-100">{t('no_products_store', 'No hay productos publicados')}</h3>
                <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400 max-w-md mx-auto">
                  {t('no_products_store_desc', 'Actualmente no hay artículos disponibles en el catálogo de la tienda.')}
                </p>
                <Link
                  href="/"
                  className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 border border-transparent text-sm font-bold rounded-xl text-white bg-black dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors shadow-xs"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('back_to_home', 'Volver al Inicio')}</span>
                </Link>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-20 text-center bg-gray-50 dark:bg-neutral-900/60 rounded-2xl border border-dashed border-gray-300 dark:border-neutral-800 p-8">
                <h3 className="text-lg font-bold text-gray-900 dark:text-neutral-100">
                  {searchQuery || selectedBrand
                    ? `No se encontraron productos para "${searchQuery || selectedBrand?.name}"`
                    : t('no_products_matching', 'Ningún producto coincide con los filtros')}
                </h3>
                <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
                  {searchQuery || selectedBrand
                    ? 'Prueba a buscar con otro término, verifica la ortografía o limpia los filtros activos.'
                    : t('no_products_criteria', 'Prueba a seleccionar otros criterios de precio o tallas.')}
                </p>
                <button 
                  onClick={clearAllFilters}
                  className="mt-6 inline-flex items-center px-4 py-2 border border-transparent text-sm font-bold rounded-xl text-white bg-black dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors shadow-xs cursor-pointer"
                >
                  {searchQuery || selectedBrand
                    ? 'Limpiar búsqueda y filtros'
                    : t('reset_all', 'Restablecer todos los filtros')}
                </button>
              </div>
            ) : (
              <>
                <div className={`grid ${mobileColsClass} ${desktopColsClass} ${gapClass}`}>
                  {filteredProducts.slice(0, visibleCount).map(product => (
                    <ProductCard 
                      key={product.id || product.slug} 
                      product={product}
                      cardShape={cards.shape || "cuadrado_redondeado"}
                      cardStyle={cards.style || "double_bezel"}
                      showQuickAdd={cards.showQuickAdd !== false}
                      showRating={cards.showRating !== false}
                      showBadge={cards.showBadge !== false}
                      showCategoryPill={cards.showCategoryPill !== false}
                      buttonBgColor={cards.buttonBgColor}
                      buttonTextColor={cards.buttonTextColor}
                      buttonText={cards.buttonText}
                    />
                  ))}
                </div>
                {filteredProducts.length > visibleCount && (
                  <div className="flex justify-center mt-10">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 16)}
                      className="px-6 py-2.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-semibold text-neutral-800 dark:text-neutral-200 hover:border-black dark:hover:border-white transition-all cursor-pointer shadow-xs active:scale-95"
                    >
                      {t('load_more', 'Cargar más prendas')} ({Math.min(visibleCount, filteredProducts.length)} de {filteredProducts.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </main>

        </div>
      </div>
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-white container mx-auto px-4 py-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <ProductCardSkeleton key={n} />
          ))}
        </div>
      </div>
    }>
      <CatalogContent />
    </Suspense>
  );
}
