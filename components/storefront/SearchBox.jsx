"use client";

import { useState, useEffect } from "react";
import CatalogSearch from "./CatalogSearch";

export { CatalogSearch };

export default function SearchBox({ onSearch, initialQuery = "", ...props }) {
  // Si se pasan propiedades completas de catálogo, delegar al nuevo CatalogSearch
  if (props.products || props.categories || props.allKnownBrands) {
    return <CatalogSearch onSearchChange={onSearch} searchQuery={initialQuery} {...props} />;
  }

  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (onSearch) onSearch(query);
    }, 300);

    return () => clearTimeout(timer);
  }, [query, onSearch]);

  return (
    <div className="relative w-full max-w-md">
      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-zinc-400">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="BUSCAR PRENDA, MARCA O DROP..."
        className="block w-full rounded-sm border-zinc-200 dark:border-[#1F2937] pl-9 pr-3 py-2 border text-xs font-mono uppercase tracking-wider focus:border-[#FF5E00] focus:outline-none focus:ring-1 focus:ring-[#FF5E00] bg-white dark:bg-[#0A1128] text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors"
      />
    </div>
  );
}
