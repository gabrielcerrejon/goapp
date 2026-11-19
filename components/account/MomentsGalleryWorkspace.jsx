"use client";

import React, { useState, useMemo } from "react";
import useMoments from "@/hooks/useMoments";
import useFacets from "@/hooks/useFacets";
import {
  Cyan3DCylinderBar,
  Cyan3DSphere,
} from "@/components/shared/Vector3DShapes";
import toast from "react-hot-toast";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
  Lock,
  Upload,
} from "lucide-react";

const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  return `${MONTH_NAMES_ES[m - 1] || m} ${y}`;
}

function shiftMonth(monthKey, delta) {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

async function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 720;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function MomentsGalleryWorkspace() {
  const { facets } = useFacets();
  const {
    isLoading,
    addMoment,
    removeMoment,
    currentMonthKey,
    getMonthMoments,
    MAX_MOMENTS_PER_MONTH,
  } = useMoments();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Modal Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [facetId, setFacetId] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const monthMoments = useMemo(
    () => getMonthMoments(selectedMonth),
    [getMonthMoments, selectedMonth]
  );

  const usedSlots = monthMoments.length;
  const remainingSlots = Math.max(0, MAX_MOMENTS_PER_MONTH - usedSlots);
  const isMonthFull = usedSlots >= MAX_MOMENTS_PER_MONTH;
  const quotaPct = Math.round((usedSlots / MAX_MOMENTS_PER_MONTH) * 100);

  const handleOpenModal = () => {
    if (isMonthFull) {
      toast.error(
        `Has alcanzado el límite de ${MAX_MOMENTS_PER_MONTH} momentos en ${formatMonthLabel(selectedMonth)}.`
      );
      return;
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    setDate(todayStr.startsWith(selectedMonth) ? todayStr : `${selectedMonth}-01`);
    setTitle("");
    setDescription("");
    setFacetId("");
    setPhotoUrl("");
    setIsModalOpen(true);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
    } catch (err) {
      toast.error("No se pudo procesar la imagen.");
    }
  };

  const handleSaveMoment = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Describe tu hazaña o momento.");
      return;
    }

    const targetMonth = date.slice(0, 7);
    if (getMonthMoments(targetMonth).length >= MAX_MOMENTS_PER_MONTH) {
      toast.error(
        `Solo puedes elegir ${MAX_MOMENTS_PER_MONTH} momentos al mes (${formatMonthLabel(targetMonth)} ya está completo).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const matchedFacet = facets.find((f) => f.id === facetId);
      await addMoment({
        title: title.trim(),
        description: description.trim(),
        date,
        facetId: matchedFacet?.id || null,
        facetName: matchedFacet?.name || "Hazaña",
        photoUrl,
      });
      setSelectedMonth(targetMonth);
      setIsModalOpen(false);
      toast.success("Momento guardado en tu galería.");
    } catch (err) {
      toast.error(err?.message || "No se pudo guardar el momento.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await removeMoment(id);
      toast.success("Momento eliminado. Cupo mensual liberado.");
    } catch (err) {
      toast.error("No se pudo eliminar.");
    }
  };

  return (
    <div className="space-y-6">
      {/* ─── CABECERA & CUPO MENSUAL (15 MOMENTOS/MES · DOUBLE-BEZEL) ─── */}
      <section className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.5)]">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-neutral-500 tabular-nums">
                <Camera className="w-3.5 h-3.5" />
                <span>Registro Curado · Máx. {MAX_MOMENTS_PER_MONTH} al mes</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Galería de Momentos
              </h1>
              <p className="text-xs sm:text-sm font-sans text-neutral-500 dark:text-neutral-400">
                Guarda solo tus 15 hazañas o hitos más importantes de cada mes. Elige lo que realmente importa.
              </p>
            </div>

            {isMonthFull ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full font-heading font-bold text-xs uppercase tracking-wider bg-neutral-200 dark:bg-neutral-800 text-neutral-500 cursor-not-allowed shrink-0 self-start sm:self-center"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Límite 15/15 alcanzado</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenModal}
                className="group inline-flex items-center justify-between gap-3 pl-5 pr-2 py-2 rounded-full font-heading font-bold text-xs uppercase tracking-wider bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-150 shrink-0 self-start sm:self-center cursor-pointer"
              >
                <span>Registrar Momento</span>
                <span className="w-7 h-7 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>

          {/* Selector de Mes y Barra de Cupo 3D Unificada */}
          <div className="pt-3 border-t border-neutral-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="p-2 rounded-full border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.95] transition-[transform,background-color] duration-150 cursor-pointer"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-heading font-black text-sm uppercase tracking-wider min-w-[140px] text-center text-neutral-950 dark:text-white tabular-nums">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="p-2 rounded-full border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.95] transition-[transform,background-color] duration-150 cursor-pointer"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full sm:w-80 space-y-1">
              <Cyan3DCylinderBar
                progress={quotaPct}
                level={`${usedSlots}/${MAX_MOMENTS_PER_MONTH}`}
                label="Cupo Mensual"
                size="sm"
              />
              <span className="block text-[10px] font-mono text-neutral-500 text-right tabular-nums">
                {remainingSlots} {remainingSlots === 1 ? "espacio libre" : "espacios libres"} este mes
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── GRID DE MOMENTOS DEL MES ─── */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/10"
            >
              <div className="ygt-bezel-core h-64 bg-white dark:bg-neutral-900/70 animate-pulse" />
            </div>
          ))}
        </div>
      ) : monthMoments.length === 0 ? (
        <div className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-dashed border-neutral-300 dark:border-neutral-700">
          <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto">
              <Camera className="w-5 h-5 text-neutral-500" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-sm font-heading font-black uppercase text-neutral-950 dark:text-white">
                Sin momentos en {formatMonthLabel(selectedMonth)}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Tienes {MAX_MOMENTS_PER_MONTH} espacios disponibles este mes para inmortalizar las hazañas de las que estés orgulloso.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-150 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir Primer Momento</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          key={selectedMonth}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {monthMoments.map((m, idx) => {
            const staggerClass = `ygt-stagger-${(idx % 6) + 1}`;
            return (
              <article
                key={m.id}
                className={`ygt-enter ${staggerClass} ygt-card-interactive ygt-bezel-shell group bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-cyan-500/40 dark:hover:border-cyan-400/40`}
              >
                <div className="ygt-bezel-core overflow-hidden bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.07] h-full flex flex-col justify-between">
                  <div>
                    {m.photoUrl ? (
                      <div className="relative h-48 w-full overflow-hidden bg-neutral-100 dark:bg-neutral-950">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={m.photoUrl}
                          alt={m.title}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                        />
                        <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-mono tabular-nums">
                          #{idx + 1} · {m.date}
                        </span>
                      </div>
                    ) : (
                      <div className="relative h-32 w-full bg-neutral-100/90 dark:bg-neutral-950/70 flex items-center justify-center">
                        <Cyan3DSphere size={36} />
                        <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-neutral-950/85 dark:bg-white/15 text-white text-[10px] font-mono tabular-nums">
                          #{idx + 1} · {m.date}
                        </span>
                      </div>
                    )}

                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-semibold">
                          {m.facetName || "Hazaña"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id)}
                          className="p-1.5 text-neutral-400 hover:text-red-500 transition-colors cursor-pointer"
                          aria-label="Eliminar momento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <h3 className="text-sm font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                        {m.title}
                      </h3>
                      {m.description && (
                        <p className="text-xs font-sans text-neutral-600 dark:text-neutral-400 leading-relaxed">
                          {m.description}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ─── MODAL PARA REGISTRAR UN MOMENTO (DOUBLE-BEZEL) ─── */}
      {isModalOpen && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="ygt-modal-enter ygt-bezel-shell max-w-md w-full bg-neutral-100/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-white/15 shadow-2xl">
            <div className="ygt-bezel-core bg-white dark:bg-neutral-900 p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase text-cyan-600 dark:text-cyan-400 tabular-nums">
                    Cupo disponible: {remainingSlots} de {MAX_MOMENTS_PER_MONTH} este mes
                  </span>
                  <h2 className="text-lg font-heading font-black uppercase text-neutral-950 dark:text-white">
                    Registrar Hazaña
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveMoment} className="space-y-4">
                <div>
                  <label className="block text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 mb-1">
                    Título de la hazaña *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej: Terminar primer prototipo, 10km sin parar..."
                    className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2.5 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 mb-1">
                      Fecha
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 mb-1">
                      Dimensión
                    </label>
                    <select
                      value={facetId}
                      onChange={(e) => setFacetId(e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none"
                    >
                      <option value="">General</option>
                      {facets.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 mb-1">
                    Foto del momento (opcional)
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-950 dark:hover:border-white text-xs font-medium text-neutral-600 dark:text-neutral-300 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{photoUrl ? "Cambiar imagen" : "Subir foto"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    {photoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photoUrl}
                        alt="Preview"
                        className="w-10 h-10 rounded-lg object-cover border border-neutral-200 dark:border-white/10"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 mb-1">
                    Nota o aprendizaje
                  </label>
                  <textarea
                    rows={3}
                    maxLength={600}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="¿Qué lograste o cómo te sentiste?"
                    className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2.5 text-xs text-neutral-900 dark:text-white focus:outline-none resize-none"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-2.5 rounded-full border border-neutral-200 dark:border-white/10 text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !title.trim()}
                    className="flex-1 py-2.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-heading font-bold uppercase hover:opacity-95 active:scale-[0.98] disabled:opacity-40 transition-[transform,opacity] duration-150 cursor-pointer"
                  >
                    {submitting ? "Guardando..." : "Guardar Momento"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
