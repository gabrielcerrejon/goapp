"use client";

import { useEffect, useState, useMemo } from 'react';
import { getCategoryBySlug, getCategoriesRealtime } from '@/services/categories';
import { getProductsByCategory } from '@/services/products';
import Link from '@/components/shared/LocalizedLink';
import ProductCard from '@/components/storefront/ProductCard';
import ProductCardSkeleton from '@/components/shared/ProductCardSkeleton';
import { useI18n } from '@/hooks/useI18n';
import useTheme from '@/hooks/useTheme';
import { ArrowLeft, ShoppingBag, Sparkles, SlidersHorizontal } from 'lucide-react';
import useCatalogSettings from '@/hooks/useCatalogSettings';
import { getCatalogBackgroundColor } from '@/services/catalogSettings';

export default function CategoryPage({ params }) {
  const { slug } = params;
  const { t, translate } = useI18n('Category');
  const { catalogConfig } = useCatalogSettings('published');
  const banner = catalogConfig?.banner || {};
  const cards = catalogConfig?.cards || {};
  const layout = catalogConfig?.layout || {};

  const desktopColsClass = useMemo(() => {
    switch (layout.columnsDesktop) {
      case 2: return "lg:grid-cols-2";
      case 3: return "lg:grid-cols-3";
      case 5: return "lg:grid-cols-5";
      case 4:
      default: return "lg:grid-cols-4";
    }
  }, [layout.columnsDesktop]);

  const mobileColsClass = useMemo(() => {
    switch (layout.columnsMobile) {
      case 1: return "grid-cols-1";
      case 2:
      default: return "grid-cols-2";
    }
  }, [layout.columnsMobile]);

  const gapClass = useMemo(() => {
    switch (layout.gap) {
      case "compact": return "gap-2.5 sm:gap-3";
      case "relaxed": return "gap-6 sm:gap-8";
      case "normal":
      default: return "gap-4 sm:gap-6";
    }
  }, [layout.gap]);

  const [category, setCategory] = useState(null);
  const [allCategories, setAllCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let unsubCats = () => {};
    try {
      unsubCats = getCategoriesRealtime((data) => {
        setAllCategories(data || []);
      }, console.error);
    } catch (e) {
      // fallback
    }
    return () => unsubCats();
  }, []);

  useEffect(() => {
    async function fetchData() {
      setIsLoading(true);
      setError(null);
      try {
        const cat = await getCategoryBySlug(slug);
        if (cat) {
          setCategory(cat);
          const prods = await getProductsByCategory(cat.id || slug);
          setProducts(prods || []);
        } else {
          setError(t('category_not_found', 'Categoría no encontrada'));
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    }
    
    if (slug) {
      fetchData();
    }
  }, [slug]);

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-12">
        <div className="h-6 w-48 bg-neutral-100 rounded animate-pulse mb-6" />
        <div className="h-10 w-64 bg-neutral-100 rounded animate-pulse mb-8" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <ProductCardSkeleton key={n} />
          ))}
        </div>
      </div>
    );
  }

  if (error || !category) {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <div className="w-14 h-14 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold text-neutral-900 mb-2">
          {error || t('category_not_found', 'Categoría no encontrada')}
        </h1>
        <p className="text-sm text-neutral-500 mb-6">
          {t('category_not_found_desc', 'La categoría que buscas no existe o ha sido desactivada.')}
        </p>
        <Link
          href="/categories"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-900 text-white text-xs font-bold hover:bg-neutral-800 transition-colors shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('view_all_catalog', 'Ver todo el catálogo')}</span>
        </Link>
      </div>
    );
  }

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const catalogBg = getCatalogBackgroundColor(catalogConfig, isDark);

  return (
    <div 
      className="min-h-screen bg-white dark:bg-[#09090b] text-neutral-900 dark:text-neutral-100 transition-colors duration-300"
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

      <div className="container mx-auto px-4 py-8">
        
        {/* Breadcrumb */}
        <div className="flex items-center space-x-2 text-xs text-neutral-500 dark:text-neutral-400 mb-4">
          <Link href="/" className="hover:text-black dark:hover:text-white transition-colors">{t('breadcrumb_home', 'Inicio')}</Link>
          <span>/</span>
          <Link href="/categories" className="hover:text-black dark:hover:text-white transition-colors">{t('breadcrumb_catalog', 'Catálogo')}</Link>
          <span>/</span>
          <span className="text-black dark:text-white font-semibold">{translate(category.name)}</span>
        </div>

        {/* Hero de Categoría */}
        <div className="pb-6 mb-6 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="flex items-baseline gap-2.5">
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-900 dark:text-neutral-100">
                  {translate(category.name)}
                </h1>
                <span className="text-sm font-sans font-normal text-neutral-400 dark:text-neutral-500">
                  ({products.length})
                </span>
              </div>
              {category.description && (
                <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400 max-w-2xl font-light">
                  {translate(category.description)}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/categories"
                className="text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t('filter_catalog', 'Ver con filtros completos')}</span>
              </Link>
            </div>
          </div>

          {/* Selector rápido de otras categorías */}
          {allCategories.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto md:overflow-visible md:flex-wrap pb-1 mt-6 scrollbar-none">
              <Link
                href="/categories"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 transition-colors shrink-0"
              >
                {t('all', 'Todas')}
              </Link>
              {allCategories.map((c) => {
                const isActive = c.slug === slug || c.id === category.id;
                return (
                  <Link
                    key={c.id || c.slug}
                    href={`/categories/${c.slug || c.id}`}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                      isActive
                        ? "bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs font-bold"
                        : "bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700"
                    }`}
                  >
                    {translate(c.name)}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Listado de Productos Reales */}
        {products.length === 0 ? (
          <div className="py-20 text-center bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 p-8 max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto mb-4 text-neutral-400 dark:text-neutral-500">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
              {t('no_products_title', 'No hay productos en esta categoría')}
            </h3>
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
              {t('no_products_desc', 'Actualmente no hay artículos disponibles publicados en esta categoría.')}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                href="/categories"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors shadow-xs"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('view_all_catalog', 'Ver todo el catálogo')}</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className={`grid ${mobileColsClass} ${desktopColsClass} ${gapClass}`}>
            {products.map((product) => (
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
                isInteractive={true}
              />
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
