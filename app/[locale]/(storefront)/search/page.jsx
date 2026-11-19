"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getProductsRealtime } from "@/services/products";
import ProductCard from "@/components/storefront/ProductCard";
import ProductCardSkeleton from "@/components/shared/ProductCardSkeleton";
import { Search as SearchIcon, ArrowLeft } from "lucide-react";
import Link from "@/components/shared/LocalizedLink";
import useI18n from "@/hooks/useI18n";
import useCatalogSettings from "@/hooks/useCatalogSettings";

function SearchContent() {
  const { catalogConfig } = useCatalogSettings('published');
  const cards = catalogConfig?.cards || {};
  const searchParams = useSearchParams();
  const router = useRouter();
  const { translate } = useI18n();
  const initialQuery = searchParams?.get("q") || searchParams?.get("search") || "";

  const [query, setQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Sincronizar query desde URL
  useEffect(() => {
    const qFromUrl = searchParams?.get("q") || searchParams?.get("search") || "";
    setQuery(qFromUrl);
    setActiveQuery(qFromUrl);
  }, [searchParams]);

  // Cargar productos en tiempo real
  useEffect(() => {
    const unsub = getProductsRealtime(
      null,
      (data) => {
        setProducts(data || []);
        setIsLoading(false);
      },
      (err) => {
        console.error("Error al cargar productos para búsqueda:", err);
        setIsLoading(false);
      }
    );

    return () => unsub();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    setActiveQuery(trimmed);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  // Filtrado de productos en tiempo real
  const filteredProducts = useMemo(() => {
    if (!activeQuery.trim()) return [];
    const searchTerms = activeQuery
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    return products.filter((product) => {
      if (product.active === false) return false;

      const searchableText = [
        product.name,
        product.description,
        product.category,
        product.categorySlug,
        product.badge,
        Array.isArray(product.tags) ? product.tags.join(" ") : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchTerms.every((term) => searchableText.includes(term));
    });
  }, [products, activeQuery]);

  return (
    <div className="container mx-auto px-4 py-12 max-w-7xl min-h-[60vh]">
      {/* Botón volver y título */}
      <div className="mb-8">
        <Link
          href="/categories"
          className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-black font-semibold mb-4 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver al catálogo</span>
        </Link>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-900">
          Resultados de Búsqueda
        </h1>
        {activeQuery && (
          <p className="text-sm text-neutral-500 mt-1">
            Buscando: <span className="font-semibold text-neutral-900">"{activeQuery}"</span>
          </p>
        )}
      </div>

      {/* Barra de búsqueda interactiva */}
      <form onSubmit={handleSearch} className="flex gap-2 max-w-xl mb-10">
        <div className="relative flex-1">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
            <SearchIcon className="w-4 h-4" />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar productos, tallas, colecciones..."
            className="w-full pl-10 pr-4 py-3 bg-white border border-neutral-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black shadow-2xs font-medium"
          />
        </div>
        <button
          type="submit"
          className="tactile-btn px-6 py-3 bg-neutral-900 text-white rounded-xl text-sm font-semibold hover:bg-black transition-all shadow-xs"
        >
          Buscar
        </button>
      </form>

      {/* Resultados */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : activeQuery ? (
        filteredProducts.length > 0 ? (
          <div>
            <div className="flex items-center justify-between mb-6 pb-2 border-b">
              <span className="text-xs text-neutral-500 font-semibold uppercase tracking-wider">
                {filteredProducts.length} {filteredProducts.length === 1 ? "producto encontrado" : "productos encontrados"}
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {filteredProducts.map((product) => (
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
          </div>
        ) : (
          <div className="text-center py-16 px-4 bg-neutral-50 rounded-2xl border border-neutral-200/60 max-w-lg mx-auto">
            <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-xs">
              <SearchIcon className="w-5 h-5 text-neutral-400" />
            </div>
            <h3 className="font-bold text-neutral-900 text-base mb-1">Sin resultados</h3>
            <p className="text-sm text-neutral-500 mb-6">
              No hemos encontrado productos que coincidan con <span className="font-medium text-neutral-700">"{activeQuery}"</span>.
            </p>
            <Link
              href="/categories"
              className="tactile-btn inline-block px-5 py-2.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg hover:bg-black transition-all"
            >
              Explorar todo el catálogo
            </Link>
          </div>
        )
      ) : (
        <div className="text-center py-16 px-4 bg-neutral-50 rounded-2xl border border-neutral-200/60 max-w-lg mx-auto">
          <p className="text-sm text-neutral-500">
            Escribe un término en la barra superior para buscar productos.
          </p>
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="container mx-auto px-4 py-16 text-center text-sm text-neutral-500">Cargando búsqueda...</div>}>
      <SearchContent />
    </Suspense>
  );
}
