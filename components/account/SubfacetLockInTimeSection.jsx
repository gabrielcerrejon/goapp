"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Clock, Check, X, Target } from "lucide-react";
import toast from "react-hot-toast";
import {
  computeLockInGoalProgress,
  formatInvestedTime,
  formatLockInClockHMS,
  normalizeLockInTargetHours,
} from "@/lib/lockin/stats";
import {
  getFacetAccentCssVars,
  resolveFacetColor,
} from "@/lib/facets/colors";

const TARGET_HOUR_PRESETS = [2, 5, 10, 20, 50];

/**
 * Sección dedicada exclusivamente a medir el tiempo invertido en "Lock in"
 * para una subfaceta concreta, fijar un objetivo de horas al tarar,
 * seguir su progreso en una barra y poner a cero el contador.
 */
export default function SubfacetLockInTimeSection({
  facets = [],
  target = null,
  onSelectTarget = null,
  onTareTime = null,
  onUpdateGoal = null,
  liveUnsavedMs = 0,
  isLoadingFacets = false,
  className = "",
}) {
  const facetsList = useMemo(
    () => (Array.isArray(facets) ? facets : []),
    [facets]
  );

  const [localTarget, setLocalTarget] = useState(null);
  const [panelMode, setPanelMode] = useState(null); // null | 'tare' | 'goal'
  const [targetHoursInput, setTargetHoursInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resolvedSelection = useMemo(() => {
    const candidate = target?.facetId && target?.elementId ? target : localTarget;
    if (candidate?.facetId) {
      const matchedFacet = facetsList.find((f) => f.id === candidate.facetId);
      if (matchedFacet) {
        const elems = Array.isArray(matchedFacet.elements)
          ? matchedFacet.elements
          : [];
        const matchedElement =
          elems.find((el) => el.id === candidate.elementId) || elems[0] || null;
        return {
          facet: matchedFacet,
          element: matchedElement,
        };
      }
    }

    const firstWithElements =
      facetsList.find(
        (f) => Array.isArray(f.elements) && f.elements.length > 0
      ) ||
      facetsList[0] ||
      null;
    const firstElement =
      firstWithElements && Array.isArray(firstWithElements.elements)
        ? firstWithElements.elements[0] || null
        : null;

    return {
      facet: firstWithElements,
      element: firstElement,
    };
  }, [facetsList, target, localTarget]);

  const selectedFacet = resolvedSelection.facet;
  const selectedElement = resolvedSelection.element;
  const selectedElements = useMemo(
    () =>
      selectedFacet && Array.isArray(selectedFacet.elements)
        ? selectedFacet.elements
        : [],
    [selectedFacet]
  );

  // Reset open panel whenever the selected subfacet changes
  useEffect(() => {
    setPanelMode(null);
  }, [selectedFacet?.id, selectedElement?.id]);

  const emitTargetChange = (nextFacet, nextElement) => {
    if (!nextFacet) return;
    const payload = {
      facetId: nextFacet.id,
      facetName: nextFacet.name || "",
      elementId: nextElement?.id || "",
      elementName: nextElement?.name || "",
    };
    setLocalTarget(payload);
    if (typeof onSelectTarget === "function") {
      onSelectTarget(payload);
    }
  };

  const handleFacetSelect = (nextFacetId) => {
    const nextFacet = facetsList.find((f) => f.id === nextFacetId);
    if (!nextFacet) return;
    const nextElems = Array.isArray(nextFacet.elements)
      ? nextFacet.elements
      : [];
    emitTargetChange(nextFacet, nextElems[0] || null);
  };

  const handleElementSelect = (nextElementId) => {
    if (!selectedFacet) return;
    const nextElement =
      selectedElements.find((el) => el.id === nextElementId) || null;
    emitTargetChange(selectedFacet, nextElement);
  };

  const lockInStats =
    selectedElement?.lockInStats &&
    typeof selectedElement.lockInStats === "object"
      ? selectedElement.lockInStats
      : {};

  const totalMs = Math.max(0, Math.round(Number(lockInStats.totalMs) || 0));
  const sessionCount = Math.max(
    0,
    Math.round(Number(lockInStats.sessionCount) || 0)
  );
  const byMode =
    lockInStats.byMode && typeof lockInStats.byMode === "object"
      ? lockInStats.byMode
      : {};
  const cronoMs = Math.max(0, Math.round(Number(byMode.cronoMs) || 0));
  const tempoMs = Math.max(0, Math.round(Number(byMode.tempoMs) || 0));
  const pomoMs = Math.max(0, Math.round(Number(byMode.pomoMs) || 0));

  const tareMeta =
    selectedElement?.lockInTare &&
    typeof selectedElement.lockInTare === "object"
      ? selectedElement.lockInTare
      : null;

  const goalProgress = useMemo(
    () => computeLockInGoalProgress(selectedElement || {}, { liveUnsavedMs }),
    [selectedElement, liveUnsavedMs]
  );

  const formattedClock = formatLockInClockHMS(totalMs);
  const formattedCompact = formatInvestedTime(totalMs);
  const facetColorVars = useMemo(() => {
    if (!selectedFacet) return undefined;
    return getFacetAccentCssVars(resolveFacetColor(selectedFacet));
  }, [selectedFacet]);

  const hasSavedActivity = totalMs > 0 || sessionCount > 0;
  const canOpenTarePanel = Boolean(
    selectedFacet?.id &&
      selectedElement?.id &&
      typeof onTareTime === "function"
  );
  const canOpenGoalPanel = Boolean(
    selectedFacet?.id &&
      selectedElement?.id &&
      typeof onUpdateGoal === "function"
  );

  const openPanel = (mode) => {
    setTargetHoursInput(
      goalProgress.targetHours ? String(goalProgress.targetHours) : ""
    );
    setPanelMode(mode);
  };

  const parsedTargetHours = normalizeLockInTargetHours(targetHoursInput);

  const handleConfirmTare = async () => {
    if (
      !selectedFacet?.id ||
      !selectedElement?.id ||
      typeof onTareTime !== "function"
    ) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onTareTime(selectedFacet.id, selectedElement.id, {
        targetHours: parsedTargetHours,
      });
      setPanelMode(null);
      if (parsedTargetHours) {
        toast.success(
          `Contador tarado a cero para ${selectedElement.name || "la subfaceta"} · Objetivo: ${parsedTargetHours}h.`
        );
      } else {
        toast.success(
          `Contador tarado a cero para ${selectedElement.name || "la subfaceta"}.`
        );
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo tarar el contador de tiempo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmGoalOnly = async () => {
    if (
      !selectedFacet?.id ||
      !selectedElement?.id ||
      typeof onUpdateGoal !== "function"
    ) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onUpdateGoal(selectedFacet.id, selectedElement.id, {
        targetHours: parsedTargetHours,
      });
      setPanelMode(null);
      toast.success(
        parsedTargetHours
          ? `Objetivo fijado en ${parsedTargetHours}h para ${selectedElement.name || "la subfaceta"}.`
          : `Objetivo de horas eliminado para ${selectedElement.name || "la subfaceta"}.`
      );
    } catch (err) {
      toast.error(err?.message || "No se pudo actualizar el objetivo de horas.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formattedTareDate = useMemo(() => {
    if (!tareMeta?.taredAt) return null;
    const d = new Date(tareMeta.taredAt);
    if (Number.isNaN(d.getTime())) return null;
    try {
      return new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(d);
    } catch {
      return null;
    }
  }, [tareMeta?.taredAt]);

  const displayedPercent =
    goalProgress.liveUnsavedMs >= 1000
      ? goalProgress.livePercent
      : goalProgress.savedPercent;

  return (
    <section
      aria-label="Contador de tiempo Lock in por subfaceta"
      data-testid="subfacet-lockin-time-section"
      style={facetColorVars}
      className={`rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white/85 dark:bg-neutral-950/75 p-5 sm:p-7 space-y-6 ${className}`}
    >
      {/* Cabecera + selector de Faceta y Subfaceta */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-200/70 dark:border-white/[0.08] pb-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{
                backgroundColor:
                  "rgb(var(--ygt-accent-600, var(--accent-600, 115 115 115)))",
              }}
            />
            <h2 className="text-lg sm:text-xl font-heading font-black tracking-tight text-neutral-950 dark:text-white">
              Tiempo en Lock in por subfaceta
            </h2>
          </div>
          <p className="text-sm font-sans text-neutral-600 dark:text-neutral-400">
            Mide las horas invertidas en Lock in para una subfaceta, fija un objetivo al tarar y sigue cómo se llena la barra.
          </p>
        </div>

        {/* Selectores limpios de Faceta y Subfaceta */}
        {facetsList.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:min-w-[360px]">
            <label className="block space-y-1">
              <span className="block text-xs font-sans font-medium text-neutral-600 dark:text-neutral-400">
                Dimensión
              </span>
              <select
                value={selectedFacet?.id || ""}
                onChange={(e) => handleFacetSelect(e.target.value)}
                aria-label="Seleccionar dimensión"
                data-testid="time-section-facet-select"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-neutral-200/90 dark:border-white/15 bg-neutral-50/80 dark:bg-white/[0.04] text-sm font-sans font-medium text-neutral-950 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--ygt-accent-600,23_23_23))]"
              >
                {facetsList.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name || "Sin nombre"}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="block text-xs font-sans font-medium text-neutral-600 dark:text-neutral-400">
                Subfaceta
              </span>
              <select
                value={selectedElement?.id || ""}
                onChange={(e) => handleElementSelect(e.target.value)}
                disabled={selectedElements.length === 0}
                aria-label="Seleccionar subfaceta"
                data-testid="time-section-element-select"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-neutral-200/90 dark:border-white/15 bg-neutral-50/80 dark:bg-white/[0.04] text-sm font-sans font-medium text-neutral-950 dark:text-white disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--ygt-accent-600,23_23_23))]"
              >
                {selectedElements.length === 0 ? (
                  <option value="">Sin subfacetas</option>
                ) : (
                  selectedElements.map((el) => (
                    <option key={el.id} value={el.id}>
                      {el.name || "Subfaceta"}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>
        )}
      </div>

      {/* Estado vacío si todavía no hay facetas o subfacetas */}
      {isLoadingFacets && facetsList.length === 0 ? (
        <div className="py-10 text-center text-sm font-sans text-neutral-500 dark:text-neutral-400">
          Cargando subfacetas...
        </div>
      ) : !selectedFacet || !selectedElement ? (
        <div className="py-10 text-center space-y-2">
          <Clock
            className="w-6 h-6 mx-auto text-neutral-400 dark:text-neutral-500"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <p className="text-sm font-sans text-neutral-600 dark:text-neutral-400">
            {!selectedFacet
              ? "Crea una dimensión con al menos una subfaceta para medir su tiempo en Lock in."
              : `La dimensión "${selectedFacet.name}" aún no tiene subfacetas.`}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Lectura principal del contador + botones de acción */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm font-sans text-neutral-600 dark:text-neutral-400">
                <span className="font-medium text-neutral-900 dark:text-neutral-100">
                  {selectedFacet.name}
                </span>
                <span aria-hidden="true">/</span>
                <span>{selectedElement.name}</span>
                {liveUnsavedMs >= 1000 && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border"
                    style={{
                      borderColor:
                        "rgba(var(--ygt-accent-500, 115 115 115), 0.35)",
                      backgroundColor:
                        "rgba(var(--ygt-accent-500, 115 115 115), 0.08)",
                      color:
                        "rgb(var(--ygt-accent-700, 38 38 38))",
                    }}
                  >
                    +{formatInvestedTime(liveUnsavedMs)} en Crono actual
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-4 flex-wrap">
                <span
                  data-testid="subfacet-lockin-clock"
                  aria-live="polite"
                  className="text-4xl sm:text-5xl lg:text-6xl font-heading font-black tracking-tight tabular-nums text-neutral-950 dark:text-white leading-none"
                >
                  {formattedClock}
                </span>
                <span
                  data-testid="subfacet-lockin-compact"
                  className="text-sm font-sans font-medium text-neutral-600 dark:text-neutral-400 tabular-nums"
                >
                  {totalMs > 0
                    ? `${formattedCompact} acumulados`
                    : "En cero · Listo para contar"}
                </span>
              </div>
            </div>

            {/* Acciones: fijar objetivo o tarar a cero */}
            {panelMode === null && (
              <div className="flex flex-wrap items-center gap-2.5">
                {canOpenGoalPanel && (
                  <button
                    type="button"
                    onClick={() => openPanel("goal")}
                    disabled={isSubmitting}
                    data-testid="edit-goal-subfacet-btn"
                    className="min-h-[44px] px-4 py-2.5 rounded-full border border-neutral-200 dark:border-white/15 bg-transparent hover:bg-neutral-100 dark:hover:bg-white/[0.06] text-sm font-sans font-medium text-neutral-800 dark:text-neutral-200 inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--ygt-accent-600,23_23_23))]"
                  >
                    <Target className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                    <span>
                      {goalProgress.hasTarget ? "Editar objetivo" : "Fijar objetivo"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openPanel("tare")}
                  disabled={!canOpenTarePanel || isSubmitting}
                  data-testid="tare-subfacet-btn"
                  className="min-h-[44px] px-4 py-2.5 rounded-full border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-white/[0.04] hover:bg-neutral-100 dark:hover:bg-white/[0.09] text-sm font-sans font-medium text-neutral-900 dark:text-white inline-flex items-center gap-2 transition-colors duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--ygt-accent-600,23_23_23))]"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                  <span>
                    {hasSavedActivity ? "Tarar a cero" : "Tarar y fijar objetivo"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Barra de progreso hacia el objetivo de horas */}
          {goalProgress.hasTarget && (
            <div
              data-testid="subfacet-goal-progress"
              className="space-y-2.5 pt-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-sans">
                <div className="flex items-center gap-2 font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
                  <Target
                    className="w-4 h-4 shrink-0"
                    style={{
                      color:
                        "rgb(var(--ygt-accent-600, var(--accent-600, 23 23 23)))",
                    }}
                    aria-hidden="true"
                  />
                  <span data-testid="subfacet-goal-summary">
                    {formatInvestedTime(
                      goalProgress.liveUnsavedMs >= 1000
                        ? goalProgress.combinedMs
                        : goalProgress.savedMs
                    )}{" "}
                    / {goalProgress.targetHours}h objetivo
                  </span>
                </div>

                <div className="flex items-center gap-3 tabular-nums">
                  <span
                    data-testid="subfacet-goal-remaining"
                    className="text-neutral-600 dark:text-neutral-400"
                  >
                    {(
                      goalProgress.liveUnsavedMs >= 1000
                        ? goalProgress.isLiveCompleted
                        : goalProgress.isCompleted
                    )
                      ? goalProgress.overflowMs > 0
                        ? `Objetivo cumplido (+${formatInvestedTime(goalProgress.overflowMs)} extra)`
                        : "Objetivo cumplido"
                      : `Faltan ${formatInvestedTime(
                          goalProgress.liveUnsavedMs >= 1000
                            ? goalProgress.liveRemainingMs
                            : goalProgress.remainingMs
                        )}`}
                  </span>
                  <span
                    data-testid="subfacet-goal-percent"
                    className="font-heading font-bold text-neutral-950 dark:text-white"
                  >
                    {displayedPercent}%
                  </span>
                </div>
              </div>

              <div
                role="progressbar"
                aria-label={`Progreso de Lock in hacia ${goalProgress.targetHours} horas`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(displayedPercent)}
                data-testid="subfacet-goal-progressbar"
                className="relative h-3 w-full rounded-full overflow-hidden bg-neutral-200/80 dark:bg-white/10"
              >
                {goalProgress.liveUnsavedMs >= 1000 &&
                  goalProgress.livePercent > goalProgress.savedPercent && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300"
                      style={{
                        width: `${goalProgress.livePercent}%`,
                        backgroundColor:
                          "rgba(var(--ygt-accent-500, var(--accent-500, 115 115 115)), 0.42)",
                      }}
                    />
                  )}
                <div
                  data-testid="subfacet-goal-progressbar-fill"
                  className="relative h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${goalProgress.savedPercent}%`,
                    backgroundColor:
                      "rgb(var(--ygt-accent-600, var(--accent-600, 23 23 23)))",
                  }}
                />
              </div>
            </div>
          )}

          {/* Panel inline para fijar horas objetivo al tarar o editar objetivo */}
          {panelMode !== null && (
            <div
              data-testid="tare-goal-panel"
              className="rounded-xl border border-neutral-200/90 dark:border-white/15 bg-neutral-50/75 dark:bg-white/[0.03] p-4 sm:p-5 space-y-4"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-heading font-bold text-neutral-950 dark:text-white">
                  {panelMode === "tare"
                    ? "Tarar contador y fijar objetivo de horas"
                    : "Objetivo de horas para esta subfaceta"}
                </h3>
                <p className="text-sm font-sans text-neutral-600 dark:text-neutral-400">
                  {panelMode === "tare"
                    ? hasSavedActivity
                      ? "Pondrá el tiempo actual a 00:00:00 (manteniendo tus niveles y tickets) y la barra irá avanzando hacia el objetivo que marques."
                      : "Fija un objetivo de horas de trabajo para seguir cómo se llena la barra conforme acumulas sesiones de Lock in."
                    : "Ajusta las horas objetivo sin reiniciar el tiempo que ya llevas acumulado."}
                </p>
              </div>

              {/* Presets + input numérico */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetHoursInput("")}
                    data-testid="goal-preset-none"
                    className={`min-h-[44px] px-3.5 rounded-full text-sm font-sans font-medium border transition-colors cursor-pointer ${
                      !parsedTargetHours
                        ? "bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white"
                        : "border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    Sin objetivo
                  </button>
                  {TARGET_HOUR_PRESETS.map((hrs) => {
                    const active = parsedTargetHours === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setTargetHoursInput(String(hrs))}
                        data-testid={`goal-preset-${hrs}h`}
                        className={`min-h-[44px] px-3.5 rounded-full text-sm font-sans font-medium tabular-nums border transition-colors cursor-pointer ${
                          active
                            ? "text-white border-transparent"
                            : "border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor:
                                  "rgb(var(--ygt-accent-600, var(--accent-600, 23 23 23)))",
                              }
                            : undefined
                        }
                      >
                        {hrs}h
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                  <span className="text-sm font-sans font-medium text-neutral-700 dark:text-neutral-300">
                    Objetivo exacto (horas):
                  </span>
                  <input
                    type="number"
                    min="0.1"
                    max="10000"
                    step="0.5"
                    inputMode="decimal"
                    value={targetHoursInput}
                    onChange={(e) => setTargetHoursInput(e.target.value)}
                    placeholder="Ej. 12.5"
                    aria-label="Objetivo de horas en Lock in"
                    data-testid="goal-hours-input"
                    className="w-full sm:w-40 min-h-[44px] px-3.5 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-neutral-900 text-sm font-sans font-medium tabular-nums text-neutral-950 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--ygt-accent-600,23_23_23))]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={
                    panelMode === "tare"
                      ? handleConfirmTare
                      : handleConfirmGoalOnly
                  }
                  disabled={isSubmitting}
                  data-testid="confirm-tare-subfacet-btn"
                  className="min-h-[44px] px-4 py-2.5 rounded-full text-sm font-sans font-medium text-white inline-flex items-center gap-2 transition-[transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  style={{
                    backgroundColor:
                      "rgb(var(--ygt-accent-600, var(--accent-600, 23 23 23)))",
                  }}
                >
                  <Check className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? "Guardando..."
                      : panelMode === "tare"
                      ? hasSavedActivity
                        ? parsedTargetHours
                          ? `Tarar a cero (${parsedTargetHours}h objetivo)`
                          : "Confirmar puesta a cero"
                        : parsedTargetHours
                        ? `Guardar objetivo (${parsedTargetHours}h)`
                        : "Confirmar puesta a cero"
                      : parsedTargetHours
                      ? `Guardar objetivo (${parsedTargetHours}h)`
                      : "Quitar objetivo"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPanelMode(null)}
                  disabled={isSubmitting}
                  data-testid="cancel-tare-subfacet-btn"
                  className="min-h-[44px] px-3.5 py-2.5 rounded-full border border-neutral-200 dark:border-white/15 text-sm font-sans text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>Cancelar</span>
                </button>
              </div>
            </div>
          )}

          {/* Desglose limpio por modo de Lock in */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-neutral-200/70 dark:border-white/[0.08]">
            <div className="space-y-0.5">
              <span className="block text-xs font-sans text-neutral-500 dark:text-neutral-400">
                Sesiones
              </span>
              <span
                data-testid="subfacet-lockin-sessions"
                className="block text-base font-heading font-bold tabular-nums text-neutral-950 dark:text-white"
              >
                {sessionCount}
              </span>
            </div>

            <div className="space-y-0.5">
              <span className="block text-xs font-sans text-neutral-500 dark:text-neutral-400">
                Crono
              </span>
              <span className="block text-base font-heading font-bold tabular-nums text-neutral-950 dark:text-white">
                {formatInvestedTime(cronoMs)}
              </span>
            </div>

            <div className="space-y-0.5">
              <span className="block text-xs font-sans text-neutral-500 dark:text-neutral-400">
                Tempo
              </span>
              <span className="block text-base font-heading font-bold tabular-nums text-neutral-950 dark:text-white">
                {formatInvestedTime(tempoMs)}
              </span>
            </div>

            <div className="space-y-0.5">
              <span className="block text-xs font-sans text-neutral-500 dark:text-neutral-400">
                Pomodoro
              </span>
              <span className="block text-base font-heading font-bold tabular-nums text-neutral-950 dark:text-white">
                {formatInvestedTime(pomoMs)}
              </span>
            </div>
          </div>

          {/* Nota discreta del último tarado */}
          {tareMeta && tareMeta.taredAt && (
            <p
              data-testid="subfacet-tare-meta"
              className="text-sm font-sans text-neutral-600 dark:text-neutral-400"
            >
              Tarado{formattedTareDate ? ` el ${formattedTareDate}` : ""} · Contador anterior:{" "}
              <span className="font-medium tabular-nums text-neutral-900 dark:text-neutral-200">
                {formatInvestedTime(tareMeta.previousTotalMs || 0)}
              </span>
              {Number(tareMeta.lifetimeMs) > 0 && (
                <>
                  {" "}
                  (total histórico previo:{" "}
                  <span className="tabular-nums">
                    {formatInvestedTime(tareMeta.lifetimeMs)}
                  </span>
                  )
                </>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
