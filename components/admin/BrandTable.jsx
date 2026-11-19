"use client";

import React, { useState, useEffect, useRef } from "react";
import EmptyState from "@/components/shared/EmptyState";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import BrandLogo from "@/components/brand/BrandLogos";
import { getBrandHeroImage } from "@/services/brandBackgrounds";
import { 
  Image as ImageIcon, 
  Edit2, 
  Trash2, 
  GripVertical, 
  ChevronUp, 
  ChevronDown, 
  Check, 
  Loader2,
  Sparkles,
  Scissors,
  Layers,
  Flame
} from "lucide-react";

export default function BrandTable({
  brands = [],
  onEdit,
  onDelete,
  onReorder,
  onToggleActive,
  isReordering = false,
}) {
  const [localBrands, setLocalBrands] = useState(brands);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [hasChanged, setHasChanged] = useState(false);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (draggedIndex === null) {
      setLocalBrands(brands);
    }
  }, [brands, draggedIndex]);

  if (!brands || brands.length === 0) {
    return <EmptyState title="No hay marcas registradas" description="Añade la primera marca para el catálogo y el carrusel." />;
  }

  const handleDynamicMove = (fromIndex, toIndex) => {
    if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
    if (fromIndex < 0 || fromIndex >= localBrands.length) return;
    if (toIndex < 0 || toIndex >= localBrands.length) return;

    const next = [...localBrands];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    const reindexed = next.map((brand, idx) => ({ ...brand, order: idx }));
    setLocalBrands(reindexed);
    setDraggedIndex(toIndex);
    setDragOverIndex(toIndex);
    setHasChanged(true);

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (e) {}
    }
  };

  const handleDragEnd = () => {
    isDraggingRef.current = false;
    setDraggedIndex(null);
    setDragOverIndex(null);
    if (hasChanged && onReorder) {
      setHasChanged(false);
      onReorder(localBrands);
    }
  };

  const handleMoveStep = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= localBrands.length) return;

    const next = [...localBrands];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);

    const reindexed = next.map((brand, idx) => ({ ...brand, order: idx }));
    setLocalBrands(reindexed);
    if (onReorder) {
      onReorder(reindexed);
    }
  };

  const buildBrandInfoItems = (brand, isCustom, bgImg) => [
    { label: "Slug", value: `/${brand.slug || ""}`, mono: true },
    { label: "Categoría", value: brand.category || "Líderes Mundiales" },
    { label: "Tipo", value: isCustom ? "Bajo Pedido" : "Genérica" },
    ...(brand.founded ? [{ label: "Fundación", value: `EST. ${brand.founded}`, mono: true }] : []),
    {
      label: "Colores",
      node: (
        <span className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-700">
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded-full border border-slate-300" style={{ backgroundColor: brand.carouselColor || "#9ca3af" }} />
            {brand.carouselColor || "#9ca3af"}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded-full border border-slate-300" style={{ backgroundColor: brand.glowColor || "#FF5E00" }} />
            {brand.glowColor || "#FF5E00"}
          </span>
        </span>
      ),
    },
    ...(bgImg ? [{ label: "Fondo editorial", value: "Configurado", tone: "ok" }] : [{ label: "Fondo editorial", value: "Sin imagen" }]),
    ...(brand.tagline || brand.description ? [{ label: "Descripción", value: brand.tagline || brand.description }] : []),
  ];

  return (
    <div className="space-y-4">
      {isReordering && (
        <div className="flex items-center justify-end text-xs font-semibold text-[#FF5E00]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-orange-500/25 shadow-2xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Guardando orden...</span>
          </span>
        </div>
      )}

      {/* VISTA MÓVIL (block md:hidden): Tarjetas táctiles */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {localBrands.map((brand, index) => {
          const isCustom = brand.orderType === 'custom' || brand.isCustomOnly;
          const bgImg = brand.heroImage || '';

          return (
            <div
              key={brand.id || brand.slug}
              className="liquid-glass-bezel"
            >
              <div className="liquid-glass-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Vista previa Logo Carrusel */}
                    <div 
                      className="w-12 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center p-1.5 shrink-0 relative overflow-hidden"
                      style={{
                        boxShadow: `0 0 12px ${brand.glowColor || '#FF5E00'}30`
                      }}
                    >
                      <BrandLogo 
                        slug={brand.slug} 
                        name={brand.name}
                        logoCarrusel={brand.logoCarrusel}
                        className="max-h-full max-w-full object-contain"
                        colorMode="currentColor"
                        color={brand.carouselColor || (brand.slug === 'noxa' ? '#FF5E00' : '#9ca3af')}
                        style={{ color: brand.carouselColor || (brand.slug === 'noxa' ? '#FF5E00' : '#9ca3af') }}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{brand.name}</h3>
                        <AdminInfoButton
                          size="xs"
                          title={brand.name}
                          subtitle={`Posición #${index + 1} en carrusel`}
                          items={buildBrandInfoItems(brand, isCustom, bgImg)}
                          align="left"
                          ariaLabel={`Información de ${brand.name}`}
                        />
                      </div>

                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleActive?.(brand);
                          }}
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition cursor-pointer hover:opacity-80 ${
                            brand.active !== false ? "text-slate-900" : "text-slate-400"
                          }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${brand.active !== false ? "bg-emerald-600" : "bg-slate-400"}`} />
                          {brand.active !== false ? "Activa" : "Oculta"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Micro flechas de orden */}
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveStep(index, -1)}
                      className="p-1 rounded-md bg-white/75 border border-white/90 hover:bg-white text-slate-700 disabled:opacity-30 transition"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === localBrands.length - 1}
                      onClick={() => handleMoveStep(index, 1)}
                      className="p-1 rounded-md bg-white/75 border border-white/90 hover:bg-white text-slate-700 disabled:opacity-30 transition"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Botones de acción */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/40">
                  <button
                    type="button"
                    onClick={() => onEdit(brand)}
                    className="flex-1 py-1.5 bg-slate-900/95 hover:bg-slate-800 text-white rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-[0_4px_12px_rgba(15,23,42,0.2)] cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(brand.id)}
                    className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 border border-rose-500/25 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* VISTA ESCRITORIO (hidden md:block): Tabla simplificada con DND */}
      <div className="hidden md:block liquid-glass-bezel">
        <div className="liquid-glass-panel overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/50">
            <thead className="bg-white/45 backdrop-blur-md">
              <tr>
                <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-20">
                  Orden
                </th>
                <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-24">
                  Logo
                </th>
                <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">
                  Marca
                </th>
                <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-28">
                  Estado
                </th>
                <th className="px-4 py-3.5 text-right text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-40">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/40 bg-transparent">
              {localBrands.map((brand, index) => {
                const isDraggingThis = draggedIndex === index;
                const isCustom = brand.orderType === 'custom' || brand.isCustomOnly;
                const bgImg = brand.heroImage || '';

                return (
                  <tr
                    key={brand.id || brand.slug}
                    draggable={true}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(index));
                      e.dataTransfer.effectAllowed = "move";
                      setDraggedIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverIndex !== index) {
                        setDragOverIndex(index);
                        handleDynamicMove(draggedIndex, index);
                      }
                    }}
                    onDragEnd={handleDragEnd}
                    className={`transition-colors duration-150 ${
                      isDraggingThis
                        ? "bg-orange-50/80 opacity-60"
                        : "hover:bg-white/55"
                    }`}
                  >
                    {/* Columna 1: Reordenar */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <div 
                          className="p-1 hover:text-slate-900 cursor-grab active:cursor-grabbing transition" 
                          title="Arrastra para cambiar el orden"
                        >
                          <GripVertical className="w-4 h-4" />
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-600">
                          #{index + 1}
                        </span>
                      </div>
                    </td>

                    {/* Columna 2: Logotipo Carrusel */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div 
                        className="w-14 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center p-1.5 transition-all"
                        style={{
                          boxShadow: `0 0 10px ${brand.glowColor || '#FF5E00'}30`
                        }}
                      >
                        <BrandLogo 
                          slug={brand.slug} 
                          name={brand.name}
                          logoCarrusel={brand.logoCarrusel}
                          className="max-h-full max-w-full object-contain"
                          colorMode="currentColor"
                          color={brand.carouselColor || (brand.slug === 'noxa' ? '#FF5E00' : '#9ca3af')}
                          style={{ color: brand.carouselColor || (brand.slug === 'noxa' ? '#FF5E00' : '#9ca3af') }}
                        />
                      </div>
                    </td>

                    {/* Columna 3: Nombre */}
                    <td className="px-4 py-3">
                      <span className="text-sm font-bold text-slate-900">{brand.name}</span>
                    </td>

                    {/* Columna 4: Estado */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleActive?.(brand);
                        }}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer hover:opacity-80 ${
                          brand.active !== false ? "text-slate-900" : "text-slate-400"
                        }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${brand.active !== false ? "bg-emerald-600" : "bg-slate-400"}`} />
                        {brand.active !== false ? "Activa" : "Oculta"}
                      </button>
                    </td>

                    {/* Columna 5: Acciones */}
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-3">
                        <AdminInfoButton
                          size="xs"
                          title={brand.name}
                          subtitle={`Posición #${index + 1} en carrusel`}
                          items={buildBrandInfoItems(brand, isCustom, bgImg)}
                          align="right"
                          ariaLabel={`Detalles editoriales de ${brand.name}`}
                        />
                        <button
                          type="button"
                          onClick={() => onEdit(brand)}
                          className="p-1.5 text-slate-500 hover:text-slate-950 transition-colors cursor-pointer"
                          title="Editar marca"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(brand.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                          title="Eliminar marca"
                        >
                          <Trash2 className="w-4 h-4" />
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
    </div>
  );
}
