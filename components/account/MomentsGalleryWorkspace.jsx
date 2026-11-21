"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useLocale } from "next-intl";
import useMoments from "@/hooks/useMoments";
import { getMomentPhotoObjectUrl } from "@/services/moments";
import {
  Cyan3DCylinderBar,
  Cyan3DSphere,
} from "@/components/shared/Vector3DShapes";
import toast from "react-hot-toast";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Trash2,
  X,
  Lock,
  ShieldCheck,
  RefreshCw,
  Image as ImageIcon,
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

const MAX_CAPTION_LENGTH = 20;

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

const MAX_PHOTO_DIMENSION = 1280;
const MAX_SOURCE_FILE_BYTES = 25 * 1024 * 1024;

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i;

function isSupportedImageFile(file) {
  if (!file) return false;
  if (file.type?.startsWith("image/")) return true;
  if (!file.type && IMAGE_EXT_RE.test(file.name || "")) return true;
  return false;
}

/**
 * Redimensiona y recomprime la foto a JPEG en el navegador.
 * Al redibujarla en un canvas se eliminan todos los metadatos EXIF (GPS, cámara, fecha).
 */
async function compressImageFile(file) {
  if (!isSupportedImageFile(file)) throw new Error("Formato no soportado");
  if (file.size > MAX_SOURCE_FILE_BYTES) throw new Error("Imagen demasiado grande");

  let bitmap = null;
  let img = null;
  let objectUrl = "";

  try {
    if (typeof createImageBitmap === "function") {
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      img = await new Promise((resolve, reject) => {
        const image = new Image();
        const timer = setTimeout(() => reject(new Error("Tiempo de espera agotado al leer la imagen")), 15000);
        image.onload = () => {
          clearTimeout(timer);
          resolve(image);
        };
        image.onerror = () => {
          clearTimeout(timer);
          reject(new Error("No se pudo abrir la imagen"));
        };
        image.src = objectUrl;
      });
    }

    const source = bitmap || img;
    let w = source.width;
    let h = source.height;
    if (!w || !h) throw new Error("Dimensiones de imagen inválidas");

    if (w > MAX_PHOTO_DIMENSION || h > MAX_PHOTO_DIMENSION) {
      if (w > h) {
        h = Math.round((h * MAX_PHOTO_DIMENSION) / w);
        w = MAX_PHOTO_DIMENSION;
      } else {
        w = Math.round((w * MAX_PHOTO_DIMENSION) / h);
        h = MAX_PHOTO_DIMENSION;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas no disponible");
    ctx.drawImage(source, 0, 0, w, h);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) return resolve(b);
          canvas.toBlob(
            (fallback) => (fallback ? resolve(fallback) : reject(new Error("No se pudo comprimir"))),
            "image/jpeg",
            0.82
          );
        },
        "image/webp",
        0.82
      );
    });
    canvas.width = 0;
    canvas.height = 0;
    return blob;
  } finally {
    if (bitmap && typeof bitmap.close === "function") {
      try {
        bitmap.close();
      } catch {}
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Foto de un momento. En producción vive en Storage privado y se descarga
 * autenticada (las reglas de Storage se aplican). En modo dev es un data URL local.
 */
function MomentPhoto({ moment, alt, className }) {
  const [src, setSrc] = useState(moment.photoUrl || "");
  const [status, setStatus] = useState(moment.photoUrl ? "loaded" : "loading"); // 'loading' | 'loaded' | 'error'
  const [retryIndex, setRetryIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (moment.photoUrl) {
      setSrc(moment.photoUrl);
      setStatus("loaded");
      return undefined;
    }
    if (!moment.photoPath) {
      setSrc("");
      setStatus("error");
      return undefined;
    }

    setStatus("loading");

    // Timeout de seguridad: si tras 8 segundos no responde, evitar carga infinita
    const safetyTimer = setTimeout(() => {
      if (!cancelled && status === "loading") {
        setStatus("error");
      }
    }, 8000);

    getMomentPhotoObjectUrl(moment.photoPath)
      .then((url) => {
        if (cancelled) return;
        clearTimeout(safetyTimer);
        if (url) {
          setSrc(url);
          setStatus("loaded");
        } else {
          setStatus("error");
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearTimeout(safetyTimer);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      clearTimeout(safetyTimer);
    };
  }, [moment.photoUrl, moment.photoPath, retryIndex]);

  if (status === "error") {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-neutral-100 dark:bg-neutral-950 text-neutral-400 gap-1.5">
        <ImageIcon className="w-6 h-6 opacity-40" />
        <span className="text-[10px] font-sans font-medium text-center">Foto no disponible</span>
        <button
          type="button"
          onClick={() => setRetryIndex((i) => i + 1)}
          className="text-[10px] font-heading font-bold uppercase underline underline-offset-2 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          <span>Reintentar</span>
        </button>
      </div>
    );
  }

  if (!src) {
    return <div className="w-full h-full animate-pulse bg-neutral-100 dark:bg-neutral-900" />;
  }

  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onLoad={() => setStatus("loaded")}
      onError={() => setStatus("error")}
    />
  );
}

export default function MomentsGalleryWorkspace() {
  const locale = useLocale() || "es-ES";
  const {
    isLoading,
    addMoment,
    removeMoment,
    removeAllMoments,
    currentMonthKey,
    getMonthMoments,
    MAX_MOMENTS_PER_MONTH,
  } = useMoments();

  const fileInputRef = useRef(null);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);

  // Foto pendiente de guardar (tras elegirla): vista previa + pie de foto
  const [pendingBlob, setPendingBlob] = useState(null);
  const [pendingPreview, setPendingPreview] = useState("");
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Liberar el object URL de la vista previa al desmontar
  useEffect(
    () => () => {
      if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    },
    [pendingPreview]
  );

  const monthMoments = useMemo(
    () => getMonthMoments(selectedMonth),
    [getMonthMoments, selectedMonth]
  );

  const usedSlots = monthMoments.length;
  const remainingSlots = Math.max(0, MAX_MOMENTS_PER_MONTH - usedSlots);
  const isMonthFull = usedSlots >= MAX_MOMENTS_PER_MONTH;
  const quotaPct = Math.round((usedSlots / MAX_MOMENTS_PER_MONTH) * 100);

  // "Subir foto" abre directamente el selector nativo (en móvil ofrece
  // "Hacer foto", "Fototeca" o "Elegir archivo").
  const handleUploadClick = () => {
    if (isMonthFull) {
      toast.error(
        `Has alcanzado el límite de ${MAX_MOMENTS_PER_MONTH} fotos en ${formatMonthLabel(selectedMonth)}.`
      );
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPendingBlob(compressed);
      setCaption("");
      setPendingPreview((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return URL.createObjectURL(compressed);
      });
    } catch (err) {
      toast.error(err?.message || "No se pudo procesar la imagen. Usa JPG, PNG o WEBP.");
    }
  };

  const closePending = () => {
    if (submitting) return;
    setPendingBlob(null);
    setPendingPreview((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "";
    });
    setCaption("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!pendingBlob || submitting) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    const date = todayStr.startsWith(selectedMonth) ? todayStr : `${selectedMonth}-01`;

    setSubmitting(true);
    try {
      await addMoment({
        title: caption.trim().replace(/\s+/g, " ").slice(0, MAX_CAPTION_LENGTH),
        date,
        facetId: null,
        facetName: "General",
        photoBlob: pendingBlob,
      });
      setPendingBlob(null);
      setPendingPreview((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return "";
      });
      setCaption("");
      toast.success("Foto guardada.");
    } catch (err) {
      toast.error(err?.message || "No se pudo guardar la foto.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await removeMoment(id);
      toast.success("Foto eliminada. Cupo mensual liberado.");
    } catch (err) {
      toast.error("No se pudo eliminar.");
    }
  };

  const handleDeleteAll = async () => {
    const confirmed = window.confirm(
      "¿Borrar TODAS tus fotos de la galería? Esta acción es definitiva y no se puede deshacer."
    );
    if (!confirmed) return;
    try {
      const count = await removeAllMoments();
      toast.success(count > 0 ? "Se han borrado todas tus fotos." : "No había fotos que borrar.");
    } catch (err) {
      toast.error("No se pudieron borrar las fotos.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Selector nativo oculto: foto de la galería o cámara en móvil */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* ─── CABECERA & CUPO MENSUAL (DOUBLE-BEZEL) ─── */}
      <section className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.5)]">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-500 tabular-nums">
                <Camera className="w-3.5 h-3.5" />
                <span>Máx. {MAX_MOMENTS_PER_MONTH} al mes</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Galería de Momentos
              </h1>
              <p className="text-xs sm:text-sm font-sans text-neutral-500 dark:text-neutral-400">
                Tus mejores fotos de cada mes. Solo tú las ves.
              </p>
            </div>

            {isMonthFull ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full font-heading font-bold text-xs uppercase tracking-wider bg-neutral-200 dark:bg-neutral-800 text-neutral-500 cursor-not-allowed shrink-0 self-start sm:self-center"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Mes completo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleUploadClick}
                className="group inline-flex items-center justify-between gap-3 pl-5 pr-2 py-2 rounded-full font-heading font-bold text-xs uppercase tracking-wider bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-150 shrink-0 self-start sm:self-center cursor-pointer"
              >
                <span>Subir foto</span>
                <span className="w-7 h-7 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                  <Camera className="w-3.5 h-3.5" />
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
                className="ygt-glass-icon-btn w-9 h-9"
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
                className="ygt-glass-icon-btn w-9 h-9"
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
              <span className="block text-[11px] font-sans text-neutral-500 text-right tabular-nums">
                {remainingSlots} {remainingSlots === 1 ? "espacio libre" : "espacios libres"} este mes
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── GRID DE FOTOS DEL MES ─── */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/10"
            >
              <div className="ygt-bezel-core aspect-square bg-white dark:bg-neutral-900/70 animate-pulse" />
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
                Sin fotos en {formatMonthLabel(selectedMonth)}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Tienes {MAX_MOMENTS_PER_MONTH} espacios disponibles este mes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleUploadClick}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-150 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Subir foto</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          key={selectedMonth}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"
        >
          {monthMoments.map((m, idx) => {
            const staggerClass = `ygt-stagger-${(idx % 6) + 1}`;
            const hasPhoto = Boolean(m.photoUrl || m.photoPath);
            return (
              <article
                key={m.id}
                className={`ygt-enter ${staggerClass} ygt-card-interactive ygt-bezel-shell group bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-cyan-500/40 dark:hover:border-cyan-400/40`}
              >
                <div className="ygt-bezel-core overflow-hidden bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.07] flex flex-col">
                  <div className="relative aspect-square w-full overflow-hidden bg-neutral-100 dark:bg-neutral-950">
                    {hasPhoto ? (
                      <MomentPhoto
                        moment={m}
                        alt={m.title || "Foto"}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Cyan3DSphere size={36} />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white/90 hover:bg-red-600 transition-colors cursor-pointer"
                      aria-label="Eliminar foto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="px-3 py-2.5 min-w-0">
                    <p className="text-xs font-sans font-semibold text-neutral-950 dark:text-white truncate whitespace-nowrap">
                      {m.title || "\u00A0"}
                    </p>
                    <p className="text-[11px] font-sans text-neutral-500 tabular-nums">{m.date}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ─── PRIVACIDAD ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <a
          href={`/${locale}/account/profile#privacidad`}
          className="inline-flex items-center gap-1.5 text-[11px] font-sans text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Tus fotos son privadas. Cómo las protegemos</span>
        </a>
        <button
          type="button"
          onClick={handleDeleteAll}
          className="self-start sm:self-auto text-[11px] font-sans font-semibold text-neutral-500 hover:text-red-500 transition-colors cursor-pointer underline underline-offset-2"
        >
          Borrar todas mis fotos
        </button>
      </div>

      {/* ─── AÑADIR PIE DE FOTO (tras elegir la foto) ─── */}
      {pendingBlob && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="ygt-modal-enter ygt-bezel-shell max-w-sm w-full bg-neutral-100/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-white/15">
            <form
              onSubmit={handleSave}
              className="ygt-bezel-core bg-white dark:bg-neutral-900 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-heading font-black uppercase text-neutral-950 dark:text-white">
                  Añadir foto
                </h2>
                <button
                  type="button"
                  onClick={closePending}
                  className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                  aria-label="Cancelar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pendingPreview}
                alt="Vista previa"
                className="w-full max-h-[50vh] object-contain rounded-xl bg-neutral-100 dark:bg-neutral-950"
              />

              <div className="space-y-1">
                <input
                  type="text"
                  maxLength={MAX_CAPTION_LENGTH}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.replace(/[\r\n]+/g, " "))}
                  placeholder="Pie de foto (opcional)"
                  autoFocus
                  aria-label="Pie de foto"
                  className="w-full whitespace-nowrap rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                />
                <span className="block text-right text-[11px] font-sans text-neutral-400 tabular-nums">
                  {caption.length}/{MAX_CAPTION_LENGTH}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={closePending}
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-full border border-neutral-200 dark:border-white/10 text-xs font-heading font-bold uppercase text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-40"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-heading font-bold uppercase hover:opacity-95 active:scale-[0.98] disabled:opacity-40 transition-[transform,opacity] duration-150 cursor-pointer"
                >
                  {submitting ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
