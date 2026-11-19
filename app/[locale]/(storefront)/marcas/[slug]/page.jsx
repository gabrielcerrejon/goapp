"use client";

import React, { useEffect, useState, useMemo } from 'react';
import Link from '@/components/shared/LocalizedLink';
import { getBrandBySlug as getStaticBrandBySlug, BRANDS, isProductOfBrand } from '@/data/brands';
import { getBrandBySlug, getBrandsRealtime } from '@/services/brands';
import BrandLogo from '@/components/brand/BrandLogos';
import NoxaLogo from '@/components/brand/NoxaLogo';
import { getProductsRealtime } from '@/services/products';
import ProductCard from '@/components/storefront/ProductCard';
import ProductCardSkeleton from '@/components/shared/ProductCardSkeleton';
import { useParams } from 'next/navigation';
import { 
  ArrowLeft, 
  ChevronRight, 
  ShieldCheck, 
  Flame, 
  Sparkles, 
  SlidersHorizontal,
  CheckCircle,
  PackageSearch,
  ExternalLink
} from 'lucide-react';
import { getCachedBrandBackgrounds } from '@/services/brandBackgrounds';
import { getHomepage } from '@/services/homepage';
import useCatalogSettings from '@/hooks/useCatalogSettings';
import useI18n from '@/hooks/useI18n';

export default function BrandDetailPage({ params }) {
  const { t, translate } = useI18n('Brands');
  const { catalogConfig } = useCatalogSettings('published');
  const cards = catalogConfig?.cards || {};
  const routeParams = useParams();
  const rawSlug = params?.slug || routeParams?.slug;
  let decodedSlug = '';
  try {
    decodedSlug = rawSlug ? decodeURIComponent(String(rawSlug)) : '';
  } catch {
    decodedSlug = String(rawSlug || '');
  }
  const slug = decodedSlug;
  const [brand, setBrand] = useState(() => getStaticBrandBySlug(slug));
  const [allBrands, setAllBrands] = useState([]);

  useEffect(() => {
    let isMounted = true;
    if (slug) {
      const canonical = getStaticBrandBySlug(slug);
      if (canonical) setBrand(canonical);

      getBrandBySlug(slug).then((live) => {
        if (isMounted && live) setBrand(live);
      });
      const unsub = getBrandsRealtime((brands) => {
        if (isMounted && Array.isArray(brands) && brands.length > 0) {
          setAllBrands(brands);
          const resolved = getStaticBrandBySlug(slug);
          const targetSlug = (resolved?.slug || slug).toLowerCase();
          const matching = brands.find((b) => (b.slug || b.id || '').toLowerCase() === targetSlug);
          if (matching) setBrand(matching);
        }
      });
      const handleBrandsUpdated = (e) => {
        if (isMounted && e?.detail) {
          const resolved = getStaticBrandBySlug(slug);
          const targetSlug = (resolved?.slug || slug).toLowerCase();
          if ((e.detail.slug || e.detail.id || '').toLowerCase() === targetSlug) {
            setBrand((prev) => ({ ...(prev || {}), ...e.detail }));
          }
        }
      };
      window.addEventListener('brands_updated', handleBrandsUpdated);
      return () => {
        isMounted = false;
        unsub();
        window.removeEventListener('brands_updated', handleBrandsUpdated);
      };
    }
  }, [slug]);

  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterStockOnly, setFilterStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('featured'); // 'featured', 'price-asc', 'price-desc'

  const heroImage = brand?.heroImage;

  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = getProductsRealtime(null, (data) => {
        setProducts(data || []);
        setIsLoading(false);
      }, (err) => {
        console.error('Error fetching products for brand:', err);
        setIsLoading(false);
      });
    } catch (e) {
      console.warn('Fallback products error:', e);
      setIsLoading(false);
    }
    return () => unsubscribe();
  }, []);

  // Filter products matching this brand
  const matchingProducts = useMemo(() => {
    if (!brand) return [];
    let list = products.filter(p => isProductOfBrand(p, brand));

    if (filterStockOnly) {
      list = list.filter(p => (p.stock || 0) > 0);
    }

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => (a.price || 0) - (b.price || 0));
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => (b.price || 0) - (a.price || 0));
    }

    return list;
  }, [products, brand, filterStockOnly, sortBy]);

  // Brand not found
  if (!brand) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-[#060A14] text-neutral-900 dark:text-white flex flex-col items-center justify-center px-4 py-20 text-center transition-colors">
        <div className="w-16 h-16 rounded-full bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 flex items-center justify-center mb-6 text-neutral-400 dark:text-gray-400 shadow-xs dark:shadow-none">
          <PackageSearch className="w-8 h-8 text-[#FF5E00]" />
        </div>
        <h1 className="text-3xl font-heading italic font-extrabold text-neutral-900 dark:text-white uppercase mb-2">
          {t('brand_not_found', translate('Marca no encontrada'))}
        </h1>
        <p className="text-sm text-neutral-600 dark:text-gray-400 max-w-md mb-8">
          {t('brand_not_found_desc', translate('La firma "{slug}" no se encuentra en el índice oficial de marcas de PURO RESET.')).replace('{slug}', slug)}
        </p>
        <Link
          href="/marcas"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FF5E00] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#FF5E00]/90 transition-all shadow-lg shadow-[#FF5E00]/20"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('back_to_index', translate('Volver al índice de marcas'))}</span>
        </Link>
      </div>
    );
  }

  // Other brands for bottom switcher
  const otherBrands = (allBrands || []).filter(b => b.slug !== brand.slug);

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-[#060A14] text-neutral-900 dark:text-white transition-colors duration-300">
      {/* Hero Banner: "Foto chula de la marca" */}
      <section className="relative w-full min-h-[420px] sm:min-h-[480px] lg:min-h-[520px] flex items-end overflow-hidden border-b border-neutral-200 dark:border-white/10">
        {/* Background Editorial Image */}
        <div className="absolute inset-0 z-0 bg-neutral-950">
          {heroImage && (
            <img
              src={heroImage}
              alt={`${brand.name} Streetwear Editorial`}
              className="w-full h-full object-cover object-center filter brightness-90 contrast-105 dark:brightness-60 dark:contrast-105 transform scale-102 transition-transform duration-1000 ease-out"
            />
          )}
          {/* Deep cinematic overlays */}
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/80 to-transparent dark:from-[#060A14] dark:via-[#060A14]/75 dark:to-transparent transition-colors duration-300" />
          <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/70 to-transparent dark:from-[#060A14] dark:via-[#060A14]/60 dark:to-transparent transition-colors duration-300" />
          {/* Brand color ambient accent glow */}
          <div 
            className="absolute top-10 right-10 w-96 h-96 rounded-full blur-3xl opacity-20 dark:opacity-30 pointer-events-none"
            style={{ backgroundColor: brand.colors?.accent || brand.glowColor || '#FF5E00' }}
          />
        </div>

        {/* Hero Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
          <div className="max-w-3xl space-y-5">
            {/* Editorial Navigation & Brand Origin */}
            <div className="flex flex-wrap items-center gap-3 text-xs tracking-wider uppercase font-medium">
              <Link
                href="/marcas"
                className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors group"
              >
                <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                <span>{t('all_brands', translate('Todas las marcas'))}</span>
              </Link>

              {(brand.origin || brand.founded) && (
                <div className="flex items-center gap-2.5 text-neutral-500 dark:text-neutral-400">
                  <span className="text-neutral-300 dark:text-neutral-700">/</span>
                  {brand.origin && <span>{brand.origin}</span>}
                  {brand.origin && brand.founded && <span className="text-neutral-300 dark:text-neutral-700">·</span>}
                  {brand.founded && <span>Est. {brand.founded}</span>}
                </div>
              )}
            </div>

            {/* Brand Logo & Name */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 pt-2">
              <div className="w-24 sm:w-32 h-14 sm:h-16 flex items-center justify-start text-neutral-900 dark:text-white filter drop-shadow-sm">
                <BrandLogo 
                  slug={brand.slug} 
                  name={brand.name}
                  logoCarrusel={brand.logoCarrusel}
                  className="w-full h-full object-contain" 
                  colorMode="auto"
                />
              </div>
              <h1 className="text-4xl sm:text-6xl font-heading italic font-black text-neutral-900 dark:text-white tracking-tight uppercase transition-colors">
                {brand.name}
              </h1>
            </div>

            {/* Tagline */}
            <p className="text-base sm:text-lg font-heading italic text-neutral-700 dark:text-gray-200 tracking-wide transition-colors">
              {translate(brand.tagline)}
            </p>

            {/* Full User Description */}
            <p className="text-sm sm:text-base text-neutral-700 dark:text-gray-300 font-sans leading-relaxed bg-white/75 dark:bg-black/40 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-neutral-200/90 dark:border-white/10 shadow-sm dark:shadow-none transition-colors">
              {translate(brand.description)}
            </p>

            {/* Style Tags */}
            {brand.tags && brand.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-neutral-500 dark:text-neutral-400 tracking-wider uppercase font-medium">
                {brand.tags.map((tag, i) => (
                  <span key={i} className="inline-flex items-center gap-3">
                    {i > 0 && <span className="text-neutral-300 dark:text-neutral-700">·</span>}
                    <span>{translate(tag)}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Section: Brand Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Products Bar Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-neutral-200 dark:border-white/10">
          <div>
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-2xl sm:text-3xl font-heading italic font-extrabold uppercase text-neutral-900 dark:text-white tracking-tight transition-colors">
                {t('collection_prefix', translate('Colección'))} {brand.name}
              </h2>
              <span className="text-sm font-sans font-normal text-neutral-400 dark:text-neutral-500 tracking-normal">
                ({matchingProducts.length})
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-gray-400 mt-1 font-sans">
              {t('collection_desc', translate('Prendas seleccionadas con verificación de autenticidad y envío prioritario.'))}
            </p>
          </div>

          {/* Controls: Stock Filter & Order */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setFilterStockOnly(!filterStockOnly)}
              className={`px-3.5 py-2 rounded-lg text-xs font-sans font-medium flex items-center gap-2 border transition-colors cursor-pointer ${
                filterStockOnly
                  ? 'bg-neutral-900 dark:bg-white border-neutral-900 dark:border-white text-white dark:text-neutral-900 font-semibold'
                  : 'bg-white dark:bg-white/5 border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-white/20'
              }`}
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>{t('in_stock_only', translate('Solo en stock'))}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3.5 py-2 rounded-lg text-xs font-sans font-medium bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 text-neutral-800 dark:text-neutral-200 hover:border-neutral-300 dark:hover:border-white/20 focus:outline-none focus:border-neutral-900 dark:focus:border-white transition-colors cursor-pointer"
            >
              <option value="featured" className="bg-white dark:bg-[#0D1117] text-neutral-900 dark:text-white">{t('sort_featured', translate('Destacados'))}</option>
              <option value="price-asc" className="bg-white dark:bg-[#0D1117] text-neutral-900 dark:text-white">{t('sort_price_asc', translate('Precio: Menor a Mayor'))}</option>
              <option value="price-desc" className="bg-white dark:bg-[#0D1117] text-neutral-900 dark:text-white">{t('sort_price_desc', translate('Precio: Mayor a Menor'))}</option>
            </select>
          </div>
        </div>

        {/* Loading Skeletons */}
        {isLoading && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <ProductCardSkeleton key={n} />
            ))}
          </div>
        )}

        {/* Products Grid */}
        {!isLoading && matchingProducts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {matchingProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                cardShape={cards.shape || "cuadrado_redondeado"}
                cardStyle={cards.style || "double_bezel"}
                showQuickAdd={cards.showQuickAdd !== false}
                showRating={cards.showRating !== false}
                showBadge={cards.showBadge !== false}
                showCategoryPill={cards.showCategoryPill !== false}
                buttonBgColor={cards.buttonBgColor}
                buttonTextColor={cards.buttonTextColor}
              />
            ))}
          </div>
        )}

        {/* Empty Collection State */}
        {!isLoading && matchingProducts.length === 0 && (
          <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-white/[0.03] border border-neutral-200 dark:border-white/10 text-center max-w-2xl mx-auto space-y-4 shadow-sm dark:shadow-none">
            <div className="w-14 h-14 rounded-full bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 flex items-center justify-center mx-auto text-neutral-400 dark:text-gray-400">
              <PackageSearch className="w-6 h-6 text-[#FF5E00]" />
            </div>
            
            <h3 className="text-xl font-heading italic font-extrabold uppercase text-neutral-900 dark:text-white">
              {t('empty_brand_title', translate('Sin productos de {name} actualmente')).replace('{name}', brand.name)}
            </h3>

            <p className="text-xs sm:text-sm text-neutral-600 dark:text-gray-400 leading-relaxed font-sans">
              {t('empty_brand_desc', translate('Actualmente no hay artículos registrados de esta marca en el catálogo. Cuando se añadan productos asociados a {name}, aparecerán aquí automáticamente.')).replace('{name}', brand.name)}
            </p>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/categories"
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#FF5E00] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#FF5E00]/90 transition-all shadow-lg shadow-[#FF5E00]/20"
              >
                {t('explore_catalog', translate('Explorar catálogo general'))}
              </Link>
              <Link
                href="/marcas"
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 text-neutral-800 dark:text-white text-xs font-bold uppercase tracking-wider hover:bg-neutral-200 dark:hover:bg-white/10 transition-all"
              >
                {t('view_other_brands', translate('Ver otras marcas'))}
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Bottom Switcher: "Explorar Otras Marcas (7 Titanes)" */}
      <section className="border-t border-neutral-200 dark:border-white/10 bg-neutral-100/60 dark:bg-white/[0.02] py-14 transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-8">
            <div>
              <span className="text-xs uppercase text-neutral-400 dark:text-neutral-500 tracking-wider font-medium mb-1 inline-flex items-center gap-1.5 font-sans">
                {t('complete_collection_tag', translate('Colección Completa // Puro Reset'))}
              </span>
              <h3 className="text-xl sm:text-2xl font-heading italic font-extrabold uppercase text-neutral-900 dark:text-white">
                {t('explore_other_title', translate('Explora el resto de marcas'))}
              </h3>
            </div>
            <Link
              href="/marcas"
              className="text-xs font-sans font-semibold tracking-wider uppercase text-neutral-900 dark:text-white hover:text-[#FF5E00] dark:hover:text-[#FF5E00] transition-colors"
            >
              {t('view_all', translate('Ver todas'))} ({allBrands?.length || 12}) →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {otherBrands.map((other) => (
              <Link
                key={other.id}
                href={`/marcas/${other.slug}`}
                className="group flex flex-col items-center justify-center p-4 rounded-xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 hover:border-[#FF5E00]/50 hover:bg-neutral-50 dark:hover:bg-white/10 shadow-xs dark:shadow-none transition-all text-center"
              >
                <div className="w-12 h-8 flex items-center justify-center mb-2 text-neutral-800 dark:text-white group-hover:scale-110 transition-transform">
                  <BrandLogo
                    slug={other.slug}
                    name={other.name}
                    logoCarrusel={other.logoCarrusel}
                    className="w-full h-full object-contain"
                    colorMode="auto"
                  />
                </div>
                <span className="text-xs font-heading italic font-bold text-neutral-800 dark:text-gray-300 group-hover:text-[#FF5E00] dark:group-hover:text-white uppercase truncate w-full">
                  {other.name}
                </span>
                <span className="text-[11px] font-sans text-neutral-400 dark:text-neutral-500 mt-0.5">
                  Est. {other.founded}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
