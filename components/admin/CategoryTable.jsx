"use client";

import React, { useState, useEffect, useRef } from "react";
import EmptyState from "@/components/shared/EmptyState";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import { 
  Image as ImageIcon, 
  Edit2, 
  Trash2, 
  GripVertical, 
  ChevronUp, 
  ChevronDown, 
  ArrowUpDown, 
  Check, 
  Loader2 
} from "lucide-react";

export default function CategoryTable({
  categories = [],
  onEdit,
  onDelete,
  onReorder,
  isReordering = false,
}) {
  const [localCategories, setLocalCategories] = useState(categories);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [hasChanged, setHasChanged] = useState(false);
  const isDraggingRef = useRef(false);

  // Mantener sincronizado el estado local cuando llegan nuevas categorías desde el servidor
  useEffect(() => {
    if (draggedIndex === null) {
      setLocalCategories(categories);
    }
  }, [categories, draggedIndex]);

  if (!categories || categories.length === 0) {
    return <EmptyState title="No hay categorías creadas" />;
  }

  // Reordenación dinámica en tiempo real (mientras se arrastra)
  const handleDynamicMove = (fromIndex, toIndex) => {
    if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
    if (fromIndex < 0 || fromIndex >= localCategories.length) return;
    if (toIndex < 0 || toIndex >= localCategories.length) return;

    const next = [...localCategories];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    // Reasignar los órdenes 0, 1, 2, ...
    const reindexed = next.map((cat, idx) => ({ ...cat, order: idx }));
    setLocalCategories(reindexed);
    setDraggedIndex(toIndex);
    setDragOverIndex(toIndex);
    setHasChanged(true);

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (e) {}
    }
  };

  // Finalizar arrastre y persistir el orden en Firebase
  const handleDragEnd = () => {
    isDraggingRef.current = false;
    setDraggedIndex(null);
    setDragOverIndex(null);
    if (hasChanged && onReorder) {
      setHasChanged(false);
      onReorder(localCategories);
    }
  };

  // Controladores táctiles para móvil
  const handleTouchStart = (e, index) => {
    isDraggingRef.current = true;
    setDraggedIndex(index);
    setDragOverIndex(index);
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(12);
      } catch (e) {}
    }
  };

  const handleTouchMove = (e) => {
    if (draggedIndex === null) return;
    const touch = e.touches[0];
    if (!touch) return;

    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const cardEl = el?.closest("[data-category-index]");
    if (cardEl) {
      const targetIndex = parseInt(cardEl.getAttribute("data-category-index"), 10);
      if (!isNaN(targetIndex) && targetIndex !== draggedIndex) {
        handleDynamicMove(draggedIndex, targetIndex);
      }
    }
  };

  const handleTouchEnd = () => {
    handleDragEnd();
  };

  // Movimiento mediante flechas arriba/abajo (1 paso)
  const handleMoveStep = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= localCategories.length) return;

    const next = [...localCategories];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);

    const reindexed = next.map((cat, idx) => ({ ...cat, order: idx }));
    setLocalCategories(reindexed);
    if (onReorder) {
      onReorder(reindexed);
    }
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (e) {}
    }
  };

  return (
    <div className="w-full space-y-3">
      {isReordering && (
        <div className="flex justify-end">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50/15 px-2.5 py-0.5 rounded-full border border-amber-500/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Guardando orden...</span>
          </span>
        </div>
      )}

      {/* VISTA MÓVIL (md:hidden): Tarjetas táctiles con arrastrar y soltar fluido */}
      <div className="md:hidden space-y-2.5">
        {localCategories.map((cat, index) => {
          const isDraggingThis = draggedIndex === index;
          return (
            <div
              key={cat.id}
              data-category-index={index}
              className={`liquid-glass-bezel transition-all duration-200 overflow-hidden ${
                isDraggingThis
                  ? "ring-2 ring-slate-900/15 shadow-lg scale-[1.02] z-20"
                  : ""
              }`}
            >
              <div className="liquid-glass-panel p-3.5 space-y-2.5">
                <div className="flex items-center gap-2.5">
                  {/* Tirador táctil móvil para agarrar y mover dinámicamente */}
                  <div
                    onTouchStart={(e) => handleTouchStart(e, index)}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    className="flex flex-col items-center justify-center p-2 rounded-xl bg-white/75 border border-white/90 touch-none cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-900 hover:bg-white transition shrink-0 select-none shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
                    title="Arrastra para mover la posición de la categoría"
                  >
                    <GripVertical className="w-4 h-4 stroke-[2.2]" />
                  </div>

                  {/* Badge de Posición 0, 1, 2... */}
                  <div className="flex flex-col items-center shrink-0">
                    <span className="inline-flex items-center justify-center min-w-[28px] h-6 px-1.5 rounded-lg bg-slate-900/95 text-white font-mono text-xs font-bold shadow-[0_2px_6px_rgba(15,23,42,0.2)]">
                      #{index}
                    </span>
                  </div>

                  {/* Miniatura de Imagen */}
                  <div
                    onClick={() => onEdit(cat)}
                    className="h-12 w-12 rounded-xl bg-white/70 border border-white/90 overflow-hidden shrink-0 shadow-[0_2px_8px_rgba(15,23,42,0.06)] cursor-pointer"
                  >
                    {cat.image ? (
                      <img src={cat.image} alt={cat.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-5 h-5 stroke-[1.5]" />
                      </div>
                    )}
                  </div>

                  {/* Datos principales */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 truncate">{cat.name}</h3>
                        <AdminInfoButton
                          size="xs"
                          title={cat.name}
                          statusTone={cat.active ? "ok" : "neutral"}
                          items={[
                            { label: "Slug", value: `/${cat.slug || ""}`, mono: true },
                            { label: "Posición", value: `#${index}`, mono: true },
                            ...(cat.description ? [{ label: "Descripción", value: cat.description }] : []),
                          ]}
                          align="left"
                          ariaLabel={`Información de categoría ${cat.name}`}
                        />
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 ${
                          cat.active ? "text-slate-900" : "text-slate-400"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${cat.active ? "bg-emerald-600" : "bg-slate-400"}`} />
                        {cat.active ? "Activa" : "Oculta"}
                      </span>
                    </div>
                  </div>

                  {/* Flechas de micro-ajuste arriba/abajo */}
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveStep(index, -1)}
                      className="p-1 rounded-md bg-white/75 border border-white/90 hover:bg-white text-slate-700 disabled:opacity-30 disabled:pointer-events-none transition"
                      title="Mover arriba"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === localCategories.length - 1}
                      onClick={() => handleMoveStep(index, 1)}
                      className="p-1 rounded-md bg-white/75 border border-white/90 hover:bg-white text-slate-700 disabled:opacity-30 disabled:pointer-events-none transition"
                      title="Mover abajo"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Acciones de edición */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/40">
                  <button
                    onClick={() => onEdit(cat)}
                    className="flex-1 py-1.5 bg-white/75 hover:bg-white text-slate-900 border border-white/90 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>Editar</span>
                  </button>
                  <button
                    onClick={() => onDelete(cat.id)}
                    className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 border border-rose-500/25 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* VISTA ESCRITORIO (hidden md:block): Tabla con arrastrar y soltar fluido */}
      <div className="hidden md:block liquid-glass-bezel">
        <div className="liquid-glass-panel overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/50">
            <thead className="bg-white/45 backdrop-blur-md">
              <tr>
                <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-24">
                  Orden
                </th>
                <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-16">
                  Imagen
                </th>
                <th className="px-5 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">
                  Nombre
                </th>
                <th className="px-5 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-28">
                  Estado
                </th>
                <th className="px-5 py-3.5 text-right text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em] w-44">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/40 bg-transparent">
              {localCategories.map((cat, index) => {
                const isDraggingThis = draggedIndex === index;
                return (
                  <tr
                    key={cat.id}
                    draggable={true}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(index));
                      e.dataTransfer.effectAllowed = "move";
                      setDraggedIndex(index);
                      setDragOverIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (draggedIndex !== null && draggedIndex !== index) {
                        handleDynamicMove(draggedIndex, index);
                      }
                    }}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDragEnd();
                    }}
                    className={`transition-colors duration-150 group ${
                      isDraggingThis
                        ? "bg-white/90 ring-2 ring-slate-900/20"
                        : "hover:bg-white/55"
                    }`}
                  >
                    {/* Tirador y Badge de Orden 0, 1, 2... */}
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div
                          className="cursor-grab active:cursor-grabbing p-1 rounded-md text-slate-400 group-hover:text-slate-800 hover:bg-white/75 transition"
                          title="Arrastra para reordenar"
                        >
                          <GripVertical className="w-4 h-4 stroke-[2.2]" />
                        </div>
                        <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-lg bg-slate-900/95 text-white font-mono text-xs font-bold shadow-[0_2px_6px_rgba(15,23,42,0.2)]">
                          #{index}
                        </span>
                        <div className="flex flex-col gap-0.5 opacity-40 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMoveStep(index, -1)}
                            className="p-0.5 rounded hover:bg-white/80 text-slate-600 disabled:opacity-20 disabled:pointer-events-none transition"
                            title="Mover arriba"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === localCategories.length - 1}
                            onClick={() => handleMoveStep(index, 1)}
                            className="p-0.5 rounded hover:bg-white/80 text-slate-600 disabled:opacity-20 disabled:pointer-events-none transition"
                            title="Mover abajo"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Imagen con botón para cambiar rápido */}
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div
                        onClick={() => onEdit(cat)}
                        className="group/img relative h-11 w-11 rounded-xl bg-white/70 border border-white/90 overflow-hidden cursor-pointer shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:border-slate-900 transition-colors"
                        title="Haz clic para cambiar la imagen"
                      >
                        {cat.image ? (
                          <img
                            src={cat.image}
                            alt={cat.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover/img:scale-105"
                          />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-4 h-4 stroke-[1.5]" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                          <Edit2 className="w-3.5 h-3.5 text-white" />
                        </div>
                      </div>
                    </td>

                    {/* Nombre */}
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <div className="text-sm font-semibold text-slate-900">{cat.name}</div>
                    </td>

                    {/* Estado Activa / Oculta */}
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${cat.active ? "text-slate-900" : "text-slate-400"}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${cat.active ? "bg-emerald-600" : "bg-slate-400"}`} />
                        {cat.active ? "Activa" : "Oculta"}
                      </span>
                    </td>

                    {/* Acciones */}
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-xs font-medium">
                      <div className="inline-flex items-center gap-3">
                        <AdminInfoButton
                          size="xs"
                          title={cat.name}
                          statusTone={cat.active ? "ok" : "neutral"}
                          items={[
                            { label: "Slug", value: `/${cat.slug || ""}`, mono: true },
                            { label: "Posición", value: `#${index}`, mono: true },
                            ...(cat.description ? [{ label: "Descripción", value: cat.description }] : []),
                          ]}
                          align="right"
                          ariaLabel={`Detalles de ${cat.name}`}
                        />
                        <button
                          onClick={() => onEdit(cat)}
                          className="corux-nav-link inline-flex items-center gap-1 py-0.5 text-slate-700 hover:text-slate-950 font-semibold transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          onClick={() => onDelete(cat.id)}
                          className="corux-nav-link inline-flex items-center gap-1 py-0.5 text-rose-600 hover:text-rose-800 font-semibold transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
    </div>
  );
}
