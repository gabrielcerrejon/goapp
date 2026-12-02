"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Folder, Layers, Timer, Trash2 } from "lucide-react";
import {
  formatInvestedTime,
  getProductivityBarGradient,
  getProductivityBlueColor,
} from "@/lib/lockin/stats";

const MODE_LABELS = {
  crono: "Crono",
  tempo: "Tempo",
  pomo: "Pomo",
};

function clampPercent(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export default function ProductivityEvalBarModal({
  open,
  mode = "crono",
  durationMs = 0,
  target = null,
  isSaving = false,
  onSave,
  onDiscard,
}) {
  const [value, setValue] = useState(75);
  const [isDragging, setIsDragging] = useState(false);
  const [mounted, setMounted] = useState(false);
  const trackRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setValue(75);
      setIsDragging(false);
    }
  }, [open, durationMs, mode]);

  const updateFromClientX = useCallback((clientX) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = (clientX - rect.left) / rect.width;
    setValue(clampPercent(ratio * 100));
  }, []);

  const handlePointerDown = useCallback(
    (e) => {
      if (isSaving) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
      setIsDragging(true);
      updateFromClientX(e.clientX);
    },
    [isSaving, updateFromClientX]
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (!isDragging || isSaving) return;
      updateFromClientX(e.clientX);
    },
    [isDragging, isSaving, updateFromClientX]
  );

  const handlePointerUp = useCallback((e) => {
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
  }, []);

  const handleKeyDown = useCallback(
    (e) => {
      if (isSaving) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        setValue((prev) => clampPercent(prev - (e.shiftKey ? 10 : 5)));
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        setValue((prev) => clampPercent(prev + (e.shiftKey ? 10 : 5)));
      } else if (e.key === "Home") {
        e.preventDefault();
        setValue(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setValue(100);
      }
    },
    [isSaving]
  );

  if (!open || !mounted || typeof document === "undefined") return null;

  const activeBlue = getProductivityBlueColor(value, "accent");
  const barGradient = getProductivityBarGradient(value, "accent");
  const formattedTime = formatInvestedTime(durationMs);
  const modeLabel = MODE_LABELS[mode] || "Sesión";

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Autoevaluación de productividad"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111214] p-6 shadow-2xl">
        {/* Cabecera sin animaciones */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
              <Timer className="h-3.5 w-3.5 text-neutral-600 dark:text-neutral-300" />
              <span>{modeLabel} cerrado</span>
              <span className="text-neutral-300 dark:text-neutral-700">/</span>
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                {formattedTime}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-neutral-950 dark:text-neutral-50">
              Autoevaluación de productividad
            </h2>
          </div>

          <div
            className="shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1.5 text-right"
            style={{ borderColor: activeBlue }}
          >
            <span
              className="font-mono text-2xl font-bold tabular-nums leading-none"
              style={{ color: activeBlue }}
            >
              {value}%
            </span>
          </div>
        </div>

        {/* Faceta > Subfaceta objetivo */}
        {target && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
              <Folder className="h-3.5 w-3.5" />
              <span className="truncate max-w-[160px]">{target.facetName}</span>
            </span>
            <span className="text-neutral-300 dark:text-neutral-700">/</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
              <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="truncate max-w-[200px]">{target.elementName}</span>
            </span>
          </div>
        )}

        {/* Barra Drag & Drop sin animaciones ni transiciones */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
            <span>Arrastra horizontalmente</span>
            <span>0% — 100%</span>
          </div>

          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Nivel de productividad"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={value}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown}
            style={{ transition: "none" }}
            className="relative h-14 w-full touch-none select-none cursor-ew-resize overflow-hidden rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            {/* Relleno progresivo en azul segun posicion derecha (cero animacion) */}
            <div
              style={{
                width: `${value}%`,
                background: barGradient,
                transition: "none",
              }}
              className="pointer-events-none absolute inset-y-0 left-0"
            />

            {/* Marcas de guia 25 / 50 / 75 */}
            <div className="pointer-events-none absolute inset-0 flex">
              <div className="w-1/4 border-r border-neutral-900/10 dark:border-white/10" />
              <div className="w-1/4 border-r border-neutral-900/10 dark:border-white/10" />
              <div className="w-1/4 border-r border-neutral-900/10 dark:border-white/10" />
              <div className="w-1/4" />
            </div>

            {/* Indicador vertical de agarre */}
            <div
              style={{
                left: `calc(${value}% - 3px)`,
                transition: "none",
              }}
              className="pointer-events-none absolute inset-y-1.5 w-1.5 rounded-full bg-white shadow-sm ring-1 ring-black/25"
            />

            <div className="pointer-events-none relative z-10 flex h-full items-center justify-between px-4 text-xs font-mono font-semibold">
              <span
                className={
                  value >= 18
                    ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                    : "text-neutral-600 dark:text-neutral-300"
                }
              >
                Baja
              </span>
              <span
                className={
                  value >= 82
                    ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                    : "text-neutral-600 dark:text-neutral-300"
                }
              >
                Máxima
              </span>
            </div>
          </div>
        </div>

        {/* Acciones */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onDiscard?.()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Descartar</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => onSave?.(value)}
            style={{ backgroundColor: activeBlue, transition: "none" }}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            <span>{isSaving ? "Guardando..." : "Guardar en subfaceta"}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
