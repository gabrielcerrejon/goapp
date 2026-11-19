"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { Search as SearchIcon, X, Tag, ArrowRight, CornerDownLeft, Sparkles, Folder, Check } from 'lucide-react';
import { useCurrency } from '@/contexts/CurrencyContext';
import { normalizeSearchText, getCatalogSuggestions } from '@/lib/utils/catalogSearch';

/**
 * Componente que resalta en negrita y color corporativo la subcadena coincidente
 */
export function HighlightMatch({ text = '', query = '', className = '' }) {
  if (!query || !query.trim() || !text) {
    return <span className={className}>{text}</span>;
  }

  const normQ = normalizeSearchText(query);
  const normText = normalizeSearchText(text);
  const matchIdx = normText.indexOf(normQ);

  if (matchIdx === -1) {
    return <span className={className}>{text}</span>;
  }

  const before = text.slice(0, matchIdx);
  const match = text.slice(matchIdx, matchIdx + query.trim().length);
  const after = text.slice(matchIdx + query.trim().length);

  return (
    <span className={className}>
      {before}
      <span className="font-extrabold text-[#FF5E00] dark:text-[#FF7A29] underline decoration-[#FF5E00]/40 underline-offset-2">
        {match}
      </span>
      {after}
    </span>
  );
}

export default function CatalogSearch({
  products = [],
  categories = [],
  allKnownBrands = [],
  searchQuery = '',
  selectedBrand = null,
  onSearchChange,
  onSelectBrand,
  onSelectCategory,
  onSelectProduct,
  onClearAllSearch,
  totalResultsCount = 0,
  placeholder = 'Buscar productos, marcas (Nike, Adidas...), categorías o tallas...',
  className = '',
}) {
  const router = useRouter();
  const locale = useLocale() || 'es-ES';
  const { formatCurrency } = useCurrency();

  const [inputValue, setInputValue] = useState(searchQuery || '');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Sincronizar input cuando cambia la búsqueda desde fuera (ej: URL o reset)
  useEffect(() => {
    setInputValue(searchQuery || '');
  }, [searchQuery]);

  // Cerrar desplegable al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Calcular sugerencias clasificadas en tiempo real mientras el usuario escribe
  const suggestions = useMemo(() => {
    if (!inputValue || !inputValue.trim()) {
      return { brands: [], categories: [], products: [], totalMatches: 0 };
    }
    return getCatalogSuggestions({
      query: inputValue,
      products,
      categories,
      allKnownBrands,
      maxProducts: 5,
      maxBrands: 3,
      maxCategories: 3,
    });
  }, [inputValue, products, categories, allKnownBrands]);

  // Lista plana de elementos para navegación por teclado
  const flattenedItems = useMemo(() => {
    const list = [];
    suggestions.brands.forEach(b => list.push({ ...b, itemType: 'brand' }));
    suggestions.categories.forEach(c => list.push({ ...c, itemType: 'category' }));
    suggestions.products.forEach(p => list.push({ ...p, itemType: 'product' }));
    return list;
  }, [suggestions]);

  const hasSuggestions =
    suggestions.brands.length > 0 ||
    suggestions.categories.length > 0 ||
    suggestions.products.length > 0;

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const clean = inputValue.trim();
    if (onSearchChange) {
      onSearchChange(clean);
    }
    setIsOpen(false);
  };

  const handleClear = () => {
    setInputValue('');
    if (onClearAllSearch) {
      onClearAllSearch();
    } else if (onSearchChange) {
      onSearchChange('');
    }
    setIsOpen(false);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleSelectBrandItem = (brand) => {
    if (onSelectBrand) {
      onSelectBrand(brand);
    } else if (onSearchChange) {
      onSearchChange(brand.name);
    }
    setIsOpen(false);
  };

  const handleSelectCategoryItem = (category) => {
    if (onSelectCategory) {
      onSelectCategory(category);
    } else if (onSearchChange) {
      onSearchChange(category.name);
    }
    setIsOpen(false);
  };

  const handleSelectProductItem = (product) => {
    if (onSelectProduct) {
      onSelectProduct(product);
    } else {
      const slugOrId = (product.sku ? product.sku.toLowerCase() : null) || product.slug || product.id;
      const targetHref = `/${locale}/products/${slugOrId}`;
      router.push(targetHref);
    }
    setIsOpen(false);
  };

  // Manejo de teclado (flechas arriba/abajo, Enter, Escape)
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      setSelectedIndex(prev => (prev < flattenedItems.length - 1 ? prev + 1 : 0));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : flattenedItems.length - 1));
      return;
    }

    if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < flattenedItems.length) {
        e.preventDefault();
        const selected = flattenedItems[selectedIndex];
        if (selected.itemType === 'brand') handleSelectBrandItem(selected);
        else if (selected.itemType === 'category') handleSelectCategoryItem(selected);
        else if (selected.itemType === 'product') handleSelectProductItem(selected);
        return;
      }
      handleSubmit(e);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {/* Barra de entrada interactiva */}
      <form
        onSubmit={handleSubmit}
        onClick={(e) => {
          if (!e.target.closest("button")) {
            inputRef.current?.focus();
          }
        }}
        className="relative flex items-center w-full cursor-text"
      >
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400 dark:text-neutral-500">
          <SearchIcon className="w-4 h-4 lg:w-5 lg:h-5 transition-colors" />
        </div>

        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => {
            if (inputValue.trim().length > 0) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full h-11 sm:h-12 lg:h-14 pl-10 lg:pl-12 pr-24 sm:pr-28 lg:pr-36 text-xs sm:text-sm lg:text-base font-medium bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-none border border-black/25 dark:border-white/25 hover:border-black/45 dark:hover:border-white/45 focus:outline-none focus:ring-2 focus:ring-[#FF5E00]/60 focus:border-[#FF5E00] shadow-2xs transition-all"
        />

        {/* Acciones a la derecha del input */}
        <div className="absolute inset-y-0 right-0 flex items-center pr-2 gap-1.5">
          {inputValue && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-none text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              title="Borrar texto"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="submit"
            className="px-3 py-1.5 sm:px-3.5 sm:py-2 lg:px-5 lg:py-2.5 bg-neutral-900 hover:bg-black dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-900 rounded-none text-xs lg:text-sm font-heading uppercase tracking-[0.1em] font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <span>Buscar</span>
            <ArrowRight className="w-3.5 h-3.5 hidden sm:inline-block" />
          </button>
        </div>
      </form>

      {/* Menú desplegable flotante con sugerencias inteligentes en tiempo real */}
      {isOpen && inputValue.trim().length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 bg-white/95 dark:bg-[#0c0d12]/95 backdrop-blur-md rounded-none border border-black/25 dark:border-white/25 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          
          <div className="max-h-[75vh] sm:max-h-96 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/60 p-2 scrollbar-thin">
            
            {/* 1. SECCIÓN DE MARCAS SUGERIDAS (ej: "ike" -> "Nike" [Marca]) */}
            {suggestions.brands.length > 0 && (
              <div className="py-2 first:pt-1">
                <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3 h-3 text-[#FF5E00]" />
                    <span>Marcas</span>
                  </span>
                  <span>{suggestions.brands.length} sugerencia{suggestions.brands.length === 1 ? '' : 's'}</span>
                </div>

                <div className="mt-1 space-y-1">
                  {suggestions.brands.map((brand) => {
                    const idx = flattenedItems.findIndex(i => i.itemType === 'brand' && i.slug === brand.slug);
                    const isSelected = selectedIndex === idx;

                    return (
                      <button
                        key={`brand-${brand.slug}`}
                        type="button"
                        onClick={() => handleSelectBrandItem(brand)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-900 dark:text-white'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center font-bold text-xs text-neutral-700 dark:text-neutral-300 shrink-0 border border-neutral-200/60 dark:border-neutral-700">
                            {brand.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="truncate">
                            <div className="text-xs sm:text-sm font-semibold truncate">
                              <HighlightMatch text={brand.name} query={inputValue} />
                            </div>
                            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                              {brand.productCount > 0 ? `${brand.productCount} artículos en catálogo` : (brand.origin || 'Firma oficial')}
                            </div>
                          </div>
                        </div>

                        {/* Etiqueta distintiva de Marca */}
                        <div className="shrink-0 flex items-center gap-1.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-[#FF5E00]/10 text-[#FF5E00] border border-[#FF5E00]/25 shadow-2xs">
                            Marca
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. SECCIÓN DE CATEGORÍAS SUGERIDAS (ej: "cami" -> "Camisetas" [Categoría]) */}
            {suggestions.categories.length > 0 && (
              <div className="py-2">
                <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <Folder className="w-3 h-3 text-purple-500" />
                    <span>Categorías</span>
                  </span>
                  <span>{suggestions.categories.length}</span>
                </div>

                <div className="mt-1 space-y-1">
                  {suggestions.categories.map((cat) => {
                    const idx = flattenedItems.findIndex(i => i.itemType === 'category' && i.id === cat.id);
                    const isSelected = selectedIndex === idx;

                    return (
                      <button
                        key={`cat-${cat.id}`}
                        type="button"
                        onClick={() => handleSelectCategoryItem(cat)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-900 dark:text-white'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 border border-purple-500/20">
                            <Folder className="w-3.5 h-3.5" />
                          </div>
                          <div className="truncate">
                            <div className="text-xs sm:text-sm font-semibold truncate">
                              <HighlightMatch text={cat.name} query={inputValue} />
                            </div>
                            {cat.productCount > 0 && (
                              <div className="text-[11px] text-neutral-400 dark:text-neutral-500">
                                {cat.productCount} producto{cat.productCount === 1 ? '' : 's'}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Etiqueta distintiva de Categoría */}
                        <div className="shrink-0">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25 shadow-2xs">
                            Categoría
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. SECCIÓN DE PRODUCTOS COINCIDENTES (ej: "Nike Air..." [Producto]) */}
            {suggestions.products.length > 0 && (
              <div className="py-2">
                <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-blue-500" />
                    <span>Productos</span>
                  </span>
                  <span>{suggestions.products.length} de {suggestions.totalMatches}</span>
                </div>

                <div className="mt-1 space-y-1">
                  {suggestions.products.map((prod) => {
                    const idx = flattenedItems.findIndex(i => i.itemType === 'product' && i.id === prod.id);
                    const isSelected = selectedIndex === idx;

                    return (
                      <button
                        key={`prod-${prod.id}`}
                        type="button"
                        onClick={() => handleSelectProductItem(prod)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-900 dark:text-white'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {prod.image ? (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="w-9 h-9 rounded-lg object-cover bg-neutral-100 dark:bg-neutral-800 shrink-0 border border-neutral-200/60 dark:border-neutral-700"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400 shrink-0 border border-neutral-200/60 dark:border-neutral-700">
                              <Tag className="w-4 h-4" />
                            </div>
                          )}

                          <div className="truncate">
                            <div className="text-xs sm:text-sm font-semibold truncate">
                              <HighlightMatch text={prod.name} query={inputValue} />
                            </div>
                            <div className="flex items-baseline gap-1.5 flex-wrap text-[11px] text-neutral-500 dark:text-neutral-400">
                              {(Number(prod.originalPrice ?? prod.compareAtPrice) > Number(prod.price)) && (
                                <span className="line-through text-neutral-400 dark:text-neutral-500">
                                  {formatCurrency(prod.originalPrice ?? prod.compareAtPrice)}
                                </span>
                              )}
                              <span className="font-bold text-neutral-900 dark:text-white">
                                {formatCurrency(prod.price)}
                              </span>
                              {prod.category && (
                                <>
                                  <span>•</span>
                                  <span className="truncate">{prod.category}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Etiqueta distintiva de Producto */}
                        <div className="shrink-0 flex items-center gap-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25 shadow-2xs">
                            Producto
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CASO: SIN RESULTADOS DIRECTOS */}
            {!hasSuggestions && (
              <div className="py-8 px-4 text-center">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No se encontraron sugerencias directas para <span className="font-bold text-neutral-800 dark:text-neutral-200">"{inputValue}"</span>
                </p>
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-1">
                  Pulsa Enter o el botón "Buscar" para explorar en el catálogo completo.
                </p>
              </div>
            )}

          </div>

          {/* Pie del desplegable con acción directa para ver todos los resultados */}
          <div className="p-2.5 bg-neutral-50 dark:bg-neutral-900/90 border-t border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleSubmit}
              className="flex items-center gap-2 font-bold text-neutral-800 dark:text-neutral-200 hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            >
              <SearchIcon className="w-3.5 h-3.5 text-[#FF5E00]" />
              <span>Ver todos los resultados ({suggestions.totalMatches} productos)</span>
            </button>

            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-neutral-400 dark:text-neutral-500 bg-white dark:bg-neutral-800 px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-700">
              <span>↵</span>
              <span>Enter</span>
            </span>
          </div>

        </div>
      )}
    </div>
  );
}
