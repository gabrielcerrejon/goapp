"use client";
import { useState, useEffect } from "react";
import EmptyState from "@/components/shared/EmptyState";
import Link from "next/link";
import { Star, Tag, ChevronDown } from "lucide-react";
import AdminInfoButton from "@/components/admin/AdminInfoButton";

export const BADGE_OPTIONS = [
  { id: 'oferta', label: 'Oferta', desc: 'Promoción o descuento' },
  { id: 'novedad', label: 'Novedad', desc: 'Recién llegado a tienda' },
  { id: 'edicion_limitada', label: 'Edición Limitada', desc: 'Unidades muy reducidas' },
  { id: 'exclusivo', label: 'Exclusivo', desc: 'Colección VIP' },
  { id: 'bestseller', label: 'Bestseller', desc: 'Más vendido' },
];

export function getBadgeStyle(badge) {
  const norm = String(badge || '').toLowerCase().trim();
  if (norm === 'oferta') {
    return {
      classes: 'bg-rose-50/40 hover:bg-rose-50/70 text-rose-700 border-black/[0.08] backdrop-blur-md',
      dot: 'bg-rose-500',
      icon: ''
    };
  }
  if (norm === 'novedad' || norm === 'nuevo') {
    return {
      classes: 'bg-blue-50/40 hover:bg-blue-50/70 text-blue-700 border-black/[0.08] backdrop-blur-md',
      dot: 'bg-blue-500',
      icon: ''
    };
  }
  if (norm.includes('limitada') || norm === 'edicion limitada' || norm === 'edición limitada') {
    return {
      classes: 'bg-purple-50/40 hover:bg-purple-50/70 text-purple-700 border-black/[0.08] backdrop-blur-md',
      dot: 'bg-purple-500',
      icon: ''
    };
  }
  if (norm === 'exclusivo') {
    return {
      classes: 'bg-amber-50/40 hover:bg-amber-50/70 text-amber-800 border-black/[0.08] backdrop-blur-md',
      dot: 'bg-amber-500',
      icon: ''
    };
  }
  if (norm === 'bestseller' || norm === 'top') {
    return {
      classes: 'bg-emerald-50/40 hover:bg-emerald-50/70 text-emerald-800 border-black/[0.08] backdrop-blur-md',
      dot: 'bg-emerald-500',
      icon: ''
    };
  }
  return {
    classes: 'bg-neutral-900 hover:bg-neutral-800 text-white border-neutral-900',
    dot: 'bg-slate-400',
    icon: ''
  };
}

export function ProductBadgeControl({ product, onUpdateBadge }) {
  const currentBadge = String(product.badge || '').trim();
  const hasBadge = Boolean(currentBadge);
  const badgeInfo = hasBadge ? getBadgeStyle(currentBadge) : null;

  const handleToggle = (e) => {
    e.stopPropagation();
    if (!onUpdateBadge) return;
    if (hasBadge) {
      onUpdateBadge(product, '');
    } else {
      onUpdateBadge(product, 'Oferta');
    }
  };

  const handleSelectChange = (e) => {
    e.stopPropagation();
    if (!onUpdateBadge) return;
    onUpdateBadge(product, e.target.value);
  };

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap" data-badge-menu={product.id}>
      {/* Botón de Etiqueta (Pulsar para activar / desactivar) */}
      <button
        type="button"
        onClick={handleToggle}
        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer border ${
          hasBadge
            ? badgeInfo.classes
            : 'bg-white/50 hover:bg-white/80 text-slate-400 hover:text-slate-800 border-black/[0.08]'
        }`}
        title={hasBadge ? `Etiqueta "${currentBadge}" activa. Clic para desactivar` : 'Sin etiqueta. Clic para activar'}
      >
        <Tag className="w-3 h-3" />
        <span>{hasBadge ? currentBadge : 'Etiqueta'}</span>
        <span className="text-[9px] font-mono uppercase opacity-70">
          {hasBadge ? 'Sí' : 'No'}
        </span>
      </button>

      {/* Selector para elegir qué etiqueta */}
      <div className="relative inline-flex items-center">
        <select
          value={hasBadge ? currentBadge : ''}
          onChange={handleSelectChange}
          onClick={(e) => e.stopPropagation()}
          className="text-[11px] font-medium text-slate-700 bg-white/55 hover:bg-white/90 border border-black/[0.08] rounded-md pl-2 pr-5 py-0.5 focus:outline-none focus:border-slate-900 transition cursor-pointer appearance-none"
          title="Elegir tipo de etiqueta"
        >
          <option value="">-- Sin etiqueta --</option>
          {BADGE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.label}>
              {opt.label}
            </option>
          ))}
          {!BADGE_OPTIONS.some(o => o.label.toLowerCase() === currentBadge.toLowerCase()) && currentBadge && (
            <option value={currentBadge}>
              {currentBadge}
            </option>
          )}
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 pointer-events-none" />
      </div>
    </div>
  );
}

export const ProductBadgeButton = ProductBadgeControl;

export default function ProductTable({
  products,
  onEdit,
  onDelete,
  onSync,
  onToggleActive,
  onToggleFeatured,
  onUpdateBadge,
}) {
  if (!products || products.length === 0) return <EmptyState title="No Products" />;

  return (
    <div className="w-full">
      {/* VISTA MÓVIL (md:hidden): Tarjetas limpias, accesibles y táctiles sin desbordamiento */}
      <div className="md:hidden divide-y divide-slate-200/50 bg-transparent">
        {products.map((product) => {
          const formattedPrice = product.price !== undefined ? `${(product.price / 100).toFixed(2)} €` : 'N/A';
          const categoryLabel = product.category || product.categoryId || 'General';
          const isStripeSynced = product.stripeSyncedInActiveAccount !== undefined ? Boolean(product.stripeSyncedInActiveAccount) : Boolean(product.stripeProductId && product.stripePriceId && product.stripeAccountFingerprint);
          const isSendcloudSynced = Boolean(product.sendcloudSynced === true || product.sendcloudProductId);
          const isFeatured = Boolean(product.featured === true || product.featured === 'true' || product.featured === 1);

          return (
            <div key={product.id} className="p-4 space-y-3 hover:bg-white/40 transition-colors">
              <div className="flex items-start gap-3">
                <div className="h-14 w-14 bg-slate-100 rounded-2xl overflow-hidden border border-white/80 shadow-2xs flex-shrink-0">
                  {product.images?.[0] ? (
                    <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[10px] text-slate-400">Sin foto</div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{product.name}</h3>
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                      {/* Botón de Estado Activo / Inactivo */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onToggleActive) onToggleActive(product);
                        }}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 hover:text-slate-950 transition cursor-pointer"
                        title={product.active !== false ? 'Producto activo en tienda. Clic para desactivar' : 'Producto inactivo. Clic para activar'}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${product.active !== false ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                        <span>{product.active !== false ? 'Activo' : 'Inactivo'}</span>
                      </button>
                      {onToggleFeatured && (
                        <button
                          type="button"
                          onClick={() => onToggleFeatured(product)}
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
                            isFeatured ? 'text-slate-950' : 'text-slate-400 hover:text-slate-800'
                          }`}
                          title={isFeatured ? 'Clic para quitar de destacados' : 'Clic para destacar prenda'}
                        >
                          <Star className={`w-3 h-3 ${isFeatured ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} />
                          <span>{isFeatured ? 'Destacado' : 'Destacar'}</span>
                        </button>
                      )}
                      <ProductBadgeControl
                        product={product}
                        onUpdateBadge={onUpdateBadge}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="text-sm font-extrabold text-slate-900">{formattedPrice}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500 text-[11px] font-medium truncate max-w-[120px]">
                      {categoryLabel}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className={`text-xs font-semibold ${Number(product.stock) > 0 ? 'text-slate-800' : 'text-rose-600'}`}>
                      {product.stock ?? 0} uds
                    </span>
                  </div>
                </div>
              </div>

              {/* Botones de acción táctiles y simplificados */}
              <div className="flex items-center gap-4 pt-2 border-t border-black/[0.06] flex-wrap">
                <Link 
                  href={`/admin/products/${product.id}`} 
                  className="corux-nav-link py-1 text-slate-900 text-xs font-bold transition"
                >
                  <span>Editar Prenda</span>
                </Link>
                <button 
                  type="button"
                  onClick={() => onDelete(product.id)} 
                  className="corux-nav-link py-1 text-rose-600 hover:text-rose-800 text-xs font-semibold transition cursor-pointer"
                >
                  <span>Eliminar</span>
                </button>
                <AdminInfoButton
                  title={product.name}
                  subtitle="Ficha técnica e integraciones"
                  statusTone={isStripeSynced && isSendcloudSynced ? "ok" : "warn"}
                  size="sm"
                  items={[
                    { label: "SKU / Slug", value: product.sku || product.slug || "—", mono: true },
                    {
                      label: "Stripe",
                      value: isStripeSynced ? "Stripe OK" : "Sin Stripe",
                      tone: isStripeSynced ? "ok" : "warn",
                    },
                    ...(product.stripeProductId
                      ? [{ label: "ID Producto Stripe", value: product.stripeProductId, mono: true }]
                      : []),
                    {
                      label: "Sendcloud",
                      value: isSendcloudSynced ? "Sendcloud OK" : "Sin Sendcloud",
                      tone: isSendcloudSynced ? "ok" : "warn",
                    },
                    ...(product.sendcloudSku || product.sku
                      ? [{ label: "SKU Logístico", value: product.sendcloudSku || product.sku, mono: true }]
                      : []),
                  ]}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* VISTA ESCRITORIO (hidden md:block): Tabla con columna de Acciones fija (sticky) para nunca ocultarse */}
      <div className="hidden md:block overflow-x-auto bg-transparent min-h-[300px]">
        <table className="min-w-full divide-y divide-slate-200/50">
          <thead className="bg-white/50 backdrop-blur-md">
            <tr>
              <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-16">Foto</th>
              <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[180px]">Nombre</th>
              <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Categoría</th>
              <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Precio</th>
              <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Stock</th>
              <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider min-w-[260px]">Estado y Etiqueta</th>
              <th className="sticky right-0 z-20 bg-white/80 backdrop-blur-xl px-4 py-3.5 text-right text-[11px] font-bold text-slate-500 uppercase tracking-wider border-l border-white/80 shadow-[-6px_0_12px_-4px_rgba(15,23,42,0.05)] min-w-[230px]">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/40 bg-transparent">
            {products.map((product) => {
              const formattedPrice = product.price !== undefined ? `${(product.price / 100).toFixed(2)} €` : 'N/A';
              const categoryLabel = product.category || product.categoryId || 'General';
              const isStripeSynced = product.stripeSyncedInActiveAccount !== undefined ? Boolean(product.stripeSyncedInActiveAccount) : Boolean(product.stripeProductId && product.stripePriceId && product.stripeAccountFingerprint);
              const isSendcloudSynced = Boolean(product.sendcloudSynced === true || product.sendcloudProductId);
              const isFeatured = Boolean(product.featured === true || product.featured === 'true' || product.featured === 1);

              return (
                <tr key={product.id} className="group hover:bg-white/55 transition-colors">
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="h-12 w-12 bg-slate-100 rounded-xl overflow-hidden border border-white/85 shadow-2xs flex-shrink-0">
                      {product.images?.[0] ? (
                        <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-xs text-slate-400">Sin foto</div>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="text-sm font-bold text-slate-900 max-w-[220px] truncate" title={product.name}>{product.name}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">
                    <span className="text-xs font-medium text-slate-600">
                      {categoryLabel}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-slate-900 tabular-nums">
                    {formattedPrice}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm tabular-nums">
                    <span className={`font-semibold ${Number(product.stock) > 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                      {product.stock ?? 0} uds
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm">
                    <div className="flex flex-col gap-2 items-start">
                      <div className="flex items-center gap-3 flex-wrap">
                        {/* Botón de Estado Activo / Inactivo */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onToggleActive) onToggleActive(product);
                          }}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
                            product.active !== false ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700'
                          }`}
                          title={product.active !== false ? 'Producto activo en tienda. Clic para desactivar' : 'Producto inactivo. Clic para activar'}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${product.active !== false ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                          <span>{product.active !== false ? 'Activo' : 'Inactivo'}</span>
                        </button>

                        {/* Botón de Destacado */}
                        {onToggleFeatured && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFeatured(product);
                            }}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
                              isFeatured
                                ? 'text-slate-950'
                                : 'text-slate-400 hover:text-slate-800'
                            }`}
                            title={isFeatured ? 'Clic para quitar de destacados' : 'Clic para destacar prenda'}
                          >
                            <Star className={`w-3 h-3 ${isFeatured ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} />
                            <span>{isFeatured ? 'Destacado' : 'Destacar'}</span>
                          </button>
                        )}
                      </div>

                      {/* Botón de Etiqueta + Selector de Etiqueta */}
                      <ProductBadgeControl
                        product={product}
                        onUpdateBadge={onUpdateBadge}
                      />
                    </div>
                  </td>
                  <td className="sticky right-0 z-10 bg-white/75 backdrop-blur-xl group-hover:bg-white/90 whitespace-nowrap px-4 py-3 text-right text-sm font-medium border-l border-black/[0.06] shadow-[-6px_0_12px_-4px_rgba(15,23,42,0.04)]">
                    <div className="inline-flex items-center justify-end gap-3">
                      <AdminInfoButton
                        title={product.name}
                        subtitle="Datos técnicos e integraciones"
                        statusTone={isStripeSynced && isSendcloudSynced ? "ok" : "warn"}
                        size="xs"
                        items={[
                          { label: "SKU / Slug", value: product.sku || product.slug || "—", mono: true },
                          {
                            label: "Stripe",
                            value: isStripeSynced ? "Stripe OK" : "Sin Stripe",
                            tone: isStripeSynced ? "ok" : "warn",
                          },
                          ...(product.stripeProductId
                            ? [{ label: "ID Producto Stripe", value: product.stripeProductId, mono: true }]
                            : []),
                          {
                            label: "Sendcloud",
                            value: isSendcloudSynced ? "Sendcloud OK" : "Sin Sendcloud",
                            tone: isSendcloudSynced ? "ok" : "warn",
                          },
                          ...(product.sendcloudSku || product.sku
                            ? [{ label: "SKU Logístico", value: product.sendcloudSku || product.sku, mono: true }]
                            : []),
                        ]}
                      />
                      <Link 
                        href={`/admin/products/${product.id}`} 
                        className="corux-nav-link inline-flex items-center py-0.5 text-slate-900 text-xs font-semibold transition corux-tactile"
                      >
                        Editar
                      </Link>
                      <button 
                        type="button"
                        onClick={() => onDelete(product.id)} 
                        className="corux-nav-link inline-flex items-center py-0.5 text-rose-600 hover:text-rose-800 text-xs font-semibold transition cursor-pointer corux-tactile"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
