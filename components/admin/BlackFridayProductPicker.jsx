"use client";

import React, { useMemo, useState } from "react";
import { Search, Plus, Check, X, ChevronUp, ChevronDown, ShoppingBag, RotateCcw } from "lucide-react";
import { useCurrency } from "@/contexts/CurrencyContext";

function resolveThumb(product) {
  const src = product?.image || product?.images?.[0] || "";
  return typeof src === "string" ? src.trim() : "";
}

function getPositiveCents(val) {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Selector de productos de catálogo para la sección Black Friday.
 * Lee exclusivamente productos reales de sharedData.allProducts y formatea
 * los importes desde céntimos a euros mediante useCurrency().formatCurrency.
 */
export default function BlackFridayProductPicker({
  allProducts = [],
  isLoadingProducts = false,
  selectedProductIds = [],
  onChange = () => {},
}) {
  const { formatCurrency } = useCurrency();
  const [query, setQuery] = useState("");

  const activeCatalog = useMemo(() => {
    const list = Array.isArray(allProducts) ? allProducts : [];
    return list.filter((p) => p && p.active !== false && (p.id || p.sku || p.slug));
  }, [allProducts]);

  const normalizedIds = useMemo(
    () => (Array.isArray(selectedProductIds) ? selectedProductIds.filter(Boolean) : []),
    [selectedProductIds]
  );

  const productByKey = useMemo(() => {
    const map = new Map();
    for (const p of activeCatalog) {
      if (p.id) map.set(String(p.id), p);
      if (p.sku) map.set(String(p.sku), p);
      if (p.slug) map.set(String(p.slug), p);
    }
    return map;
  }, [activeCatalog]);

  const resolvedSelectedProducts = useMemo(() => {
    return normalizedIds
      .map((id) => ({
        key: String(id),
        product: productByKey.get(String(id)) || null,
      }))
      .filter((entry) => entry.product !== null);
  }, [normalizedIds, productByKey]);

  const selectedSet = useMemo(() => {
    const set = new Set(normalizedIds.map(String));
    for (const entry of resolvedSelectedProducts) {
      if (entry.product?.id) set.add(String(entry.product.id));
    }
    return set;
  }, [normalizedIds, resolvedSelectedProducts]);

  const filteredCatalog = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return activeCatalog;
    return activeCatalog.filter((p) => {
      const haystack = `${p.name || ""} ${p.brand || ""} ${p.sku || ""} ${p.slug || ""}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [activeCatalog, query]);

  const handleToggleProduct = (product) => {
    const targetId = String(product.id || product.sku || product.slug);
    const matchesProduct = (id) =>
      String(id) === String(product.id) ||
      (product.sku && String(id) === String(product.sku)) ||
      (product.slug && String(id) === String(product.slug));

    const alreadySelected = normalizedIds.some(matchesProduct);
    if (alreadySelected) {
      onChange(normalizedIds.filter((id) => !matchesProduct(id)));
    } else {
      onChange([...normalizedIds, targetId]);
    }
  };

  const handleMove = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= normalizedIds.length) return;
    const next = [...normalizedIds];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  };

  return (
    <div className="p-3.5 bg-white rounded-xl border border-gray-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShoppingBag className="w-3.5 h-3.5 text-gray-800 shrink-0" />
          <span className="text-xs font-bold text-gray-900 truncate">
            Productos en Black Friday
          </span>
        </div>
        <span
          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border shrink-0 ${
            resolvedSelectedProducts.length > 0
              ? "bg-neutral-900 text-white border-neutral-900"
              : "bg-gray-100 text-gray-600 border-gray-200"
          }`}
        >
          {resolvedSelectedProducts.length > 0
            ? `${resolvedSelectedProducts.length} elegidos`
            : "Auto (Top 3)"}
        </span>
      </div>

      <p className="text-[11px] text-gray-500 leading-relaxed">
        Elige exactamente qué productos reales del catálogo se muestran en la sección. Si no seleccionas ninguno, se mostrarán automáticamente los 3 primeros destacados o en oferta.
      </p>

      {/* Productos ya seleccionados (con ordenación y precio real en céntimos -> euros) */}
      {normalizedIds.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500 font-semibold">
              Orden visible ({resolvedSelectedProducts.length})
            </span>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[10px] font-semibold text-gray-500 hover:text-black flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Volver a automático</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
            {normalizedIds.map((pid, idx) => {
              const p = productByKey.get(String(pid));
              if (!p) return null;
              const thumb = resolveThumb(p);
              const priceCents = getPositiveCents(p.price);
              const compareCents = getPositiveCents(p.originalPrice ?? p.compareAtPrice);
              const hasDiscount = priceCents && compareCents && compareCents > priceCents;

              return (
                <div
                  key={`${pid}-${idx}`}
                  className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 border border-gray-200"
                >
                  <span className="text-[10px] font-mono font-bold text-gray-400 w-4 text-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="w-8 h-8 rounded bg-white border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt={p.name || ""} className="w-full h-full object-cover" />
                    ) : (
                      <ShoppingBag className="w-3.5 h-3.5 text-gray-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-gray-900 truncate">{p.name}</p>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-gray-600">
                      {priceCents !== null && (
                        <span className="font-bold text-gray-900">{formatCurrency(priceCents)}</span>
                      )}
                      {hasDiscount && (
                        <span className="line-through text-gray-400">{formatCurrency(compareCents)}</span>
                      )}
                      {p.sku && <span className="text-gray-400 truncate">· {p.sku}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      title="Subir posición"
                      className="p-1 rounded hover:bg-gray-200 text-gray-500 disabled:opacity-25"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === normalizedIds.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      title="Bajar posición"
                      className="p-1 rounded hover:bg-gray-200 text-gray-500 disabled:opacity-25"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleProduct(p)}
                      title="Quitar de Black Friday"
                      className="p-1 rounded hover:bg-red-50 text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Buscador de catálogo */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre, marca o SKU..."
          className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:bg-white focus:border-black focus:outline-none"
        />
      </div>

      {/* Listado seleccionable */}
      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
        {isLoadingProducts ? (
          <div className="p-3 text-center text-[11px] text-gray-400 font-mono">
            Cargando catálogo...
          </div>
        ) : filteredCatalog.length === 0 ? (
          <div className="p-3 text-center text-[11px] text-gray-400">
            No se encontraron productos activos.
          </div>
        ) : (
          filteredCatalog.map((p) => {
            const pid = String(p.id || p.sku || p.slug);
            const isSelected =
              selectedSet.has(pid) ||
              (p.id && selectedSet.has(String(p.id))) ||
              (p.sku && selectedSet.has(String(p.sku))) ||
              (p.slug && selectedSet.has(String(p.slug)));
            const thumb = resolveThumb(p);
            const priceCents = getPositiveCents(p.price);
            const compareCents = getPositiveCents(p.originalPrice ?? p.compareAtPrice);
            const hasDiscount = priceCents && compareCents && compareCents > priceCents;

            return (
              <button
                key={pid}
                type="button"
                onClick={() => handleToggleProduct(p)}
                className={`w-full text-left flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                  isSelected
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white hover:bg-gray-50 text-gray-900 border-gray-200"
                }`}
              >
                <div className={`w-8 h-8 rounded overflow-hidden shrink-0 flex items-center justify-center ${
                  isSelected ? "bg-white/10" : "bg-gray-100"
                }`}>
                  {thumb ? (
                    <img src={thumb} alt={p.name || ""} className="w-full h-full object-cover" />
                  ) : (
                    <ShoppingBag className={`w-3.5 h-3.5 ${isSelected ? "text-white/50" : "text-gray-400"}`} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold truncate">{p.name}</p>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono">
                    {priceCents !== null && (
                      <span className={`font-bold ${isSelected ? "text-white" : "text-gray-900"}`}>
                        {formatCurrency(priceCents)}
                      </span>
                    )}
                    {hasDiscount && (
                      <span className={`line-through ${isSelected ? "text-neutral-400" : "text-gray-400"}`}>
                        {formatCurrency(compareCents)}
                      </span>
                    )}
                    {p.sku && (
                      <span className={`truncate ${isSelected ? "text-neutral-400" : "text-gray-400"}`}>
                        · {p.sku}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                    isSelected
                      ? "bg-[#FF5E00] border-[#FF5E00] text-white"
                      : "bg-gray-50 border-gray-200 text-gray-500"
                  }`}
                >
                  {isSelected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
